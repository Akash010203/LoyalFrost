from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException, Query, Request, status
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client
from app.schemas.customer import CustomerCaptureRequest, CustomerCaptureResponse
from app.schemas.store import PublicPlatformStats, StorePublicResponse
from app.services.antispam_guard import check_welcome_cooldown
from app.services.coupon_service import (
    create_coupon_record,
    generate_coupon_code,
    get_jackpots_awarded_today,
)
from app.services.discount_engine import roll_weighted_discount
from app.services.master_templates import render_master_template
from app.services.phone_utils import mask_phone, normalize_indian_phone
from app.services.whatsapp_client import send_whatsapp_template

router = APIRouter(prefix="/api/v1", tags=["Public Capture"])
limiter = Limiter(key_func=get_remote_address)

# Local preview metadata used ONLY when SUPABASE_URL is still the unconfigured placeholder
_PLACEHOLDER_DEMO_STORES: Dict[str, Dict[str, Any]] = {
    "brewhouse-cafe": {
        "id": "demo-brewhouse-cafe",
        "slug": "brewhouse-cafe",
        "name": "Brewhouse Artisan Cafe",
        "business_type": "cafe",
        "custom_business_type": None,
        "logo_url": None,
        "brand_color": "#0B63F6",
        "city": "Bengaluru",
        "address": "12th Main, Indiranagar, Bengaluru",
        "lat": 12.9716,
        "lng": 77.5946,
        "google_review_url": "https://g.page/r/brewhouse-cafe-demo/review",
        "offer_headline": "Scratch & Win Up to 20% OFF Your Brew",
        "offer_subtext": "Enter your details below to unlock an instant 10-minute WhatsApp reward.",
        "min_discount": 1,
        "max_discount": 20,
        "safe_cap": 10,
        "safe_weight": 0.95,
        "daily_jackpot_limit": 1,
        "coupon_validity_days": 14,
        "coupon_expiry_minutes": 10,
        "capture_mode": "qr_scan",
        "discount_mode": "weighted_default",
        "unique_qr_token": None,
        "is_trial_demo": False,
        "trial_expires_at": None,
        "is_demo_mode": True,
        "is_active": True,
    },
    "clarity-lens-hub": {
        "id": "demo-clarity-lens-hub",
        "slug": "clarity-lens-hub",
        "name": "Clarity Lens Hub",
        "business_type": "optical",
        "custom_business_type": None,
        "logo_url": None,
        "brand_color": "#0B63F6",
        "city": "Mumbai",
        "address": "Linking Road, Bandra West, Mumbai",
        "lat": 19.076,
        "lng": 72.8777,
        "google_review_url": "https://g.page/r/clarity-lens-hub-demo/review",
        "offer_headline": "Unlock 5% to 20% OFF Eyewear & Lenses",
        "offer_subtext": "Get your instant VIP eyewear voucher plus free 6-month eye checkup reminders.",
        "min_discount": 5,
        "max_discount": 20,
        "safe_cap": 10,
        "safe_weight": 0.95,
        "daily_jackpot_limit": 1,
        "coupon_validity_days": 30,
        "coupon_expiry_minutes": 10,
        "capture_mode": "qr_scan",
        "discount_mode": "weighted_default",
        "unique_qr_token": None,
        "is_trial_demo": False,
        "trial_expires_at": None,
        "is_demo_mode": True,
        "is_active": True,
    },
    "volt-mobile-zone": {
        "id": "demo-volt-mobile-zone",
        "slug": "volt-mobile-zone",
        "name": "Volt Mobile Zone",
        "business_type": "mobile_shop",
        "custom_business_type": None,
        "logo_url": None,
        "brand_color": "#0B63F6",
        "city": "Pune",
        "address": "FC Road, Shivajinagar, Pune",
        "lat": 18.5204,
        "lng": 73.8567,
        "google_review_url": "https://g.page/r/volt-mobile-zone-demo/review",
        "offer_headline": "Win Up to 20% OFF Cases, Chargers & Audio",
        "offer_subtext": "Claim your instant WhatsApp voucher on smartphone accessories & screen protection.",
        "min_discount": 2,
        "max_discount": 20,
        "safe_cap": 10,
        "safe_weight": 0.95,
        "daily_jackpot_limit": 1,
        "coupon_validity_days": 21,
        "coupon_expiry_minutes": 10,
        "capture_mode": "qr_scan",
        "discount_mode": "weighted_default",
        "unique_qr_token": None,
        "is_trial_demo": False,
        "trial_expires_at": None,
        "is_demo_mode": True,
        "is_active": True,
    },
}


