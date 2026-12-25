import re
import secrets
from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status

from app.core.supabase_client import get_supabase_client

IST = ZoneInfo("Asia/Kolkata")

# Unambiguous uppercase alphanumeric alphabet (excludes 0, O, 1, I, L)
SAFE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"

TRIGGER_PREFIX = {
    "welcome": "WELC",
    "birthday": "BDAY",
    "inactive_reminder": "COME",
    "festival_campaign": "FEST",
    "expiry_reminder": "SAVE",
    "manual_discount": "PROMO",
    "flat_gift_card": "GIFT",
    "freebie_item": "FREE",
}


def _random_code_suffix(length: int = 4) -> str:
    return "".join(secrets.choice(SAFE_ALPHABET) for _ in range(length))


def generate_coupon_code(
    trigger_type: str,
    discount_pct: Optional[int] = None,
    reward_type: str = "percent_discount",
    flat_amount_inr: Optional[int] = None,
    freebie_label: Optional[str] = None,
    code_prefix: Optional[str] = None,
) -> str:
    """
    Generate anti-fraud unambiguous coupon codes:
    - percent_discount: BDAY-07-K9M4 / WELC-12-X4P7 / BLNT-00-X4P7 / NEXT-08-K9M4
    - flat_gift_card:   GIFT-250-K8M4
    - freebie_item:     FREE-COF-X9R2
    """
    suffix = _random_code_suffix(4)
    if reward_type == "flat_gift_card":
        amt = int(flat_amount_inr or 100)
        return f"GIFT-{amt}-{suffix}"
    if reward_type == "freebie_item":
        clean_tag = re.sub(r"[^A-Za-z]", "", (freebie_label or "PERK").upper())[:3] or "PRK"
        return f"FREE-{clean_tag}-{suffix}"
    if discount_pct == 0 and not code_prefix:
        return f"BLNT-00-{suffix}"

    prefix = code_prefix or TRIGGER_PREFIX.get(trigger_type, "LOYL")
    pct = int(discount_pct or 5)
    return f"{prefix}-{pct:02d}-{suffix}"


def format_reward_badge(coupon: Dict[str, Any]) -> str:
    """Return cashier-friendly unambiguous reward badge text."""
    reward_type = coupon.get("reward_type") or "percent_discount"
    min_bill = int(coupon.get("min_bill_inr") or 0)
    min_bill_str = f" (Min Bill: ₹{min_bill})" if min_bill > 0 else ""

    if reward_type == "flat_gift_card":
        amt = coupon.get("flat_amount_inr") or 0
        return f"🎁 ₹{amt} GIFT CARD{min_bill_str}"
    if reward_type == "freebie_item":
        label = coupon.get("freebie_label") or "Complimentary Perk"
        return f"🎉 FREE: {label}{min_bill_str}"

    pct = coupon.get("discount_percent")
    if pct == 0:
        return "Better Luck Next Time"
    return f"🏷️ {pct or 0}% OFF TOTAL BILL{min_bill_str}"


def get_jackpots_awarded_today(store_id: str) -> int:
    """Count jackpots issued today (IST) for this store to enforce daily_jackpot_limit."""
    sb = get_supabase_client()
    today_start_ist = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    today_start_utc = today_start_ist.astimezone(timezone.utc).isoformat()
    resp = (
        sb.table("coupons")
        .select("id", count="exact")
        .eq("store_id", store_id)
        .eq("is_jackpot", True)
        .gte("created_at", today_start_utc)
        .execute()
    )
    return int(resp.count or 0)


