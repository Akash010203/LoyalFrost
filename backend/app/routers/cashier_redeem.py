from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import create_cashier_token, verify_cashier_token, verify_pin
from app.core.supabase_client import get_supabase_client
from app.schemas.coupon import (
    CashierAuthRequest,
    CashierAuthResponse,
    CouponDetailsResponse,
    CouponRedeemRequest,
    CouponRedeemResponse,
    CouponVerifyRequest,
    TodayRedemptionItem,
    TodayRedemptionsResponse,
)
from app.services.coupon_service import (
    format_reward_badge,
    redeem_coupon_atomic,
    verify_coupon_lookup,
)
from app.services.phone_utils import mask_phone

router = APIRouter(prefix="/api/v1/cashier", tags=["Cashier Redeem"])
cashier_bearer = HTTPBearer(auto_error=False)
IST = ZoneInfo("Asia/Kolkata")


def _require_cashier(
    slug: str,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(cashier_bearer),
):
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Cashier authentication required. Please enter PIN.",
        )
    return verify_cashier_token(credentials.credentials, expected_slug=slug.strip().lower())


@router.post("/{slug}/auth", response_model=CashierAuthResponse)
def cashier_pin_auth(slug: str, payload: CashierAuthRequest) -> CashierAuthResponse:
    """Authenticate cashier counter via 4-6 digit bcrypt-hashed store PIN."""
    sb = get_supabase_client()
    resp = (
        sb.table("stores")
        .select("id, slug, name, cashier_pin_hash, is_active")
        .eq("slug", slug.strip().lower())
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
    )


@router.post("/{slug}/verify", response_model=CouponDetailsResponse)
def cashier_verify_coupon(
    slug: str,
    payload: CouponVerifyRequest,
    session=Depends(_require_cashier),
) -> CouponDetailsResponse:
    """Look up a coupon by exact code or last 4-10 customer phone digits."""
    coupon = verify_coupon_lookup(session["store_id"], payload.query)
    customer = coupon.get("customers") or {}
    expires_at = datetime.fromisoformat(coupon["expires_at"].replace("Z", "+00:00"))

    if coupon.get("is_redeemed"):
        coupon_status = "redeemed"
    elif expires_at < datetime.now(timezone.utc):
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
    """Atomically mark coupon redeemed, record optional bill amount, and bump visit count."""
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
