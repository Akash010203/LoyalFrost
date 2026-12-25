import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.demo_state import (
    DEMO_COUPONS,
    DEMO_CUSTOMERS,
    DEMO_STAFF,
    DEMO_STORES,
    find_demo_store_by_id,
    find_demo_store_by_slug,
    is_placeholder_supabase,
)
from app.core.security import create_cashier_token, verify_cashier_token, verify_pin
from app.core.supabase_client import get_supabase_client
from app.schemas.coupon import (
    CashierAuthRequest,
    CashierAuthResponse,
    CashierEmailLoginRequest,
    CashierManualCaptureRequest,
    CashierManualCaptureResponse,
    CouponDetailsResponse,
    CouponRedeemRequest,
    CouponRedeemResponse,
    CouponVerifyRequest,
    TodayRedemptionItem,
    TodayRedemptionsResponse,
)
from app.services.coupon_service import (
    compute_bill_discount,
    format_reward_badge,
    redeem_coupon_atomic,
    verify_coupon_lookup,
)
from app.services.phone_utils import mask_phone, normalize_indian_phone

router = APIRouter(prefix="/api/v1/cashier", tags=["Cashier Redeem"])
cashier_bearer = HTTPBearer(auto_error=False)
IST = ZoneInfo("Asia/Kolkata")

_DEMO_TODAY: List[TodayRedemptionItem] = []


def _parse_dt(value: Any, fallback: Optional[datetime] = None) -> Optional[datetime]:
    if value is None:
        return fallback
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    return fallback


def _require_cashier(
    slug: str,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(cashier_bearer),
):
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Cashier authentication required. Please enter 4-digit PIN.",
        )
    return verify_cashier_token(credentials.credentials, expected_slug=slug.strip().lower())


def _get_store_for_session(store_id: str) -> Dict[str, Any]:
    if is_placeholder_supabase():
        st = find_demo_store_by_id(store_id)
        if not st:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
        return st
    sb = get_supabase_client()
    resp = sb.table("stores").select("*").eq("id", store_id).limit(1).execute()
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    return resp.data[0]


