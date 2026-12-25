"""1-Day Self-Serve Owner Trial Demo Sandbox."""
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from app.core.demo_state import DEMO_STORES, is_placeholder_supabase
from app.core.security import hash_pin
from app.core.supabase_client import get_supabase_client
from app.services.industry_presets import get_industry_preset
from app.services.owner_invite_service import lookup_clerk_user_id_by_email, send_owner_onboarding_email
from app.services.phone_utils import normalize_indian_phone

TRIAL_DURATION_HOURS = 6

router = APIRouter(prefix="/api/v1/demo", tags=["1-Day Owner Trial Demo"])

VALID_BUSINESS_TYPES = {
    "cafe",
    "restaurant",
    "optical",
    "mobile_shop",
    "salon",
    "gym",
    "bakery",
    "boutique",
    "clinic",
    "other",
}


class CreateTrialDemoRequest(BaseModel):
    shop_name: str = Field(min_length=2, max_length=100)
    owner_email: EmailStr
    owner_phone: str = Field(min_length=10, max_length=16)
    business_type: str = Field(default="cafe", max_length=60)


@router.post("/start-1day-trial", status_code=status.HTTP_201_CREATED)
async def start_one_day_demo(payload: CreateTrialDemoRequest) -> Dict[str, Any]:
    """Provision a 6-hour full-feature trial store so prospective owners can log in and test every paid feature."""
    phone_e164 = normalize_indian_phone(payload.owner_phone)
    email_lower = payload.owner_email.strip().lower()

    slug_base = "".join(c if c.isalnum() else "-" for c in payload.shop_name.lower()).strip("-")[:32] or "demo-shop"
    slug = f"{slug_base}-demo-{secrets.token_hex(2)}"
    qr_token = secrets.token_hex(12)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=TRIAL_DURATION_HOURS)
    resolved_clerk_id = await lookup_clerk_user_id_by_email(email_lower)

    raw_btype = payload.business_type.strip().lower()
    btype = raw_btype if raw_btype in VALID_BUSINESS_TYPES else "other"
    preset = get_industry_preset(btype)

    if is_placeholder_supabase():
        if any((s.get("owner_email") or "").strip().lower() == email_lower for s in DEMO_STORES):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already registered with a LoyalFrost shop or trial.",
            )
        demo_id = f"demo-trial-{secrets.token_hex(4)}"
        DEMO_STORES.insert(
            0,
            {
                "id": demo_id,
                "slug": slug,
                "name": payload.shop_name.strip(),
                "business_type": btype,
                "custom_business_type": payload.business_type.strip() if btype == "other" else None,
                "logo_url": None,
                "brand_color": "#0B63F6",
                "city": "Demo City",
                "address": "24-Hour Trial Sandbox",
                "lat": 12.9716,
                "lng": 77.5946,
                "google_review_url": None,
                "offer_headline": preset["offer_headline"],
                "offer_subtext": preset["offer_subtext"],
                "min_discount": preset["min_discount"],
                "max_discount": preset["max_discount"],
                "safe_cap": preset["safe_cap"],
                "safe_weight": 0.95,
                "discount_mode": "weighted_default",
                "gift_reward_mode": "weighted_custom",
                "next_visit_reward_percent": 8,
                "custom_reward_slots": [],
                "daily_jackpot_limit": 1,
                "coupon_expiry_minutes": 10,
                "coupon_validity_days": 14,
                "reminder_interval_days": preset["reminder_interval_days"],
                "inactivity_trigger_days": preset["reminder_interval_days"],
                "birthday_advance_days": 2,
                "avg_bill_value_inr": preset["avg_bill_value_inr"],
                "monthly_message_cap": 100,
                "owner_email": email_lower,
                "clerk_user_id": resolved_clerk_id,
                "owner_phone_e164": phone_e164,
                "unique_qr_token": qr_token,
                "whatsapp_sender_phone": None,
                "whatsapp_phone_number_id": None,
                "capture_mode": "qr_scan",
                "cashier_pin_hash": hash_pin("1234"),
                "is_demo_mode": True,
                "is_trial_demo": True,
                "trial_expires_at": expires_at.isoformat(),
                "subscription_end_date": (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat(),
                "is_active": True,
                "messages_this_month": 0,
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        await send_owner_onboarding_email(email_lower, payload.shop_name.strip(), "1234")
        return {
            "store_id": demo_id,
            "slug": slug,
            "shop_name": payload.shop_name.strip(),
            "unique_qr_token": qr_token,
            "default_cashier_pin": "1234",
            "trial_expires_at": expires_at.isoformat(),
            "duration_hours": TRIAL_DURATION_HOURS,
            "message": f"{TRIAL_DURATION_HOURS}-Hour Owner Trial activated! Sign in with your email via Clerk.",
        }

    sb = get_supabase_client()

    # Enforce 1 unique email = 1 store owner lead
    existing = (
        sb.table("stores")
        .select("id, slug, is_trial_demo, trial_expires_at")
        .eq("owner_email", email_lower)
        .limit(1)
        .execute()
    )
    if existing.data:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email is already registered with a LoyalFrost shop or trial.",
        )

    row = {
        "slug": slug,
        "name": payload.shop_name.strip(),
        "business_type": btype,
        "custom_business_type": payload.business_type.strip() if btype == "other" else None,
        "owner_email": owner_email_clean if False else email_lower,
        "clerk_user_id": resolved_clerk_id,
        "owner_phone_e164": phone_e164,
        "unique_qr_token": qr_token,
        "capture_mode": "qr_scan",
        "discount_mode": "weighted_default",
        "offer_headline": preset["offer_headline"],
        "offer_subtext": preset["offer_subtext"],
        "min_discount": preset["min_discount"],
        "max_discount": preset["max_discount"],
        "safe_cap": preset["safe_cap"],
        "safe_weight": 0.95,
        "daily_jackpot_limit": 1,
        "coupon_expiry_minutes": 10,
        "reminder_interval_days": preset["reminder_interval_days"],
        "inactivity_trigger_days": preset["reminder_interval_days"],
        "avg_bill_value_inr": preset["avg_bill_value_inr"],
        "monthly_message_cap": 100,
        "cashier_pin_hash": hash_pin("1234"),
        "is_demo_mode": True,
        "is_trial_demo": True,
        "trial_expires_at": expires_at.isoformat(),
        "subscription_end_date": (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat(),
        "is_active": True,
    }
    resp = sb.table("stores").insert(row).execute()
    created = resp.data[0]
    await send_owner_onboarding_email(email_lower, created["name"], "1234")
    return {
        "store_id": created["id"],
        "slug": created["slug"],
        "shop_name": created["name"],
        "unique_qr_token": qr_token,
        "default_cashier_pin": "1234",
        "trial_expires_at": expires_at.isoformat(),
        "duration_hours": TRIAL_DURATION_HOURS,
        "message": f"{TRIAL_DURATION_HOURS}-Hour Owner Trial activated! Sign in with your email via Clerk.",
    }
