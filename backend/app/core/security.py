from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import bcrypt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client

bearer_scheme = HTTPBearer(auto_error=False)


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
    return jwt.encode(payload, settings.cashier_jwt_secret, algorithm="HS256")


def verify_cashier_token(token: str, expected_slug: str) -> Dict[str, Any]:
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.cashier_jwt_secret, algorithms=["HS256"])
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


def decode_supabase_jwt(token: str) -> Dict[str, Any]:
    """Verify a Supabase Auth access token using SUPABASE_JWT_SECRET."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        return payload
    except JWTError:
        # Fallback to Supabase Auth user lookup when ES256/JWKS tokens are used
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
    payload = decode_supabase_jwt(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing user subject.",
        )
    return {"user_id": user_id, "email": payload.get("email"), "claims": payload}


def get_owner_store(
    user: Dict[str, Any] = Depends(get_current_user),
    x_store_id: Optional[str] = Header(default=None, alias="X-Store-Id"),
) -> Dict[str, Any]:
    """Resolve the authenticated owner's active store (or demo store for super admins)."""
    sb = get_supabase_client()
    user_id = user["user_id"]

    query = sb.table("stores").select("*").eq("owner_user_id", user_id)
    if x_store_id:
        query = query.eq("id", x_store_id)
    resp = query.order("created_at", desc=False).limit(1).execute()
    if resp.data:
        return resp.data[0]

    # Super admins can inspect a store by X-Store-Id or fallback to first store
    admin_check = (
        sb.table("admin_users").select("user_id, role").eq("user_id", user_id).limit(1).execute()
    )
    if admin_check.data:
        admin_query = sb.table("stores").select("*")
        if x_store_id:
            admin_query = admin_query.eq("id", x_store_id)
        admin_store = admin_query.order("created_at", desc=False).limit(1).execute()
        if admin_store.data:
            return admin_store.data[0]

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No store associated with this account. Ask your agency admin to onboard your shop.",
    )


def require_super_admin(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    """Guard for agency super-admin endpoints."""
    sb = get_supabase_client()
    resp = (
        sb.table("admin_users")
        .select("user_id, role")
        .eq("user_id", user["user_id"])
        .limit(1)
        .execute()
    )
    if not resp.data:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super-admin privileges required.",
        )
    return {**user, "admin_role": resp.data[0]["role"]}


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