@router.post("/login", response_model=CashierAuthResponse)
def cashier_owner_email_login(payload: CashierEmailLoginRequest) -> CashierAuthResponse:
    """
    Universal Cashier Login: cashier types the Owner's Gmail/email (no Gmail OAuth needed)
    + enters the Cashier PIN/password given by the owner in LoyalFrost.
    """
    clean_email = payload.owner_email.strip().lower()
    if is_placeholder_supabase():
        store = next(
            (s for s in DEMO_STORES if (s.get("owner_email") or "").strip().lower() == clean_email),
            None,
        )
        if not store:
            staff_match = next(
                (
                    st
                    for st in DEMO_STAFF
                    if st.get("is_active", True) and (st.get("email") or "").strip().lower() == clean_email
                ),
                None,
            )
            if staff_match:
                store = find_demo_store_by_id(staff_match["store_id"])
        if not store:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No shop found for that owner or cashier email. Please check the spelling.",
            )
        if not store.get("is_active", True):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Store is currently paused by agency admin.")
        pin_hash = store.get("cashier_pin_hash")
        valid = verify_pin(payload.pin, pin_hash) if pin_hash else (payload.pin == "1234")
        if not valid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect cashier PIN for this shop.",
            )
        token = create_cashier_token(store_id=store["id"], slug=store["slug"])
        return CashierAuthResponse(
            access_token=token,
            store_id=store["id"],
            store_name=store["name"],
            slug=store["slug"],
            capture_mode=store.get("capture_mode") or "qr_scan",
        )

    sb = get_supabase_client()
    resp = (
        sb.table("stores")
        .select("id, slug, name, cashier_pin_hash, capture_mode, is_active")
        .eq("owner_email", clean_email)
        .limit(1)
        .execute()
    )
    store = resp.data[0] if resp.data else None
    if not store:
        staff_resp = (
            sb.table("store_cashiers")
            .select("store_id, is_active")
            .eq("email", clean_email)
            .eq("is_active", True)
            .limit(1)
            .execute()
        )
        if staff_resp.data:
            s_resp = (
                sb.table("stores")
                .select("id, slug, name, cashier_pin_hash, capture_mode, is_active")
                .eq("id", staff_resp.data[0]["store_id"])
                .limit(1)
                .execute()
            )
            store = s_resp.data[0] if s_resp.data else None
    if not store:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No shop found for that owner or cashier email. Please check the spelling.",
        )
    if not store.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Store is currently paused by agency admin.",
        )
    if not verify_pin(payload.pin, store["cashier_pin_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect cashier PIN for this shop.",
        )

    token = create_cashier_token(store_id=store["id"], slug=store["slug"])
    return CashierAuthResponse(
        access_token=token,
        store_id=store["id"],
        store_name=store["name"],
        slug=store["slug"],
        capture_mode=store.get("capture_mode") or "qr_scan",
    )


@router.post("/{slug}/auth", response_model=CashierAuthResponse)
def cashier_pin_auth(slug: str, payload: CashierAuthRequest) -> CashierAuthResponse:
    """Authenticate cashier counter via 4-digit PIN and return the store's active capture system."""
    clean_slug = slug.strip().lower()
    if is_placeholder_supabase():
        store = find_demo_store_by_slug(clean_slug)
        if not store:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
        if not store.get("is_active", True):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Store is currently paused by agency admin.")
        if payload.pin != "1234":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect cashier PIN. Demo PIN is 1234.",
            )
        token = create_cashier_token(store_id=store["id"], slug=store["slug"])
        return CashierAuthResponse(
            access_token=token,
            store_id=store["id"],
            store_name=store["name"],
            slug=store["slug"],
            capture_mode=store.get("capture_mode") or "qr_scan",
        )

    sb = get_supabase_client()
    resp = (
        sb.table("stores")
        .select("id, slug, name, cashier_pin_hash, capture_mode, is_active")
        .eq("slug", clean_slug)
        .limit(1)
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    store = resp.data[0]
    if not store.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Store is currently paused by agency admin.",
        )

    if not verify_pin(payload.pin, store["cashier_pin_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect cashier PIN. Please try again.",
        )

    token = create_cashier_token(store_id=store["id"], slug=store["slug"])
    return CashierAuthResponse(
        access_token=token,
        store_id=store["id"],
        store_name=store["name"],
        slug=store["slug"],
        capture_mode=store.get("capture_mode") or "qr_scan",
    )


@router.post("/{slug}/verify", response_model=CouponDetailsResponse)
def cashier_verify_coupon(
    slug: str,
    payload: CouponVerifyRequest,
    session=Depends(_require_cashier),
) -> CouponDetailsResponse:
    """Scanner System only: Look up a coupon by exact code or last 4-10 phone digits."""
    store = _get_store_for_session(session["store_id"])
    if store.get("capture_mode", "qr_scan") != "qr_scan":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Scanner / Voucher system is disabled for this shop (Cashier Manual mode is active).",
        )

    if is_placeholder_supabase():
        q = payload.query.strip().upper()
        q_digits = "".join(ch for ch in q if ch.isdigit())
        cp = None
        wrong_store = False
        for candidate in DEMO_COUPONS.values():
            matched_code = candidate["code"].upper() == q
            matched_phone = bool(q_digits and len(q_digits) >= 4 and candidate["masked_phone"].endswith(q_digits[-4:]))
            if matched_code or matched_phone:
                if candidate["store_id"] == store["id"]:
                    cp = candidate
                    break
                wrong_store = True

        if not cp:
            if wrong_store:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Voucher belongs to a different store (single-store lock).",
                )
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Demo voucher not found. Try WELC-08-K9M4, GIFT-250-P4X7, or 3210.",
            )

        now_utc = datetime.now(timezone.utc)
        vf = _parse_dt(cp.get("valid_from"))
        exp = _parse_dt(cp.get("expires_at"), now_utc + timedelta(minutes=10))
        if cp["is_redeemed"]:
            cp_status = "redeemed"
        elif vf and vf > now_utc:
            cp_status = "upcoming"
        elif exp and exp < now_utc:
            cp_status = "expired"
        else:
            cp_status = "valid"

        return CouponDetailsResponse(
            coupon_id=cp["coupon_id"],
            code=cp["code"],
            reward_type=cp["reward_type"],
            discount_percent=cp["discount_percent"],
            flat_amount_inr=cp["flat_amount_inr"],
            min_bill_inr=cp["min_bill_inr"],
            freebie_label=cp["freebie_label"],
            personal_note=cp["personal_note"],
            reward_badge=format_reward_badge(cp),
            is_jackpot=cp["is_jackpot"],
            trigger_type=cp["trigger_type"],
            issued_by=cp["issued_by"],
            status=cp_status,
            is_redeemed=cp["is_redeemed"],
            redeemed_at=cp["redeemed_at"],
            valid_from=vf,
            expires_at=exp,
            customer_name=cp["customer_name"],
            masked_phone=cp["masked_phone"],
            visit_count=cp["visit_count"],
        )

    coupon = verify_coupon_lookup(session["store_id"], payload.query)
    customer = coupon.get("customers") or {}
    now_utc = datetime.now(timezone.utc)
    valid_from = _parse_dt(coupon.get("valid_from"))
    expires_at = _parse_dt(coupon.get("expires_at"), now_utc + timedelta(minutes=10))

    if coupon.get("is_redeemed"):
        coupon_status = "redeemed"
    elif valid_from and valid_from > now_utc:
        coupon_status = "upcoming"
    elif expires_at and expires_at < now_utc:
        coupon_status = "expired"
    else:
        coupon_status = "valid"

    return CouponDetailsResponse(
        coupon_id=coupon["id"],
        code=coupon["code"],
        reward_type=coupon.get("reward_type") or "percent_discount",
        discount_percent=coupon.get("discount_percent"),
        flat_amount_inr=coupon.get("flat_amount_inr"),
        min_bill_inr=int(coupon.get("min_bill_inr") or 0),
        freebie_label=coupon.get("freebie_label"),
        personal_note=coupon.get("personal_note"),
        reward_badge=format_reward_badge(coupon),
        is_jackpot=bool(coupon.get("is_jackpot", False)),
        trigger_type=coupon["trigger_type"],
        issued_by=coupon.get("issued_by") or "system_auto",
        status=coupon_status,
        is_redeemed=bool(coupon.get("is_redeemed", False)),
        redeemed_at=coupon.get("redeemed_at"),
        valid_from=valid_from,
        expires_at=coupon["expires_at"],
        bill_amount_inr=coupon.get("bill_amount_inr"),
        discount_amount_inr=coupon.get("discount_amount_inr"),
        final_payable_inr=coupon.get("final_payable_inr"),
        customer_name=customer.get("name", "Customer"),
        masked_phone=mask_phone(customer.get("phone", "")),
        visit_count=int(customer.get("visit_count") or 1),
    )