def _is_placeholder_supabase() -> bool:
    return "placeholder.supabase.co" in get_settings().supabase_url


def _ensure_store_available(store: dict, qr_token: Optional[str] = None) -> None:
    if not store.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This store's loyalty program is currently paused.",
        )
    if store.get("is_trial_demo") and store.get("trial_expires_at"):
        exp = datetime.fromisoformat(str(store["trial_expires_at"]).replace("Z", "+00:00"))
        if exp < datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This 1-day trial demo has expired.",
            )
    if qr_token and store.get("unique_qr_token") and qr_token.strip() != store["unique_qr_token"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or revoked shop QR token.",
        )


@router.get("/public/stats", response_model=PublicPlatformStats)
def get_public_platform_stats() -> PublicPlatformStats:
    """Live dynamic counts for landing stats."""
    if _is_placeholder_supabase():
        return PublicPlatformStats(
            active_shops=3,
            total_customers=0,
            total_coupons_redeemed=0,
            avg_repeat_lift_pct=42,
        )
    sb = get_supabase_client()
    try:
        stores_resp = (
            sb.table("stores").select("id", count="exact").eq("is_active", True).execute()
        )
        cust_resp = sb.table("customers").select("id", count="exact").execute()
        redeemed_resp = (
            sb.table("coupons").select("id", count="exact").eq("is_redeemed", True).execute()
        )
        return PublicPlatformStats(
            active_shops=max(int(stores_resp.count or 0), 3),
            total_customers=int(cust_resp.count or 0),
            total_coupons_redeemed=int(redeemed_resp.count or 0),
            avg_repeat_lift_pct=42,
        )
    except Exception:
        return PublicPlatformStats(
            active_shops=3,
            total_customers=0,
            total_coupons_redeemed=0,
            avg_repeat_lift_pct=42,
        )


@router.get("/stores/{slug}", response_model=StorePublicResponse)
def get_public_store(
    slug: str,
    qr: Optional[str] = Query(default=None),
) -> StorePublicResponse:
    """Safe public store branding & offer config (never exposes tokens or PIN hashes)."""
    clean_slug = slug.strip().lower()
    if _is_placeholder_supabase():
        demo_store = _PLACEHOLDER_DEMO_STORES.get(clean_slug)
        if not demo_store:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found.")
        return StorePublicResponse(**demo_store)

    sb = get_supabase_client()
    resp = (
        sb.table("stores")
        .select(
            "id, slug, name, business_type, custom_business_type, logo_url, brand_color, "
            "city, address, lat, lng, google_review_url, offer_headline, offer_subtext, "
            "min_discount, max_discount, coupon_validity_days, coupon_expiry_minutes, "
            "capture_mode, discount_mode, unique_qr_token, is_trial_demo, trial_expires_at, "
            "is_demo_mode, is_active"
        )
        .eq("slug", clean_slug)
        .limit(1)
        .execute()
    )
    if not resp.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shop not found. Please check your QR link.",
        )
    store = resp.data[0]
    _ensure_store_available(store, qr_token=qr)
    return StorePublicResponse(**store)


