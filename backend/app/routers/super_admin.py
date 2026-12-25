import secrets
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.config import get_settings
from app.core.demo_state import (
    DEMO_CUSTOMERS,
    DEMO_STORES,
    find_demo_store_by_id,
    is_placeholder_supabase,
)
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
from app.services.owner_invite_service import lookup_clerk_user_id_by_email, send_owner_onboarding_email
from app.services.phone_utils import normalize_indian_phone

router = APIRouter(prefix="/api/v1/admin", tags=["Agency Super-Admin"])

DEFAULT_AGENCY_RETAINER_INR = 2999


@router.post("/demo-auth")
def admin_demo_pin_auth() -> None:
    """Reject the former shared-PIN login; super-admin access requires an allowlisted Clerk account."""
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Super-admin access requires an allowlisted Clerk account.",
    )


def _serialize_admin_summary(
    s: Dict[str, Any],
    customer_count: int = 0,
    messages_this_month: int = 0,
    owner_invite_status: str = None,
    owner_invite_detail: str = None,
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
        clerk_user_id=s.get("clerk_user_id"),
        owner_phone_e164=s.get("owner_phone_e164"),
        unique_qr_token=s.get("unique_qr_token"),
        whatsapp_sender_phone=s.get("whatsapp_sender_phone"),
        whatsapp_phone_number_id=s.get("whatsapp_phone_number_id") or s.get("whatsapp_phone_id"),
        capture_mode=s.get("capture_mode") or "qr_scan",
        gift_reward_mode=s.get("gift_reward_mode") or "weighted_custom",
        next_visit_reward_percent=int(s.get("next_visit_reward_percent") or 8),
        subscription_end_date=str(s["subscription_end_date"])[:10] if s.get("subscription_end_date") else None,
        daily_jackpot_limit=int(s.get("daily_jackpot_limit") or 1),
        is_active=bool(s.get("is_active", True)),
        is_demo_mode=bool(s.get("is_demo_mode", True)),
        is_trial_demo=bool(s.get("is_trial_demo", False)),
        trial_expires_at=s.get("trial_expires_at"),
        monthly_message_cap=int(s.get("monthly_message_cap", 500)),
        customer_count=customer_count,
        messages_this_month=messages_this_month,
        owner_invite_status=owner_invite_status,
        owner_invite_detail=owner_invite_detail,
        created_at=s["created_at"],
    )