@router.post("/{slug}/redeem", response_model=CouponRedeemResponse)
def cashier_redeem_coupon(
    slug: str,
    payload: CouponRedeemRequest,
    session=Depends(_require_cashier),
) -> CouponRedeemResponse:
    """Scanner System only: Atomically mark coupon redeemed, persist bill math, and bump visit count."""
    store = _get_store_for_session(session["store_id"])
    if store.get("capture_mode", "qr_scan") != "qr_scan":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Voucher redemption is disabled in Cashier Manual mode.",
        )

    if is_placeholder_supabase():
        cp = next(
            (c for c in DEMO_COUPONS.values() if c["coupon_id"] == payload.coupon_id and c["store_id"] == store["id"]),
            None,
        )
        if not cp:
            raise HTTPException(status_code=404, detail="Coupon not found for this store.")
        if cp["is_redeemed"]:
            raise HTTPException(status_code=409, detail="Coupon already redeemed.")
        now_dt = datetime.now(timezone.utc)
        vf = _parse_dt(cp.get("valid_from"))
        exp = _parse_dt(cp.get("expires_at"))
        if vf and vf > now_dt:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="This Next-Visit Gift Pass unlocks on your next visit.",
            )
        if exp and exp < now_dt:
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="Coupon expired.",
            )
        if payload.bill_amount_inr is not None and cp["min_bill_inr"] > 0 and payload.bill_amount_inr < cp["min_bill_inr"]:
            raise HTTPException(status_code=422, detail=f"Minimum bill amount of ₹{cp['min_bill_inr']} is required.")
        math = compute_bill_discount(
            cp["reward_type"], payload.bill_amount_inr, cp["discount_percent"], cp["flat_amount_inr"], cp["min_bill_inr"]
        )
        cp["is_redeemed"] = True
        cp["redeemed_at"] = now_dt
        cp["visit_count"] += 1
        badge = format_reward_badge(cp)
        _DEMO_TODAY.insert(
            0,
            TodayRedemptionItem(
                coupon_id=cp["coupon_id"],
                code=cp["code"],
                reward_type=cp["reward_type"],
                reward_badge=badge,
                customer_name=cp["customer_name"],
                masked_phone=cp["masked_phone"],
                bill_amount_inr=payload.bill_amount_inr,
                discount_amount_inr=math["discount_amount_inr"],
                final_payable_inr=math["final_payable_inr"],
                redeemed_at=now_dt,
            ),
        )
        return CouponRedeemResponse(
            success=True,
            coupon_id=cp["coupon_id"],
            code=cp["code"],
            reward_type=cp["reward_type"],
            reward_badge=badge,
            discount_percent=cp["discount_percent"],
            flat_amount_inr=cp["flat_amount_inr"],
            min_bill_inr=cp["min_bill_inr"],
            freebie_label=cp["freebie_label"],
            personal_note=cp["personal_note"],
            redeemed_at=now_dt,
            bill_amount_inr=payload.bill_amount_inr,
            discount_amount_inr=math["discount_amount_inr"],
            final_payable_inr=math["final_payable_inr"],
            customer_name=cp["customer_name"],
            new_visit_count=cp["visit_count"],
        )

    result = redeem_coupon_atomic(
        store_id=session["store_id"],
        coupon_id=payload.coupon_id,
        bill_amount_inr=payload.bill_amount_inr,
    )
    return CouponRedeemResponse(
        success=True,
        coupon_id=result["id"],
        code=result["code"],
        reward_type=result.get("reward_type") or "percent_discount",
        reward_badge=format_reward_badge(result),
        discount_percent=result.get("discount_percent"),
        flat_amount_inr=result.get("flat_amount_inr"),
        min_bill_inr=int(result.get("min_bill_inr") or 0),
        freebie_label=result.get("freebie_label"),
        personal_note=result.get("personal_note"),
        redeemed_at=result["redeemed_at"],
        bill_amount_inr=result.get("bill_amount_inr"),
        discount_amount_inr=result.get("discount_amount_inr"),
        final_payable_inr=result.get("final_payable_inr"),
        customer_name=result["customer_name"],
        new_visit_count=result["new_visit_count"],
    )