def create_coupon_record(
    store_id: str,
    customer_id: str,
    trigger_type: str,
    validity_days: int = 14,
    validity_minutes: Optional[int] = None,
    valid_from: Optional[datetime] = None,
    reward_type: str = "percent_discount",
    discount_percent: Optional[int] = None,
    is_jackpot: bool = False,
    flat_amount_inr: Optional[int] = None,
    min_bill_inr: int = 0,
    freebie_label: Optional[str] = None,
    personal_note: Optional[str] = None,
    issued_by: str = "system_auto",
    manual_dispatch_id: Optional[str] = None,
    is_redeemed: bool = False,
    code_prefix: Optional[str] = None,
) -> Dict[str, Any]:
    """Persist a unique coupon row in Supabase with collision retry."""
    sb = get_supabase_client()
    now_utc = datetime.now(timezone.utc)
    if validity_minutes is not None:
        expires_at = now_utc + timedelta(minutes=int(validity_minutes))
    else:
        expires_at = now_utc + timedelta(days=int(validity_days))

    for _ in range(5):
        code = generate_coupon_code(
            trigger_type=trigger_type,
            discount_pct=discount_percent,
            reward_type=reward_type,
            flat_amount_inr=flat_amount_inr,
            freebie_label=freebie_label,
            code_prefix=code_prefix,
        )
        row: Dict[str, Any] = {
            "store_id": store_id,
            "customer_id": customer_id,
            "code": code,
            "reward_type": reward_type,
            "discount_percent": discount_percent,
            "is_jackpot": is_jackpot,
            "trigger_type": trigger_type,
            "valid_from": (valid_from or now_utc).isoformat(),
            "expires_at": expires_at.isoformat(),
            "is_redeemed": is_redeemed,
            "flat_amount_inr": flat_amount_inr,
            "min_bill_inr": min_bill_inr,
            "freebie_label": freebie_label,
            "personal_note": personal_note,
            "issued_by": issued_by,
        }
        if manual_dispatch_id:
            row["manual_dispatch_id"] = manual_dispatch_id
        try:
            resp = sb.table("coupons").insert(row).execute()
            if resp.data:
                return resp.data[0]
        except Exception:
            continue

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to generate a unique coupon code. Please retry.",
    )


def verify_coupon_lookup(store_id: str, query: str) -> Dict[str, Any]:
    """
    Match exact uppercase coupon code OR last 4-10 digits of customer phone.
    Strictly locked to store_id (cross-store vouchers are rejected).
    """
    sb = get_supabase_client()
    cleaned = query.strip().upper()

    # 1. Exact coupon code lookup (single-store lock via store_id)
    by_code = (
        sb.table("coupons")
        .select("*, customers(id, name, phone, visit_count)")
        .eq("store_id", store_id)
        .eq("code", cleaned)
        .limit(1)
        .execute()
    )
    if by_code.data:
        return by_code.data[0]

    # 2. Fallback: last 4-10 digits of customer phone
    digits = re.sub(r"\D", "", cleaned)
    if 4 <= len(digits) <= 10:
        cust_resp = (
            sb.table("customers")
            .select("id, name, phone, visit_count")
            .eq("store_id", store_id)
            .ilike("phone", f"%{digits}")
            .order("last_visit_at", desc=True)
            .limit(5)
            .execute()
        )
        if cust_resp.data:
            customer_ids = [c["id"] for c in cust_resp.data]
            coupon_resp = (
                sb.table("coupons")
                .select("*, customers(id, name, phone, visit_count)")
                .eq("store_id", store_id)
                .in_("customer_id", customer_ids)
                .order("is_redeemed", desc=False)
                .order("created_at", desc=True)
                .limit(1)
                .execute()
            )
            if coupon_resp.data:
                return coupon_resp.data[0]

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No matching coupon found for this store. Vouchers from other shops are not accepted.",
    )


def compute_bill_discount(
    reward_type: str,
    bill_amount_inr: Optional[float],
    discount_percent: Optional[int] = None,
    flat_amount_inr: Optional[int] = None,
    min_bill_inr: int = 0,
) -> Dict[str, Optional[float]]:
    """Compute exact discount_amount_inr and final_payable_inr for cashier billing math."""
    if bill_amount_inr is None or bill_amount_inr <= 0:
        return {"discount_amount_inr": None, "final_payable_inr": None}

    cent = Decimal("0.01")
    bill = Decimal(str(bill_amount_inr)).quantize(cent, rounding=ROUND_HALF_UP)
    minimum = Decimal(str(min_bill_inr))
    if minimum > 0 and bill < minimum:
        return {"discount_amount_inr": 0.0, "final_payable_inr": float(bill)}

    discount = Decimal("0")
    if reward_type == "flat_gift_card" and flat_amount_inr:
        discount = min(bill, Decimal(str(flat_amount_inr)))
    elif reward_type == "percent_discount" and discount_percent:
        discount = (bill * Decimal(str(discount_percent)) / Decimal("100")).quantize(
            cent, rounding=ROUND_HALF_UP
        )
    final_payable = max(Decimal("0"), bill - discount).quantize(cent, rounding=ROUND_HALF_UP)
    discount = discount.quantize(cent, rounding=ROUND_HALF_UP)
    return {
        "discount_amount_inr": float(discount),
        "final_payable_inr": float(final_payable),
    }


