from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import uuid

import bcrypt
import httpx
import jwt as pyjwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt as jose_jwt

from app.core.config import get_settings
from app.core.demo_state import (
    DEMO_STORES,
    find_demo_store_by_id,
    find_demo_store_by_slug,
    is_placeholder_supabase,
)
from app.core.supabase_client import get_supabase_client

bearer_scheme = HTTPBearer(auto_error=False)

_jwks_clients: Dict[str, pyjwt.PyJWKClient] = {}
_clerk_email_cache: Dict[str, Dict[str, Any]] = {}


def _get_jwks_client(jwks_url: str) -> pyjwt.PyJWKClient:
    if jwks_url not in _jwks_clients:
        _jwks_clients[jwks_url] = pyjwt.PyJWKClient(jwks_url, cache_keys=True)
    return _jwks_clients[jwks_url]


def hash_pin(pin: str) -> str:
    """Hash a 4-6 digit cashier PIN with bcrypt."""
    salt = bcrypt.gensalt(rounds=10)
    return bcrypt.hashpw(pin.encode("utf-8"), salt).decode("utf-8")


def verify_pin(pin: str, pin_hash: str) -> bool:
    """Verify a plaintext cashier PIN against a stored bcrypt hash."""
    if not pin or not pin_hash:
        return False
    try:
        return bcrypt.checkpw(pin.encode("utf-8"), pin_hash.encode("utf-8"))
    except ValueError:
        return False


def create_cashier_token(store_id: str, slug: str) -> str:
    """Create an 8-hour signed JWT scoped to a single store's cashier counter."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": f"cashier:{store_id}",
        "store_id": store_id,
        "slug": slug,
        "role": "cashier",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=8)).timestamp()),
    }
    return jose_jwt.encode(payload, settings.cashier_jwt_secret, algorithm="HS256")


def create_demo_owner_token(store_slug: str = "brewhouse-cafe") -> str:
    """Create an 8-hour signed demo-owner JWT when Clerk keys are not configured yet."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "demo-owner",
        "store_slug": store_slug,
        "email": "demo@loyalfrost.in",
        "role": "demo_owner",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=8)).timestamp()),
    }
    return jose_jwt.encode(payload, settings.cashier_jwt_secret, algorithm="HS256")


