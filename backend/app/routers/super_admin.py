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

router = APIRouter(prefix="/api/v1/admin", tags=["Agency Super-Admin"])

DEFAULT_AGENCY_RETAINER_INR = 2999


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
        items.append(
            AdminStoreSummary(
                id=s["id"],
                slug=s["slug"],
                name=s["name"],
                business_type=s["business_type"],
                custom_business_type=s.get("custom_business_type"),
                reminder_days=s.get("reminder_interval_days"),
                city=s.get("city"),
                lat=s.get("lat"),
                lng=s.get("lng"),
                is_active=bool(s.get("is_active", True)),
                is_demo_mode=bool(s.get("is_demo_mode", True)),
                monthly_message_cap=int(s.get("monthly_message_cap", 500)),
                customer_count=c_count,
                messages_this_month=m_count,
                created_at=s["created_at"],
            )
        )
    return AdminStoreListResponse(items=items, total=len(items))


@router.post("/stores", response_model=AdminStoreSummary, status_code=status.HTTP_201_CREATED)
def admin_create_store(
    payload: AdminCreateStoreRequest,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> AdminStoreSummary:
    """60-second new shop onboarding with automatic industry presets & bcrypt PIN hashing."""
    sb = get_supabase_client()
    preset = get_industry_preset(payload.business_type)

    existing = sb.table("stores").select("id").eq("slug", payload.slug).limit(1).execute()
    if existing.data:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Slug '{payload.slug}' is already taken.",
        )

    owner_user_id = None
    if payload.owner_email:
        try:
            invite_resp = sb.auth.admin.invite_user_by_email(payload.owner_email)
            if invite_resp and invite_resp.user:
                owner_user_id = invite_resp.user.id
        except Exception:
            owner_user_id = None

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
        "offer_headline": preset["offer_headline"],
        "offer_subtext": preset["offer_subtext"],
        "min_discount": preset["min_discount"],
        "max_discount": preset["max_discount"],
        "safe_cap": preset["safe_cap"],
        "safe_weight": 0.85,
        "coupon_validity_days": 14,
        "reminder_interval_days": payload.reminder_days or preset["reminder_interval_days"],
        "inactivity_trigger_days": payload.reminder_days or preset["reminder_interval_days"],
        "avg_bill_value_inr": preset["avg_bill_value_inr"],
        "monthly_message_cap": payload.monthly_message_cap,
        "cashier_pin_hash": hash_pin(payload.cashier_pin),
        "is_demo_mode": payload.is_demo_mode,
        "is_active": True,
        "owner_user_id": owner_user_id,
    }
    resp = sb.table("stores").insert(row).execute()
    created = resp.data[0]
    return AdminStoreSummary(
        id=created["id"],
        slug=created["slug"],
        name=created["name"],
        business_type=created["business_type"],
        city=created.get("city"),
        is_active=created["is_active"],
        is_demo_mode=created["is_demo_mode"],
        monthly_message_cap=created["monthly_message_cap"],
        customer_count=0,
        messages_this_month=0,
        created_at=created["created_at"],
    )


@router.patch("/stores/{store_id}", response_model=AdminStoreSummary)
def admin_update_store(
    store_id: str,
    payload: AdminUpdateStoreRequest,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> AdminStoreSummary:
    """Instant Active/Paused kill-switch, Demo/Live toggle, or monthly cap update."""
    sb = get_supabase_client()
    data = payload.model_dump(exclude_unset=True)
    if "reminder_days" in data:
        days = data.pop("reminder_days")
        data["reminder_interval_days"] = days
        data["inactivity_trigger_days"] = days
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields provided.")

    resp = sb.table("stores").update(data).eq("id", store_id).execute()
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    s = resp.data[0]
    return AdminStoreSummary(
        id=s["id"],
        slug=s["slug"],
        name=s["name"],
        business_type=s["business_type"],
        city=s.get("city"),
        is_active=s["is_active"],
        is_demo_mode=s["is_demo_mode"],
        monthly_message_cap=s["monthly_message_cap"],
        created_at=s["created_at"],
    )