@router.get("/{slug}/today", response_model=TodayRedemptionsResponse)
def cashier_today_redemptions(
    slug: str,
    session=Depends(_require_cashier),
) -> TodayRedemptionsResponse:
    """List coupons redeemed today (IST) at this counter."""
    if is_placeholder_supabase():
        total_bill = sum(float(i.bill_amount_inr or 0) for i in _DEMO_TODAY)
        total_disc = sum(float(i.discount_amount_inr or 0) for i in _DEMO_TODAY)
        return TodayRedemptionsResponse(
            count=len(_DEMO_TODAY),
            total_bill_inr=round(total_bill, 2),
            total_discount_inr=round(total_disc, 2),
            items=_DEMO_TODAY,
        )

    sb = get_supabase_client()
    today_start_ist = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    today_start_utc = today_start_ist.astimezone(timezone.utc).isoformat()

    resp = (
        sb.table("coupons")
        .select("*, customers(name, phone)")
        .eq("store_id", session["store_id"])
        .eq("is_redeemed", True)
        .gte("redeemed_at", today_start_utc)
        .order("redeemed_at", desc=True)
        .limit(100)
        .execute()
    )
    rows = resp.data or []
    items = []
    total_bill = 0.0
    total_discount = 0.0
    for r in rows:
        cust = r.get("customers") or {}
        bill = float(r["bill_amount_inr"]) if r.get("bill_amount_inr") is not None else None
        disc = float(r["discount_amount_inr"]) if r.get("discount_amount_inr") is not None else None
        final_p = float(r["final_payable_inr"]) if r.get("final_payable_inr") is not None else None
        if bill is not None:
            total_bill += bill
        if disc is not None:
            total_discount += disc
        items.append(
            TodayRedemptionItem(
                coupon_id=r["id"],
                code=r["code"],
                reward_type=r.get("reward_type") or "percent_discount",
                reward_badge=format_reward_badge(r),
                customer_name=cust.get("name", "Customer"),
                masked_phone=mask_phone(cust.get("phone", "")),
                bill_amount_inr=bill,
                discount_amount_inr=disc,
                final_payable_inr=final_p,
                redeemed_at=r["redeemed_at"],
            )
        )
    return TodayRedemptionsResponse(
        count=len(items),
        total_bill_inr=round(total_bill, 2),
        total_discount_inr=round(total_discount, 2),
        items=items,
    )


@router.get("/{slug}/manual-customers")
def cashier_manual_customers_list(
    slug: str,
    session=Depends(_require_cashier),
) -> Dict[str, Any]:
    """Cashier Manual System: list recent customers added to the shop database."""
    store = _get_store_for_session(session["store_id"])
    if is_placeholder_supabase():
        rows = [c for c in DEMO_CUSTOMERS if c["store_id"] == store["id"]]
    else:
        sb = get_supabase_client()
        rows = (
            sb.table("customers")
            .select("id, name, phone, birth_month, birth_day, visit_count, last_visit_at, created_at")
            .eq("store_id", store["id"])
            .order("last_visit_at", desc=True)
            .limit(25)
            .execute()
            .data
            or []
        )
    items = [
        {
            "id": r["id"],
            "name": r["name"],
            "masked_phone": mask_phone(r["phone"]),
            "birth_month": r.get("birth_month"),
            "birth_day": r.get("birth_day"),
            "visit_count": int(r.get("visit_count") or 1),
            "last_visit_at": r.get("last_visit_at"),
        }
        for r in rows
    ]
    return {"items": items, "total": len(items)}


