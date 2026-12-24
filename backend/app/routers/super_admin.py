import secrets
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import hash_pin, require_super_admin
from app.core.supabase_client import get_supabase_client
from app.schemas.admin import (
    AdminCreateStoreRequest,
    AdminOverviewResponse,
    AdminStoreListResponse,
    AdminStoreSummary,
    AdminUpdateStoreRequest,
)
from app.services.industry_presets import get_industry_preset
from app.services.phone_utils import normalize_indian_phone

router = APIRouter(prefix="/api/v1/admin", tags=["Agency Super-Admin"])

DEFAULT_AGENCY_RETAINER_INR = 2999


def _serialize_admin_summary(
    s: Dict[str, Any],
    customer_count: int = 0,
    messages_this_month: int = 0,
) -> AdminStoreSummary:
    return AdminStoreSummary(
        id=s["id"],
        slug=s["slug"],
        name=s["name"],
        business_type=s["business_type"],
        custom_business_type=s.get("custom_business_type"),
        reminder_days=s.get("reminder_interval_days"),
        city=s.get("city"),
        lat=s.get("lat"),
        lng=s.get("lng"),
        owner_email=s.get("owner_email"),
        owner_phone_e164=s.get("owner_phone_e164"),
        unique_qr_token=s.get("unique_qr_token"),
        whatsapp_sender_phone=s.get("whatsapp_sender_phone"),
        whatsapp_phone_number_id=s.get("whatsapp_phone_number_id") or s.get("whatsapp_phone_id"),
        capture_mode=s.get("capture_mode") or "qr_scan",
        subscription_end_date=str(s["subscription_end_date"])[:10] if s.get("subscription_end_date") else None,
        daily_jackpot_limit=int(s.get("daily_jackpot_limit") or 1),
        is_active=bool(s.get("is_active", True)),
        is_demo_mode=bool(s.get("is_demo_mode", True)),
        is_trial_demo=bool(s.get("is_trial_demo", False)),
        trial_expires_at=s.get("trial_expires_at"),
        monthly_message_cap=int(s.get("monthly_message_cap", 500)),
        customer_count=customer_count,
        messages_this_month=messages_this_month,
        created_at=s["created_at"],
    )


@router.get("/overview", response_model=AdminOverviewResponse)
def admin_overview(_: Dict[str, Any] = Depends(require_super_admin)) -> AdminOverviewResponse:
    sb = get_supabase_client()
    month_start = datetime.now(timezone.utc).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    ).isoformat()

    stores = sb.table("stores").select("id, is_active, is_demo_mode").execute().data or []
    customers_count = int(
        (sb.table("customers").select("id", count="exact").execute()).count or 0
    )
    monthly_msgs = int(
        (
            sb.table("message_logs")
            .select("id", count="exact")
            .gte("sent_at", month_start)
            .neq("status", "failed")
            .execute()
        ).count
        or 0
    )

    active_stores = sum(1 for s in stores if s.get("is_active"))
    demo_stores = sum(1 for s in stores if s.get("is_demo_mode"))
    paying_stores = sum(1 for s in stores if s.get("is_active") and not s.get("is_demo_mode"))

    return AdminOverviewResponse(
        total_stores=len(stores),
        active_stores=active_stores,
        demo_stores=demo_stores,
        total_customers=customers_count,
        monthly_messages_sent=monthly_msgs,
        estimated_agency_mrr_inr=max(paying_stores, active_stores) * DEFAULT_AGENCY_RETAINER_INR,
    )


@router.get("/stores", response_model=AdminStoreListResponse)
def admin_list_stores(_: Dict[str, Any] = Depends(require_super_admin)) -> AdminStoreListResponse:
    sb = get_supabase_client()
    month_start = datetime.now(timezone.utc).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    ).isoformat()

    stores = sb.table("stores").select("*").order("created_at", desc=True).execute().data or []
    items = []
    for s in stores:
        c_count = int(
            (sb.table("customers").select("id", count="exact").eq("store_id", s["id"]).execute()).count
            or 0
        )
        m_count = int(
            (
                sb.table("message_logs")
                .select("id", count="exact")
                .eq("store_id", s["id"])
                .gte("sent_at", month_start)
                .execute()
            ).count
            or 0
        )
        items.append(_serialize_admin_summary(s, customer_count=c_count, messages_this_month=m_count))
    return AdminStoreListResponse(items=items, total=len(items))