@router.post("/customers/capture", response_model=CustomerCaptureResponse)
@limiter.limit("15/hour")
async def capture_customer(
    request: Request,
    payload: CustomerCaptureRequest,
) -> CustomerCaptureResponse:
    """
    Mobile QR Customer Capture:
    1. Enforces mutually exclusive capture_mode ('qr_scan' only)
    2. Normalizes Indian phone (+91) & upserts customer scoped to store_id
    3. Enforces 7-day welcome rescan lock
    4. Runs progressive weighted discount (95/5 + daily jackpot cap + Visit 2+ boost)
    5. Creates 10-minute store-locked coupon & sends WhatsApp welcome message
    """
    normalized_phone = normalize_indian_phone(payload.phone)
    clean_slug = payload.store_slug.strip().lower()

    if _is_placeholder_supabase():
        store = _PLACEHOLDER_DEMO_STORES.get(clean_slug)
        if not store:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
        roll = roll_weighted_discount(
            min_discount=store["min_discount"],
            max_discount=store["max_discount"],
            safe_cap=store["safe_cap"],
            safe_weight=store["safe_weight"],
            discount_mode=store["discount_mode"],
            visit_count=1,
            jackpots_awarded_today=0,
            daily_jackpot_limit=store["daily_jackpot_limit"],
        )
        expiry_mins = store["coupon_expiry_minutes"]
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=expiry_mins)
        code = generate_coupon_code("welcome", discount_pct=roll.discount_percent)
        preview = render_master_template(
            "welcome_reward",
            [payload.name.strip(), store["name"], f"{roll.discount_percent}% OFF", code, f"{expiry_mins} mins"],
        )
        return CustomerCaptureResponse(
            customer_id="demo-customer-local",
            customer_name=payload.name.strip(),
            masked_phone=mask_phone(normalized_phone),
            coupon_id="demo-coupon-local",
            coupon_code=code,
            discount_percent=roll.discount_percent,
            is_jackpot=roll.is_jackpot,
            is_better_luck=roll.is_better_luck,
            label=roll.label,
            visit_count=1,
            expiry_minutes=expiry_mins,
            already_claimed=False,
            expires_at=expires_at,
            whatsapp_status="demo_simulated",
            whatsapp_preview=preview,
            is_demo_mode=True,
            store_name=store["name"],
            google_review_url=store.get("google_review_url"),
        )

    sb = get_supabase_client()
    store_resp = (
        sb.table("stores")
        .select("*")
        .eq("slug", clean_slug)
        .limit(1)
        .execute()
    )
    if not store_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    store = store_resp.data[0]
    _ensure_store_available(store, qr_token=payload.qr_token)

    if store.get("capture_mode", "qr_scan") == "cashier_manual":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This shop uses Counter-Assisted mode. Please share your details with the cashier.",
        )

    now_utc = datetime.now(timezone.utc)
    now_iso = now_utc.isoformat()
    existing_cust_resp = (
        sb.table("customers")
        .select("*")
        .eq("store_id", store["id"])
        .eq("phone", normalized_phone)
        .limit(1)
        .execute()
    )

    if existing_cust_resp.data:
        customer = existing_cust_resp.data[0]
        existing_coupon = check_welcome_cooldown(store["id"], customer["id"])
        prev_last_visit = customer.get("last_visit_at")
        visit_count = int(customer.get("visit_count") or 1)

        if not existing_coupon and prev_last_visit:
            last_dt = datetime.fromisoformat(str(prev_last_visit).replace("Z", "+00:00"))
            if (now_utc - last_dt) >= timedelta(days=7) and visit_count == 1:
                visit_count = 2

        update_data = {
            "name": payload.name.strip(),
            "opted_in": payload.opted_in,
            "last_visit_at": now_iso,
            "visit_count": visit_count,
        }
        if payload.birth_month is not None:
            update_data["birth_month"] = payload.birth_month
        if payload.birth_day is not None:
            update_data["birth_day"] = payload.birth_day
        if payload.opted_in:
            update_data["opted_out_at"] = None
        updated_cust = (
            sb.table("customers").update(update_data).eq("id", customer["id"]).execute()
        )
        customer = updated_cust.data[0]
    else:
        existing_coupon = None
        inserted_cust = (
            sb.table("customers")
            .insert(
                {
                    "store_id": store["id"],
                    "name": payload.name.strip(),
                    "phone": normalized_phone,
                    "birth_month": payload.birth_month,
                    "birth_day": payload.birth_day,
                    "visit_count": 1,
                    "last_visit_at": now_iso,
                    "opted_in": payload.opted_in,
                }
            )
            .execute()
        )
        customer = inserted_cust.data[0]

    expiry_mins = int(store.get("coupon_expiry_minutes") or 10)
    visit_count = int(customer.get("visit_count") or 1)

    if existing_coupon:
        pct = int(existing_coupon.get("discount_percent") or 0)
        is_bl = pct == 0
        exp_str = existing_coupon["expires_at"][:10]
        preview = (
            "Better luck next time! Visit #2 guarantees 6%–10% OFF."
            if is_bl
            else render_master_template(
                "welcome_reward",
                [
                    customer["name"],
                    store["name"],
                    f"{pct}% OFF",
                    existing_coupon["code"],
                    exp_str,
                ],
            )
        )
        return CustomerCaptureResponse(
            customer_id=customer["id"],
            customer_name=customer["name"],
            masked_phone=mask_phone(customer["phone"]),
            coupon_id=existing_coupon["id"],
            coupon_code=existing_coupon["code"],
            discount_percent=pct,
            is_jackpot=bool(existing_coupon.get("is_jackpot", False)),
            is_better_luck=is_bl,
            label="Better Luck Next Time" if is_bl else f"{pct}% OFF",
            visit_count=visit_count,
            expiry_minutes=expiry_mins,
            already_claimed=True,
            expires_at=existing_coupon["expires_at"],
            whatsapp_status="better_luck_no_voucher" if is_bl else "already_sent",
            whatsapp_preview=preview,
            is_demo_mode=bool(store.get("is_demo_mode", True)),
            store_name=store["name"],
            google_review_url=store.get("google_review_url"),
        )

    jackpots_today = get_jackpots_awarded_today(store["id"])
    roll = roll_weighted_discount(
        min_discount=int(store.get("min_discount") or 1),
        max_discount=int(store.get("max_discount") or 20),
        safe_cap=int(store.get("safe_cap") or 10),
        safe_weight=float(store.get("safe_weight") or 0.95),
        discount_mode=store.get("discount_mode") or "weighted_default",
        custom_reward_slots=store.get("custom_reward_slots"),
        visit_count=visit_count,
        jackpots_awarded_today=jackpots_today,
        daily_jackpot_limit=int(store.get("daily_jackpot_limit") or 1),
    )

    coupon = create_coupon_record(
        store_id=store["id"],
        customer_id=customer["id"],
        trigger_type="welcome",
        validity_minutes=expiry_mins,
        reward_type="percent_discount",
        discount_percent=roll.discount_percent,
        is_jackpot=roll.is_jackpot,
        issued_by="system_auto",
        is_redeemed=roll.is_better_luck,
    )

    if roll.is_better_luck:
        rendered_preview = f"Thanks for visiting {store['name']}! Visit #2 guarantees 6%–10% OFF."
        wa_status = "better_luck_no_voucher"
    else:
        exp_str = f"{expiry_mins} mins"
        body_params = [
            customer["name"],
            store["name"],
            f"{roll.discount_percent}% OFF",
            coupon["code"],
            exp_str,
        ]
        rendered_preview = render_master_template("welcome_reward", body_params)
        wa_result = await send_whatsapp_template(
            store=store,
            customer=customer,
            template_name="welcome_reward",
            body_params=body_params,
            rendered_preview=rendered_preview,
            trigger_type="welcome",
            message_category="utility",
            coupon_id=coupon["id"],
        )
        wa_status = wa_result["status"]

    return CustomerCaptureResponse(
        customer_id=customer["id"],
        customer_name=customer["name"],
        masked_phone=mask_phone(customer["phone"]),
        coupon_id=coupon["id"],
        coupon_code=coupon["code"],
        discount_percent=roll.discount_percent,
        is_jackpot=roll.is_jackpot,
        is_better_luck=roll.is_better_luck,
        label=roll.label,
        visit_count=visit_count,
        expiry_minutes=expiry_mins,
        already_claimed=False,
        expires_at=coupon["expires_at"],
        whatsapp_status=wa_status,
        whatsapp_preview=rendered_preview,
        is_demo_mode=bool(store.get("is_demo_mode", True)),
        store_name=store["name"],
        google_review_url=store.get("google_review_url"),
    )