def create_demo_admin_token() -> str:
    """Create an 8-hour signed demo-admin JWT when Clerk keys are not configured yet."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "demo-admin",
        "email": "admin-demo@loyalfrost.in",
        "role": "demo_admin",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=8)).timestamp()),
    }
    return jose_jwt.encode(payload, settings.cashier_jwt_secret, algorithm="HS256")


def verify_cashier_token(token: str, expected_slug: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        payload = jose_jwt.decode(token, settings.cashier_jwt_secret, algorithms=["HS256"])
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired cashier session. Please re-enter PIN.",
        ) from exc

    if payload.get("role") != "cashier" or payload.get("slug") != expected_slug:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cashier token is not authorized for this store.",
        )
    return payload


def _lookup_clerk_user_profile(user_id: str) -> Dict[str, Optional[str]]:
    """Fetch primary email & phone from Clerk Backend API when Clerk JWT omits them."""
    cached = _clerk_email_cache.get(user_id)
    if cached and cached["expires_at"] > datetime.now(timezone.utc):
        return {"email": cached.get("email"), "phone": cached.get("phone")}

    settings = get_settings()
    if not settings.clerk_secret_key:
        return {"email": None, "phone": None}
    try:
        resp = httpx.get(
            f"https://api.clerk.com/v1/users/{user_id}",
            headers={"Authorization": f"Bearer {settings.clerk_secret_key}"},
            timeout=6.0,
        )
        if resp.status_code != 200:
            return {"email": None, "phone": None}
        data = resp.json()
        primary_id = data.get("primary_email_address_id")
        emails = data.get("email_addresses") or []
        email = None
        for item in emails:
            if item.get("id") == primary_id and item.get("email_address"):
                email = item["email_address"].strip().lower()
                break
        if not email and emails:
            email = (emails[0].get("email_address") or "").strip().lower() or None

        primary_phone_id = data.get("primary_phone_number_id")
        phones = data.get("phone_numbers") or []
        phone = None
        for item in phones:
            if item.get("id") == primary_phone_id and item.get("phone_number"):
                phone = item["phone_number"].strip()
                break
        if not phone and phones:
            phone = (phones[0].get("phone_number") or "").strip() or None

        if email or phone:
            _clerk_email_cache[user_id] = {
                "email": email,
                "phone": phone,
                "expires_at": datetime.now(timezone.utc) + timedelta(minutes=15),
            }
        return {"email": email, "phone": phone}
    except Exception:
        return {"email": None, "phone": None}


def decode_auth_jwt(token: str) -> Dict[str, Any]:
    """
    Verify an incoming Bearer JWT:
    1. Primary: Clerk RS256 JWKS verification (via CLERK_JWKS_URL or CLERK_ISSUER)
    2. Fallback: Supabase HS256 / Supabase Auth lookup when Clerk JWKS is not configured
    """
    settings = get_settings()
    jwks_url = settings.effective_clerk_jwks_url

    if jwks_url:
        try:
            jwks_client = _get_jwks_client(jwks_url)
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            decode_kwargs: Dict[str, Any] = {
                "algorithms": ["RS256"],
                "options": {"verify_aud": False},
            }
            if settings.clerk_issuer.strip():
                decode_kwargs["issuer"] = settings.clerk_issuer.strip().rstrip("/")
            payload = pyjwt.decode(token, signing_key.key, **decode_kwargs)
            return payload
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Clerk authentication token.",
            ) from exc

    # Fallback when Clerk JWKS isn't configured in local dev / tests
    try:
        unverified_header = pyjwt.get_unverified_header(token)
        alg = unverified_header.get("alg", "")
        if alg == "RS256":
            unverified_claims = pyjwt.decode(token, options={"verify_signature": False})
            iss = str(unverified_claims.get("iss") or "").rstrip("/")
            if iss.startswith("https://") and "clerk" in iss:
                jwks_client = _get_jwks_client(f"{iss}/.well-known/jwks.json")
                signing_key = jwks_client.get_signing_key_from_jwt(token)
                return pyjwt.decode(
                    token,
                    signing_key.key,
                    algorithms=["RS256"],
                    issuer=iss,
                    options={"verify_aud": False},
                )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Clerk authentication token.",
        ) from exc

    try:
        demo_claims = jose_jwt.decode(
            token,
            settings.cashier_jwt_secret,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        if demo_claims.get("role") in ("demo_owner", "demo_admin"):
            return demo_claims
    except JWTError:
        pass

    try:
        return jose_jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
    except JWTError:
        try:
            sb = get_supabase_client()
            user_resp = sb.auth.get_user(token)
            if user_resp and user_resp.user:
                return {
                    "sub": user_resp.user.id,
                    "email": user_resp.user.email,
                    "role": user_resp.user.role or "authenticated",
                }
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Dict[str, Any]:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization bearer token is required.",
        )
    payload = decode_auth_jwt(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing user subject.",
        )
    email = payload.get("email") or payload.get("primary_email")
    phone = payload.get("phone_number")
    if (not email or not phone) and str(user_id).startswith("user_"):
        profile = _lookup_clerk_user_profile(str(user_id))
        email = email or profile.get("email")
        phone = phone or profile.get("phone")
    return {
        "user_id": str(user_id),
        "email": str(email).strip().lower() if email else None,
        "phone": str(phone).strip() if phone else None,
        "claims": payload,
    }


def _is_super_admin(user: Dict[str, Any]) -> bool:
    settings = get_settings()
    email = (user.get("email") or "").strip().lower()
    return bool(email and email in settings.super_admin_email_set)


def _ensure_trial_not_expired(store: Dict[str, Any], is_admin: bool = False) -> Dict[str, Any]:
    if is_admin or not store.get("is_trial_demo"):
        return store
    raw_exp = store.get("trial_expires_at")
    if raw_exp:
        exp_dt = (
            raw_exp
            if isinstance(raw_exp, datetime)
            else datetime.fromisoformat(str(raw_exp).replace("Z", "+00:00"))
        )
        if exp_dt.tzinfo is None:
            exp_dt = exp_dt.replace(tzinfo=timezone.utc)
        if exp_dt < datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your 6-hour free trial has expired. Contact your agency admin to activate your full plan.",
            )
    return store


def get_owner_store(
    user: Dict[str, Any] = Depends(get_current_user),
    x_store_id: Optional[str] = Header(default=None, alias="X-Store-Id"),
) -> Dict[str, Any]:
    """
    Resolve the Clerk-authenticated owner's single bound store:
    1. Match stores.clerk_user_id == sub
    2. Fallback: match unique stores.owner_email == email and auto-bind clerk_user_id
    3. Legacy fallback: match stores.owner_user_id (if valid UUID)
    4. Super-admin inspection override via X-Store-Id
    5. Demo-owner fallback (only when Clerk is not configured yet)
    """
    settings = get_settings()
    user_id = user["user_id"]
    email = user.get("email")
    phone = user.get("phone")

    if is_placeholder_supabase():
        if user_id == "demo-owner":
            slug = (user.get("claims") or {}).get("store_slug") or "brewhouse-cafe"
            demo_store = find_demo_store_by_slug(slug)
            if demo_store:
                return demo_store
        if x_store_id and _is_super_admin(user):
            override = find_demo_store_by_id(x_store_id)
            if override:
                return override
        for ds in DEMO_STORES:
            if ds.get("clerk_user_id") == user_id:
                return _ensure_trial_not_expired(ds, _is_super_admin(user))
        if email:
            for ds in DEMO_STORES:
                if (ds.get("owner_email") or "").strip().lower() == email:
                    ds["clerk_user_id"] = user_id
                    return _ensure_trial_not_expired(ds, _is_super_admin(user))
        if phone:
            for ds in DEMO_STORES:
                if (ds.get("owner_phone_e164") or "").strip() == phone:
                    ds["clerk_user_id"] = user_id
                    return _ensure_trial_not_expired(ds, _is_super_admin(user))
        if _is_super_admin(user) and DEMO_STORES:
            return DEMO_STORES[0]
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No store associated with this Clerk email. Ask your agency admin to onboard your shop or start a 1-day demo.",
        )

    sb = get_supabase_client()

    # 1. Bound Clerk user ID
    resp = sb.table("stores").select("*").eq("clerk_user_id", user_id).limit(1).execute()
    if resp.data:
        store = resp.data[0]
        if x_store_id and store["id"] != x_store_id and _is_super_admin(user):
            override = sb.table("stores").select("*").eq("id", x_store_id).limit(1).execute()
            if override.data:
                return override.data[0]
        return _ensure_trial_not_expired(store, _is_super_admin(user))

    # 2. Match 1 unique owner_email lead and permanently bind clerk_user_id
    if email:
        by_email = sb.table("stores").select("*").eq("owner_email", email).limit(1).execute()
        if by_email.data:
            store = by_email.data[0]
            if not store.get("clerk_user_id"):
                updated = (
                    sb.table("stores")
                    .update({"clerk_user_id": user_id})
                    .eq("id", store["id"])
                    .execute()
                )
                if updated.data:
                    store = updated.data[0]
            return _ensure_trial_not_expired(store, _is_super_admin(user))

    # 3. Legacy Supabase UUID owner_user_id fallback
    try:
        uuid.UUID(user_id)
        q = sb.table("stores").select("*").eq("owner_user_id", user_id)
        if x_store_id:
            q = q.eq("id", x_store_id)
        legacy = q.order("created_at", desc=False).limit(1).execute()
        if legacy.data:
            return legacy.data[0]
    except ValueError:
        pass

    # 4. Super-admin fallback
    if _is_super_admin(user):
        admin_query = sb.table("stores").select("*")
        if x_store_id:
            admin_query = admin_query.eq("id", x_store_id)
        admin_store = admin_query.order("created_at", desc=False).limit(1).execute()
        if admin_store.data:
            return admin_store.data[0]

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No store associated with this Clerk email. Start a 1-day demo or ask your agency admin to onboard your shop.",
    )


def require_super_admin(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Guard agency super-admin endpoints using the configured email allowlist."""
    if not _is_super_admin(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super-admin privileges required. Add your Clerk email to SUPER_ADMIN_EMAILS.",
        )
    return {**user, "admin_role": "super_admin"}


def verify_cron_secret(
    x_cron_secret: Optional[str] = Header(default=None, alias="X-Cron-Secret"),
) -> bool:
    settings = get_settings()
    if not x_cron_secret or x_cron_secret != settings.cron_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid X-Cron-Secret header.",
        )
    return True