@router.post("/stores", response_model=AdminStoreSummary, status_code=status.HTTP_201_CREATED)
def admin_create_store(
    payload: AdminCreateStoreRequest,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> AdminStoreSummary:
    """60-second new shop onboarding with unique QR, Clerk owner email binding, WA sender & capture mode."""
    sb = get_supabase_client()
    preset = get_industry_preset(payload.business_type)

    existing = sb.table("stores").select("id").eq("slug", payload.slug).limit(1).execute()
    if existing.data:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Slug '{payload.slug}' is already taken.",
        )

    owner_email_clean = payload.owner_email.strip().lower() if payload.owner_email else None
    if owner_email_clean:
        dup_email = sb.table("stores").select("id").eq("owner_email", owner_email_clean).limit(1).execute()
        if dup_email.data:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Owner email '{owner_email_clean}' is already bound to another shop (1 email = 1 shop).",
            )

    owner_phone = normalize_indian_phone(payload.owner_phone_e164) if payload.owner_phone_e164 else None
    wa_sender = normalize_indian_phone(payload.whatsapp_sender_phone) if payload.whatsapp_sender_phone else None
    days = payload.reminder_days or preset["reminder_interval_days"]

    row = {
        "slug": payload.slug,
        "name": payload.name.strip(),
        "business_type": payload.business_type,
        "custom_business_type": payload.custom_business_type,
        "city": payload.city,
        "lat": payload.lat,
        "lng": payload.lng,
        "address": payload.address,
        "google_review_url": payload.google_review_url,
        "owner_email": owner_email_clean,
        "owner_phone_e164": owner_phone,
        "unique_qr_token": secrets.token_hex(12),
        "whatsapp_sender_phone": wa_sender,
        "whatsapp_phone_number_id": payload.whatsapp_phone_number_id,
        "whatsapp_phone_id": payload.whatsapp_phone_number_id,
        "whatsapp_access_token": payload.whatsapp_access_token,
        "capture_mode": payload.capture_mode,
        "discount_mode": "weighted_default",
        "subscription_end_date": payload.subscription_end_date,
        "offer_headline": preset["offer_headline"],
        "offer_subtext": preset["offer_subtext"],
        "min_discount": preset["min_discount"],
        "max_discount": preset["max_discount"],
        "safe_cap": preset["safe_cap"],
        "safe_weight": 0.95,
        "daily_jackpot_limit": payload.daily_jackpot_limit,
        "coupon_expiry_minutes": 10,
        "coupon_validity_days": 14,
        "reminder_interval_days": days,
        "inactivity_trigger_days": days,
        "avg_bill_value_inr": preset["avg_bill_value_inr"],
        "monthly_message_cap": payload.monthly_message_cap,
        "cashier_pin_hash": hash_pin(payload.cashier_pin),
        "is_demo_mode": payload.is_demo_mode,
        "is_active": True,
    }
    resp = sb.table("stores").insert(row).execute()
    created = resp.data[0]
    return _serialize_admin_summary(created)


@router.patch("/stores/{store_id}", response_model=AdminStoreSummary)
def admin_update_store(
    store_id: str,
    payload: AdminUpdateStoreRequest,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> AdminStoreSummary:
    """Instant Active/Paused kill-switch, Demo/Live toggle, Capture Mode switch, or sub date update."""
    sb = get_supabase_client()
    data = payload.model_dump(exclude_unset=True)
    if "reminder_days" in data:
        days = data.pop("reminder_days")
        if days is not None:
            data["reminder_interval_days"] = days
            data["inactivity_trigger_days"] = days
    if "whatsapp_phone_number_id" in data:
        data["whatsapp_phone_id"] = data["whatsapp_phone_number_id"]
    if "owner_email" in data and data["owner_email"]:
        data["owner_email"] = data["owner_email"].strip().lower()
    if "owner_phone_e164" in data and data["owner_phone_e164"]:
        data["owner_phone_e164"] = normalize_indian_phone(data["owner_phone_e164"])
    if "whatsapp_sender_phone" in data and data["whatsapp_sender_phone"]:
        data["whatsapp_sender_phone"] = normalize_indian_phone(data["whatsapp_sender_phone"])

    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields provided.")

    resp = sb.table("stores").update(data).eq("id", store_id).execute()
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    return _serialize_admin_summary(resp.data[0])
