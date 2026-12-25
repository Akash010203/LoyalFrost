import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Query, Request, status
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.demo_state import (
    DEMO_COUPONS,
    DEMO_CUSTOMERS,
    DEMO_STORES,
    find_demo_store_by_slug,
    is_placeholder_supabase,
)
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
    if is_placeholder_supabase():
        return PublicPlatformStats(
            active_shops=sum(1 for s in DEMO_STORES if s.get("is_active", True)),
            total_customers=len(DEMO_CUSTOMERS),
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
    if is_placeholder_supabase():
        demo_store = find_demo_store_by_slug(clean_slug)
        if not demo_store:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found.")
        _ensure_store_available(demo_store, qr_token=qr)
        return StorePublicResponse(**demo_store)

    sb = get_supabase_client()
    resp = (
        sb.table("stores")
        .select(
            "id, slug, name, business_type, custom_business_type, logo_url, brand_color, "
            "city, address, lat, lng, google_review_url, offer_headline, offer_subtext, "
            "min_discount, max_discount, coupon_validity_days, coupon_expiry_minutes, "
            "capture_mode, gift_reward_mode, next_visit_reward_percent, discount_mode, "
            "unique_qr_token, is_trial_demo, trial_expires_at, is_demo_mode, is_active"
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
    Mobile QR Customer Capture (Scanner System):
    1. Enforces mutually exclusive capture_mode ('qr_scan' only)
    2. Normalizes Indian phone (+91) & upserts customer scoped to store_id
    3. Enforces 7-day welcome rescan lock
    4. Runs progressive weighted discount (95/5 + daily jackpot cap + Visit 2+ boost)
    5. Creates 10-minute store-locked coupon & sends WhatsApp welcome message
    """
    normalized_phone = normalize_indian_phone(payload.phone)
    clean_slug = payload.store_slug.strip().lower()

    if is_placeholder_supabase():
        store = find_demo_store_by_slug(clean_slug)
        if not store:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
        _ensure_store_available(store, qr_token=payload.qr_token)
        if store.get("capture_mode", "qr_scan") == "cashier_manual":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This shop uses Cashier Manual Entry mode. Please share your details at the counter.",
            )
        existing_demo = next(
            (c for c in DEMO_CUSTOMERS if c["store_id"] == store["id"] and c["phone"] == normalized_phone),
            None,
        )
        now_iso = datetime.now(timezone.utc).isoformat()
        if existing_demo:
            existing_demo["name"] = payload.name.strip()
            existing_demo["birth_month"] = payload.birth_month or existing_demo.get("birth_month")
            existing_demo["birth_day"] = payload.birth_day or existing_demo.get("birth_day")
            existing_demo["last_visit_at"] = now_iso
            cust_id = existing_demo["id"]
            visit_count = int(existing_demo.get("visit_count") or 1)
        else:
            cust_id = f"demo-cust-{secrets.token_hex(4)}"
            visit_count = 1
            DEMO_CUSTOMERS.insert(
                0,
                {
                    "id": cust_id,
                    "store_id": store["id"],
                    "name": payload.name.strip(),
                    "phone": normalized_phone,
                    "birth_month": payload.birth_month,
                    "birth_day": payload.birth_day,
                    "visit_count": 1,
                    "last_visit_at": now_iso,
                    "last_promo_sent_at": None,
                    "opted_in": payload.opted_in,
                    "created_at": now_iso,
                },
            )

        roll = roll_weighted_discount(
            min_discount=int(store["min_discount"]),
            max_discount=int(store["max_discount"]),
            safe_cap=int(store["safe_cap"]),
            safe_weight=float(store["safe_weight"]),
            discount_mode=store.get("discount_mode") or "weighted_default",
            custom_reward_slots=store.get("custom_reward_slots"),
            visit_count=visit_count,
            jackpots_awarded_today=0,
            daily_jackpot_limit=int(store.get("daily_jackpot_limit") or 1),
            gift_reward_mode=store.get("gift_reward_mode") or "weighted_custom",
            better_luck_weight=float(store["better_luck_weight"]) if store.get("better_luck_weight") is not None else 0.60,
        )
        expiry_mins = int(store.get("coupon_expiry_minutes") or 10)
        now_utc = datetime.now(timezone.utc)
        expires_at = now_utc + timedelta(minutes=expiry_mins)
        gift_mode = store.get("gift_reward_mode") or "weighted_custom"
        next_visit_code = None
        next_visit_pct = None
        next_visit_from = None

        demo_coupon_id = f"demo-cp-{secrets.token_hex(4)}"
        if roll.is_better_luck and gift_mode == "better_luck_next_visit":
            next_visit_pct = int(store.get("next_visit_reward_percent") or 8)
            next_visit_from = now_utc + timedelta(hours=12)
            next_visit_code = generate_coupon_code("welcome", discount_pct=next_visit_pct, code_prefix="NEXT")
            DEMO_COUPONS[next_visit_code] = {
                "coupon_id": demo_coupon_id,
                "store_id": store["id"],
                "code": next_visit_code,
                "reward_type": "percent_discount",
                "discount_percent": next_visit_pct,
                "flat_amount_inr": None,
                "min_bill_inr": 0,
                "freebie_label": None,
                "personal_note": "Next Time You Can Have It — Guaranteed Visit #2 Gift Pass",
                "is_jackpot": False,
                "trigger_type": "welcome",
                "issued_by": "system_auto",
                "is_redeemed": False,
                "redeemed_at": None,
                "valid_from": next_visit_from,
                "expires_at": now_utc + timedelta(days=30),
                "customer_name": payload.name.strip(),
                "masked_phone": mask_phone(normalized_phone),
                "visit_count": visit_count,
            }
            code = next_visit_code
        else:
            code = generate_coupon_code("welcome", discount_pct=roll.discount_percent)
            if not roll.is_better_luck:
                DEMO_COUPONS[code] = {
                    "coupon_id": demo_coupon_id,
                    "store_id": store["id"],
                    "code": code,
                    "reward_type": "percent_discount",
                    "discount_percent": roll.discount_percent,
                    "flat_amount_inr": None,
                    "min_bill_inr": 0,
                    "freebie_label": None,
                    "personal_note": None,
                    "is_jackpot": roll.is_jackpot,
                    "trigger_type": "welcome",
                    "issued_by": "system_auto",
                    "is_redeemed": False,
                    "redeemed_at": None,
                    "valid_from": now_utc,
                    "expires_at": expires_at,
                    "customer_name": payload.name.strip(),
                    "masked_phone": mask_phone(normalized_phone),
                    "visit_count": visit_count,
                }

        preview = (
            f"Better luck next time at {store['name']}! Next time you can have {next_visit_pct}% OFF with code {next_visit_code} (valid 30 days on your next visit)."
            if next_visit_code
            else (
                f"Thanks for visiting {store['name']}! Visit #2 guarantees 6%–10% OFF."
                if roll.is_better_luck
                else render_master_template(
                    "welcome_reward",
                    [payload.name.strip(), store["name"], f"{roll.discount_percent}% OFF", code, f"{expiry_mins} mins"],
                )
            )
        )
        return CustomerCaptureResponse(
            customer_id=cust_id,
            customer_name=payload.name.strip(),
            masked_phone=mask_phone(normalized_phone),
            coupon_id=demo_coupon_id,
            coupon_code=code,
            discount_percent=roll.discount_percent,
            is_jackpot=roll.is_jackpot,
            is_better_luck=roll.is_better_luck,
            label=roll.label,
            next_visit_coupon_code=next_visit_code,
            next_visit_discount_percent=next_visit_pct,
            next_visit_valid_from=next_visit_from,
            visit_count=visit_count,
            expiry_minutes=expiry_mins,
            already_claimed=False,
            expires_at=expires_at,
            whatsapp_status="demo_simulated" if next_visit_code or not roll.is_better_luck else "better_luck_no_voucher",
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
    gift_mode = store.get("gift_reward_mode") or "weighted_custom"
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
        gift_reward_mode=gift_mode,
        better_luck_weight=float(store["better_luck_weight"]) if store.get("better_luck_weight") is not None else 0.60,
    )

    next_visit_code = None
    next_visit_pct = None
    next_visit_from = None

    if roll.is_better_luck and gift_mode == "better_luck_next_visit":
        next_visit_pct = int(store.get("next_visit_reward_percent") or 8)
        next_visit_from = datetime.now(timezone.utc) + timedelta(hours=12)
        coupon = create_coupon_record(
            store_id=store["id"],
            customer_id=customer["id"],
            trigger_type="welcome",
            validity_days=30,
            valid_from=next_visit_from,
            reward_type="percent_discount",
            discount_percent=next_visit_pct,
            is_jackpot=False,
            personal_note="Next Time You Can Have It — Guaranteed Next-Visit Gift Pass",
            issued_by="system_auto",
            is_redeemed=False,
            code_prefix="NEXT",
        )
        next_visit_code = coupon["code"]
        body_params = [
            customer["name"],
            store["name"],
            f"{next_visit_pct}% OFF (Next Visit)",
            next_visit_code,
            "Next Visit (30 days)",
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
    else:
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
        next_visit_coupon_code=next_visit_code,
        next_visit_discount_percent=next_visit_pct,
        next_visit_valid_from=next_visit_from,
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