@router.get("/overview", response_model=AdminOverviewResponse)
def admin_overview(_: Dict[str, Any] = Depends(require_super_admin)) -> AdminOverviewResponse:
    if is_placeholder_supabase():
        active = sum(1 for s in DEMO_STORES if s.get("is_active"))
        demo = sum(1 for s in DEMO_STORES if s.get("is_demo_mode"))
        custs = len(DEMO_CUSTOMERS)
        msgs = sum(int(s.get("messages_this_month") or 0) for s in DEMO_STORES)
        return AdminOverviewResponse(
            total_stores=len(DEMO_STORES),
            active_stores=active,
            demo_stores=demo,
            total_customers=custs,
            monthly_messages_sent=msgs,
            estimated_agency_mrr_inr=active * DEFAULT_AGENCY_RETAINER_INR,
        )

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
    if is_placeholder_supabase():
        items = [
            _serialize_admin_summary(
                s,
                customer_count=sum(1 for c in DEMO_CUSTOMERS if c["store_id"] == s["id"]),
                messages_this_month=int(s.get("messages_this_month") or 0),
            )
            for s in DEMO_STORES
        ]
        return AdminStoreListResponse(items=items, total=len(items))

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
async def admin_create_store(
    payload: AdminCreateStoreRequest,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> AdminStoreSummary:
    """60-second new shop onboarding with unique QR, Clerk owner email binding, WA sender & capture mode."""
    preset = get_industry_preset(payload.business_type)
    owner_email_clean = payload.owner_email.strip().lower() if payload.owner_email else None
    owner_phone = normalize_indian_phone(payload.owner_phone_e164) if payload.owner_phone_e164 else None
    wa_sender = normalize_indian_phone(payload.whatsapp_sender_phone) if payload.whatsapp_sender_phone else None
    days = payload.reminder_days or preset["reminder_interval_days"]
    resolved_clerk_id = await lookup_clerk_user_id_by_email(owner_email_clean) if owner_email_clean else None

    if is_placeholder_supabase():
        if any(s["slug"] == payload.slug for s in DEMO_STORES):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Slug '{payload.slug}' is already taken.")
        if owner_email_clean and any((s.get("owner_email") or "").lower() == owner_email_clean for s in DEMO_STORES):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Owner email '{owner_email_clean}' is already bound.")
        new_store = {
            "id": f"demo-store-{secrets.token_hex(4)}",
            "slug": payload.slug,
            "name": payload.name.strip(),
            "business_type": payload.business_type,
            "custom_business_type": payload.custom_business_type,
            "logo_url": None,
            "brand_color": "#0B63F6",
            "city": payload.city,
            "address": payload.address,
            "lat": payload.lat,
            "lng": payload.lng,
            "google_review_url": payload.google_review_url,
            "offer_headline": preset["offer_headline"],
            "offer_subtext": preset["offer_subtext"],
            "min_discount": preset["min_discount"],
            "max_discount": preset["max_discount"],
            "safe_cap": preset["safe_cap"],
            "safe_weight": 0.95,
            "discount_mode": "weighted_default",
            "custom_reward_slots": [],
            "daily_jackpot_limit": payload.daily_jackpot_limit,
            "coupon_expiry_minutes": 10,
            "coupon_validity_days": 14,
            "reminder_interval_days": days,
            "inactivity_trigger_days": days,
            "birthday_advance_days": 2,
            "avg_bill_value_inr": preset["avg_bill_value_inr"],
            "monthly_message_cap": payload.monthly_message_cap,
            "owner_email": owner_email_clean,
            "clerk_user_id": resolved_clerk_id,
            "owner_phone_e164": owner_phone,
            "unique_qr_token": secrets.token_hex(12),
            "whatsapp_sender_phone": wa_sender,
            "whatsapp_phone_number_id": payload.whatsapp_phone_number_id,
            "capture_mode": payload.capture_mode,
            "gift_reward_mode": payload.gift_reward_mode,
            "next_visit_reward_percent": payload.next_visit_reward_percent,
            "subscription_end_date": payload.subscription_end_date,
            "cashier_pin_hash": hash_pin(payload.cashier_pin),
            "is_active": True,
            "is_demo_mode": payload.is_demo_mode,
            "is_trial_demo": False,
            "trial_expires_at": None,
            "messages_this_month": 0,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        DEMO_STORES.insert(0, new_store)
        invite_res = (
            await send_owner_onboarding_email(owner_email_clean, new_store["name"], payload.cashier_pin)
            if (owner_email_clean and payload.send_clerk_invite)
            else {}
        )
        return _serialize_admin_summary(
            new_store,
            owner_invite_status=invite_res.get("status"),
            owner_invite_detail=invite_res.get("detail"),
        )

    sb = get_supabase_client()
    existing = sb.table("stores").select("id").eq("slug", payload.slug).limit(1).execute()
    if existing.data:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Slug '{payload.slug}' is already taken.",
        )

    if owner_email_clean:
        dup_email = sb.table("stores").select("id").eq("owner_email", owner_email_clean).limit(1).execute()
        if dup_email.data:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Owner email '{owner_email_clean}' is already bound to another shop (1 email = 1 shop).",
            )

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
        "clerk_user_id": resolved_clerk_id,
        "owner_phone_e164": owner_phone,
        "unique_qr_token": secrets.token_hex(12),
        "whatsapp_sender_phone": wa_sender,
        "whatsapp_phone_number_id": payload.whatsapp_phone_number_id,
        "whatsapp_phone_id": payload.whatsapp_phone_number_id,
        "whatsapp_access_token": payload.whatsapp_access_token,
        "capture_mode": payload.capture_mode,
        "gift_reward_mode": payload.gift_reward_mode,
        "next_visit_reward_percent": payload.next_visit_reward_percent,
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
    invite_res = (
        await send_owner_onboarding_email(owner_email_clean, created["name"], payload.cashier_pin)
        if (owner_email_clean and payload.send_clerk_invite)
        else {}
    )
    return _serialize_admin_summary(
        created,
        owner_invite_status=invite_res.get("status"),
        owner_invite_detail=invite_res.get("detail"),
    )


@router.post("/stores/{store_id}/send-invite")
async def admin_send_owner_invite(
    store_id: str,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> Dict[str, str]:
    """Send or resend the Owner Portal + Cashier Email/PIN onboarding email to the store's owner_email."""
    if is_placeholder_supabase():
        s = find_demo_store_by_id(store_id)
    else:
        sb = get_supabase_client()
        resp = sb.table("stores").select("id, name, owner_email").eq("id", store_id).limit(1).execute()
        s = resp.data[0] if resp.data else None
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    owner_email = (s.get("owner_email") or "").strip().lower()
    if not owner_email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This store does not have an owner email configured.")
    return await send_owner_onboarding_email(owner_email, s["name"], "1234 (or your updated Cashier PIN)")


@router.patch("/stores/{store_id}", response_model=AdminStoreSummary)
def admin_update_store(
    store_id: str,
    payload: AdminUpdateStoreRequest,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> AdminStoreSummary:
    """Instant Active/Paused kill-switch, Demo/Live toggle, Capture Mode switch, or sub date update."""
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

    if is_placeholder_supabase():
        s = find_demo_store_by_id(store_id)
        if not s:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
        s.update(data)
        return _serialize_admin_summary(
            s,
            customer_count=sum(1 for c in DEMO_CUSTOMERS if c["store_id"] == s["id"]),
            messages_this_month=int(s.get("messages_this_month") or 0),
        )

    sb = get_supabase_client()
    resp = sb.table("stores").update(data).eq("id", store_id).execute()
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    return _serialize_admin_summary(resp.data[0])


@router.delete("/stores/{store_id}")
def admin_delete_store(
    store_id: str,
    _: Dict[str, Any] = Depends(require_super_admin),
) -> Dict[str, Any]:
    """Delete a client shop and its associated data from Super Admin."""
    if is_placeholder_supabase():
        s = find_demo_store_by_id(store_id)
        if not s:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
        DEMO_STORES[:] = [x for x in DEMO_STORES if x["id"] != store_id]
        return {"success": True, "deleted_store_id": store_id}

    sb = get_supabase_client()
    resp = sb.table("stores").delete().eq("id", store_id).execute()
    if not resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Store not found.")
    return {"success": True, "deleted_store_id": store_id}