@router.post("/{slug}/manual-capture", response_model=CashierManualCaptureResponse)
def cashier_manual_customer_capture(
    slug: str,
    payload: CashierManualCaptureRequest,
    session=Depends(_require_cashier),
) -> CashierManualCaptureResponse:
    """
    Mutually exclusive Cashier Manual System (NO gift card, NO voucher issued):
    Only allowed when Super Admin sets store.capture_mode == 'cashier_manual'.
    Cashier asks for Customer Name, 10-digit WhatsApp Number, and Birthday and saves directly to database.
    """
    store = _get_store_for_session(session["store_id"])
    if store.get("capture_mode", "qr_scan") != "cashier_manual":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cashier manual capture is disabled for this shop (Scanner System is active). Only 1 system can be active at a time.",
        )

    phone_e164 = normalize_indian_phone(payload.phone)
    now_utc = datetime.now(timezone.utc)
    now_iso = now_utc.isoformat()

    if is_placeholder_supabase():
        existing_demo = next(
            (c for c in DEMO_CUSTOMERS if c["store_id"] == store["id"] and c["phone"] == phone_e164),
            None,
        )
        if existing_demo:
            existing_demo["name"] = payload.name.strip()
            existing_demo["birth_month"] = payload.birth_month
            existing_demo["birth_day"] = payload.birth_day
            existing_demo["visit_count"] = int(existing_demo.get("visit_count") or 1) + 1
            existing_demo["last_visit_at"] = now_iso
            cust = existing_demo
        else:
            cust = {
                "id": f"demo-cust-{secrets.token_hex(4)}",
                "store_id": store["id"],
                "name": payload.name.strip(),
                "phone": phone_e164,
                "birth_month": payload.birth_month,
                "birth_day": payload.birth_day,
                "visit_count": 1,
                "last_visit_at": now_iso,
                "last_promo_sent_at": None,
                "opted_in": True,
                "created_at": now_iso,
            }
            DEMO_CUSTOMERS.insert(0, cust)

        return CashierManualCaptureResponse(
            customer_id=cust["id"],
            customer_name=cust["name"],
            phone=phone_e164,
            masked_phone=mask_phone(phone_e164),
            birth_month=cust.get("birth_month"),
            birth_day=cust.get("birth_day"),
            visit_count=int(cust["visit_count"]),
            reward_issued=False,
            message=f"Saved {cust['name']} ({mask_phone(phone_e164)}) to customer database (Visit #{cust['visit_count']}, no gift card issued).",
            created_at=now_utc,
        )

    sb = get_supabase_client()
    existing = (
        sb.table("customers")
        .select("*")
        .eq("store_id", store["id"])
        .eq("phone", phone_e164)
        .limit(1)
        .execute()
    )
    if existing.data:
        cust = existing.data[0]
        visit_count = int(cust.get("visit_count") or 1) + 1
        updated = (
            sb.table("customers")
            .update(
                {
                    "name": payload.name.strip(),
                    "birth_month": payload.birth_month,
                    "birth_day": payload.birth_day,
                    "visit_count": visit_count,
                    "last_visit_at": now_iso,
                    "opted_in": True,
                }
            )
            .eq("id", cust["id"])
            .execute()
        )
        cust = updated.data[0]
    else:
        visit_count = 1
        created = (
            sb.table("customers")
            .insert(
                {
                    "store_id": store["id"],
                    "name": payload.name.strip(),
                    "phone": phone_e164,
                    "birth_month": payload.birth_month,
                    "birth_day": payload.birth_day,
                    "visit_count": 1,
                    "last_visit_at": now_iso,
                    "opted_in": True,
                }
            )
            .execute()
        )
        cust = created.data[0]

    return CashierManualCaptureResponse(
        customer_id=cust["id"],
        customer_name=cust["name"],
        phone=phone_e164,
        masked_phone=mask_phone(phone_e164),
        birth_month=cust.get("birth_month"),
        birth_day=cust.get("birth_day"),
        visit_count=visit_count,
        reward_issued=False,
        message=f"Saved {cust['name']} ({mask_phone(phone_e164)}) to customer database (Visit #{visit_count}, no gift card issued).",
        created_at=now_utc,
    )