def redeem_coupon_atomic(
    store_id: str,
    coupon_id: str,
    bill_amount_inr: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Atomically verify is_redeemed=False and expires_at > now(), mark redeemed,
    and increment customer visit_count + last_visit_at.
    """
    sb = get_supabase_client()
    now_iso = datetime.now(timezone.utc).isoformat()

    existing_resp = (
        sb.table("coupons")
        .select("*, customers(id, name, phone, visit_count)")
        .eq("store_id", store_id)
        .eq("id", coupon_id)
        .limit(1)
        .execute()
    )
    if not existing_resp.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Coupon not found for this store.",
        )

    coupon = existing_resp.data[0]
    if (coupon.get("reward_type") or "percent_discount") == "percent_discount" and coupon.get("discount_percent") == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="This was a 'Better Luck Next Time' outcome and has no redeemable discount.",
        )

    if coupon.get("is_redeemed"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Coupon already redeemed at {coupon.get('redeemed_at')}.",
        )

    valid_from_raw = coupon.get("valid_from")
    if valid_from_raw:
        vf_dt = datetime.fromisoformat(str(valid_from_raw).replace("Z", "+00:00"))
        if vf_dt > datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Next-Visit Gift Pass unlocks on your next visit (valid from {vf_dt.astimezone(IST).strftime('%d %b, %I:%M %p IST')}).",
            )

    expires_at = datetime.fromisoformat(coupon["expires_at"].replace("Z", "+00:00"))
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This coupon has expired.",
        )

    cent = Decimal("0.01")
    normalized_bill: Optional[float] = None
    if bill_amount_inr is not None:
        normalized_bill = float(
            Decimal(str(bill_amount_inr)).quantize(cent, rounding=ROUND_HALF_UP)
        )

    min_bill = int(coupon.get("min_bill_inr") or 0)
    if normalized_bill is not None and min_bill > 0 and normalized_bill < min_bill:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Minimum bill amount of ₹{min_bill} is required for this voucher.",
        )

    bill_math = compute_bill_discount(
        reward_type=coupon.get("reward_type") or "percent_discount",
        bill_amount_inr=normalized_bill,
        discount_percent=coupon.get("discount_percent"),
        flat_amount_inr=coupon.get("flat_amount_inr"),
        min_bill_inr=min_bill,
    )

    # Atomic conditional update (guards against concurrent double-clicks)
    updated_resp = (
        sb.table("coupons")
        .update(
            {
                "is_redeemed": True,
                "redeemed_at": now_iso,
                "bill_amount_inr": normalized_bill,
                "discount_amount_inr": bill_math["discount_amount_inr"],
                "final_payable_inr": bill_math["final_payable_inr"],
            }
        )
        .eq("id", coupon_id)
        .eq("store_id", store_id)
        .eq("is_redeemed", False)
        .execute()
    )
    if not updated_resp.data:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Coupon was already redeemed by another cashier.",
        )

    customer = coupon.get("customers") or {}
    new_visit_count = int(customer.get("visit_count") or 1) + 1
    sb.table("customers").update(
        {
            "visit_count": new_visit_count,
            "last_visit_at": now_iso,
        }
    ).eq("id", coupon["customer_id"]).eq("store_id", store_id).execute()

    result = updated_resp.data[0]
    result["customer_name"] = customer.get("name", "Valued Customer")
    result["new_visit_count"] = new_visit_count
    return result
