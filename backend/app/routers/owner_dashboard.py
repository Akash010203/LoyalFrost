import asyncio
import csv
import io
import os
import secrets
import tempfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, Literal, Optional
from urllib.parse import quote
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.demo_state import DEMO_CUSTOMERS, DEMO_STAFF, is_placeholder_supabase
from app.core.security import create_demo_owner_token, get_owner_store, hash_pin
from app.core.supabase_client import get_supabase_client
from app.schemas.coupon import (
    CashierInviteResponse,
    CashierPinUpdateRequest,
    CashierStaffCreateRequest,
    CashierStaffResponse,
    CashierStaffUpdateRequest,
)
from app.schemas.customer import CustomerCRMItem, CustomerListResponse
from app.schemas.store import (
    AutomationRulesUpdate,
    DiscountSimulationRequest,
    StoreSettingsResponse,
    StoreSettingsUpdate,
)
from app.services.ai_campaign_service import (
    enhance_owner_message,
    generate_comfortable_birthday_hook,
    generate_personalized_checkin_hook,
)
from app.services.coupon_service import generate_coupon_code
from app.services.cloudinary_media import cloudinary_configured, upload_campaign_image as upload_to_cloudinary
from app.services.discount_engine import SimulationStats, simulate_rolls
from app.services.master_templates import render_master_template
from app.services.phone_utils import mask_phone, normalize_indian_phone
from app.services.retention_scheduler import roll_auto_retention_discount

router = APIRouter(tags=["Owner Dashboard"])
IST = ZoneInfo("Asia/Kolkata")
MEDIA_DIR = Path(tempfile.gettempdir()) / "loyalfrost_media"
ALLOWED_IMAGE_EXTS = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}


class OwnerDemoAuthRequest(BaseModel):
    pin: str = Field(pattern=r"^\d{4}$")


@router.post("/demo-auth")
def owner_demo_pin_auth(payload: OwnerDemoAuthRequest) -> Dict[str, Any]:
    """
    4-digit Demo Owner PIN login (PIN: 1234) used while Clerk API keys are not yet configured.
    Automatically disabled once Clerk JWKS / Secret Key are configured in production.
    """
    settings = get_settings()
    if settings.effective_clerk_jwks_url and settings.clerk_secret_key:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Clerk authentication is active. Please sign in via Clerk.",
        )
    if payload.pin != "1234":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect demo owner PIN. Demo 4-digit PIN is 1234.",
        )
    token = create_demo_owner_token("brewhouse-cafe")
    return {
        "access_token": token,
        "token_type": "bearer",
        "store_name": "Brewhouse Artisan Cafe (Demo)",
        "demo_pin": "1234",
    }


def _serialize_store_settings(store: Dict[str, Any]) -> StoreSettingsResponse:
    slots = store.get("custom_reward_slots")
    if not isinstance(slots, list):
        slots = []
    return StoreSettingsResponse(
        id=store["id"],
        slug=store["slug"],
        name=store["name"],
        business_type=store["business_type"],
        custom_business_type=store.get("custom_business_type"),
        logo_url=store.get("logo_url"),
        brand_color=store.get("brand_color") or "#0B63F6",
        city=store.get("city"),
        address=store.get("address"),
        lat=store.get("lat"),
        lng=store.get("lng"),
        google_review_url=store.get("google_review_url"),
        offer_headline=store["offer_headline"],
        offer_subtext=store["offer_subtext"],
        min_discount=int(store["min_discount"]),
        max_discount=int(store["max_discount"]),
        safe_cap=int(store["safe_cap"]),
        safe_weight=float(store["safe_weight"]),
        better_luck_weight=float(store["better_luck_weight"]) if store.get("better_luck_weight") is not None else 0.60,
        discount_mode=store.get("discount_mode") or "weighted_default",
        custom_reward_slots=slots,
        daily_jackpot_limit=int(store.get("daily_jackpot_limit") or 1),
        coupon_expiry_minutes=int(store.get("coupon_expiry_minutes") or 10),
        coupon_validity_days=int(store["coupon_validity_days"]),
        reminder_interval_days=int(store["reminder_interval_days"]),
        birthday_advance_days=int(store["birthday_advance_days"]),
        avg_bill_value_inr=int(store["avg_bill_value_inr"]),
        monthly_message_cap=int(store["monthly_message_cap"]),
        owner_email=store.get("owner_email"),
        owner_phone_e164=store.get("owner_phone_e164"),
        clerk_user_id=store.get("clerk_user_id"),
        unique_qr_token=store.get("unique_qr_token"),
        whatsapp_sender_phone=store.get("whatsapp_sender_phone"),
        whatsapp_phone_id=store.get("whatsapp_phone_id"),
        whatsapp_phone_number_id=store.get("whatsapp_phone_number_id") or store.get("whatsapp_phone_id"),
        whatsapp_waba_id=store.get("whatsapp_waba_id"),
        has_whatsapp_token=bool(store.get("whatsapp_access_token")),
        capture_mode=store.get("capture_mode") or "qr_scan",
        gift_reward_mode=store.get("gift_reward_mode") or "weighted_custom",
        next_visit_reward_percent=int(store.get("next_visit_reward_percent") or 8),
        is_trial_demo=bool(store.get("is_trial_demo", False)),
        trial_expires_at=store.get("trial_expires_at"),
        is_demo_mode=bool(store.get("is_demo_mode", True)),
        is_active=bool(store.get("is_active", True)),
        auto_retention_enabled=bool(store.get("auto_retention_enabled", True)),
        auto_birthday_enabled=bool(store.get("auto_birthday_enabled", True)),
        auto_inactivity_enabled=bool(store.get("auto_inactivity_enabled", True)),
        auto_expiry_nudge_enabled=bool(store.get("auto_expiry_nudge_enabled", True)),
        auto_include_discount=bool(store.get("auto_include_discount", True)),
        auto_link_custom_odds=bool(store.get("auto_link_custom_odds", True)),
        auto_birthday_image_url=store.get("auto_birthday_image_url"),
        auto_reminder_image_url=store.get("auto_reminder_image_url"),
        inactivity_trigger_days=int(store.get("inactivity_trigger_days") or store.get("reminder_interval_days") or 30),
        max_auto_messages_per_month=int(store.get("max_auto_messages_per_month", 1)),
        min_days_between_any_promo=int(store.get("min_days_between_any_promo", 14)),
        quiet_hours_start=int(store.get("quiet_hours_start", 21)),
        quiet_hours_end=int(store.get("quiet_hours_end", 9)),
        ai_brand_voice=store.get("ai_brand_voice") or "warm, friendly, concise, local Indian hospitality",
        subscription_end_date=str(store["subscription_end_date"])[:10] if store.get("subscription_end_date") else None,
        created_at=store.get("created_at"),
    )


@router.get("/overview")
@router.get("/analytics")
def get_dashboard_analytics(store: Dict[str, Any] = Depends(get_owner_store)) -> Dict[str, Any]:
    """KPIs, repeat revenue INR, Meta spend vs cap, upcoming 7d birthdays, 30d capture series, Safe vs Jackpot split."""
    if is_placeholder_supabase():
        now_utc = datetime.now(timezone.utc)
        demo_custs = [c for c in DEMO_CUSTOMERS if c["store_id"] == store["id"]]
        return {
            "store": _serialize_store_settings(store).model_dump(),
            "kpis": {
                "total_customers": len(demo_custs),
                "opted_in_customers": len(demo_custs),
                "repeat_customers": sum(1 for c in demo_custs if int(c.get("visit_count") or 1) >= 2),
                "coupons_issued": 5,
                "coupons_redeemed": 3,
                "redemption_rate_pct": 60.0,
                "repeat_revenue_inr": 1850.0,
                "monthly_messages_sent": 4,
                "monthly_message_cap": int(store.get("monthly_message_cap", 1000)),
                "meta_spend_inr": 0.0,
            },
            "discount_distribution": {
                "safe_count": 4,
                "jackpot_count": 1,
                "safe_pct": 95.0,
                "jackpot_pct": 5.0,
            },
            "upcoming_birthdays": [
                {
                    "id": c["id"],
                    "name": c["name"],
                    "masked_phone": mask_phone(c["phone"]),
                    "birth_month": c.get("birth_month"),
                    "birth_day": c.get("birth_day"),
                }
                for c in demo_custs[:5]
                if c.get("birth_month") and c.get("birth_day")
            ],
            "capture_series_30d": [
                {"date": (now_utc - timedelta(days=i)).strftime("%Y-%m-%d"), "captures": 1 if i in (0, 2, 10) else 0}
                for i in range(29, -1, -1)
            ],
        }

    sb = get_supabase_client()
    store_id = store["id"]
    now_utc = datetime.now(timezone.utc)
    now_ist = datetime.now(IST)
    month_start = now_utc.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()
    thirty_days_ago = (now_utc - timedelta(days=30)).isoformat()

    customers = (
        sb.table("customers")
        .select("id, name, phone, birth_month, birth_day, visit_count, opted_in, created_at")
        .eq("store_id", store_id)
        .execute()
    ).data or []

    coupons = (
        sb.table("coupons")
        .select("id, is_redeemed, is_jackpot, discount_percent, bill_amount_inr, reward_type, created_at")
        .eq("store_id", store_id)
        .execute()
    ).data or []

    logs_month = (
        sb.table("message_logs")
        .select("id, status, estimated_cost_inr")
        .eq("store_id", store_id)
        .gte("sent_at", month_start)
        .execute()
    ).data or []

    total_customers = len(customers)
    opted_in_customers = sum(1 for c in customers if c.get("opted_in", True))
    repeat_customers = sum(1 for c in customers if int(c.get("visit_count") or 1) >= 2)

    total_coupons = len(coupons)
    redeemed_coupons = [c for c in coupons if c.get("is_redeemed")]
    redemption_rate = round((len(redeemed_coupons) / total_coupons) * 100, 1) if total_coupons else 0.0

    avg_bill = float(store.get("avg_bill_value_inr", 500))
    repeat_revenue_inr = sum(
        float(c["bill_amount_inr"]) if c.get("bill_amount_inr") is not None else avg_bill
        for c in redeemed_coupons
    )

    pct_coupons = [c for c in coupons if c.get("reward_type", "percent_discount") == "percent_discount"]
    jackpot_count = sum(1 for c in pct_coupons if c.get("is_jackpot"))
    safe_count = len(pct_coupons) - jackpot_count

    meta_spend_inr = round(sum(float(l.get("estimated_cost_inr") or 0) for l in logs_month), 2)
    monthly_sent = sum(1 for l in logs_month if l.get("status") != "failed")

    next_7_pairs = {(now_ist + timedelta(days=d)).month: set() for d in range(8)}
    for d in range(8):
        dt = now_ist + timedelta(days=d)
        next_7_pairs[dt.month].add(dt.day)

    upcoming_birthdays = [
        {
            "id": c["id"],
            "name": c["name"],
            "masked_phone": mask_phone(c["phone"]),
            "birth_month": c["birth_month"],
            "birth_day": c["birth_day"],
        }
        for c in customers
        if c.get("birth_month") in next_7_pairs and c.get("birth_day") in next_7_pairs[c["birth_month"]]
    ][:12]

    daily_counts: Dict[str, int] = defaultdict(int)
    for c in customers:
        if c.get("created_at", "") >= thirty_days_ago:
            day_key = c["created_at"][:10]
            daily_counts[day_key] += 1
    capture_series = [
        {
            "date": (now_utc - timedelta(days=i)).strftime("%Y-%m-%d"),
            "captures": daily_counts.get((now_utc - timedelta(days=i)).strftime("%Y-%m-%d"), 0),
        }
        for i in range(29, -1, -1)
    ]

    return {
        "store": _serialize_store_settings(store).model_dump(),
        "kpis": {
            "total_customers": total_customers,
            "opted_in_customers": opted_in_customers,
            "repeat_customers": repeat_customers,
            "coupons_issued": total_coupons,
            "coupons_redeemed": len(redeemed_coupons),
            "redemption_rate_pct": redemption_rate,
            "repeat_revenue_inr": round(repeat_revenue_inr, 2),
            "monthly_messages_sent": monthly_sent,
            "monthly_message_cap": int(store.get("monthly_message_cap", 500)),
            "meta_spend_inr": meta_spend_inr,
        },
        "discount_distribution": {
            "safe_count": safe_count,
            "jackpot_count": jackpot_count,
            "safe_pct": round((safe_count / len(pct_coupons)) * 100, 1) if pct_coupons else 95.0,
            "jackpot_pct": round((jackpot_count / len(pct_coupons)) * 100, 1) if pct_coupons else 5.0,
        },
        "upcoming_birthdays": upcoming_birthdays,
        "capture_series_30d": capture_series,
    }


@router.get("/settings", response_model=StoreSettingsResponse)
def get_store_settings(store: Dict[str, Any] = Depends(get_owner_store)) -> StoreSettingsResponse:
    return _serialize_store_settings(store)


@router.patch("/settings", response_model=StoreSettingsResponse)
def update_store_settings(
    payload: StoreSettingsUpdate,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> StoreSettingsResponse:
    data = payload.model_dump(exclude_unset=True)
    if "cashier_pin" in data:
        pin = data.pop("cashier_pin")
        if pin:
            data["cashier_pin_hash"] = hash_pin(pin)
    if "whatsapp_phone_number_id" in data:
        data["whatsapp_phone_id"] = data["whatsapp_phone_number_id"]
    elif "whatsapp_phone_id" in data:
        data["whatsapp_phone_number_id"] = data["whatsapp_phone_id"]
    if "reminder_interval_days" in data and data["reminder_interval_days"] is not None:
        data["inactivity_trigger_days"] = data["reminder_interval_days"]
    if not data:
        return _serialize_store_settings(store)
    if is_placeholder_supabase():
        store.update(data)
        return _serialize_store_settings(store)

    sb = get_supabase_client()
    resp = sb.table("stores").update(data).eq("id", store["id"]).execute()
    return _serialize_store_settings(resp.data[0])


@router.patch("/automation-rules", response_model=StoreSettingsResponse)
def update_automation_rules(
    payload: AutomationRulesUpdate,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> StoreSettingsResponse:
    """Update Smart Automatic AI Retention cadence, monthly cap, custom odds link, and attached images."""
    data = payload.model_dump(exclude_unset=True)
    if "inactivity_trigger_days" in data and data["inactivity_trigger_days"] is not None:
        data["reminder_interval_days"] = data["inactivity_trigger_days"]
    if not data:
        return _serialize_store_settings(store)
    if is_placeholder_supabase():
        store.update(data)
        return _serialize_store_settings(store)

    sb = get_supabase_client()
    resp = sb.table("stores").update(data).eq("id", store["id"]).execute()
    return _serialize_store_settings(resp.data[0])


@router.post("/simulate-discount", response_model=SimulationStats)
def simulate_discount(
    payload: DiscountSimulationRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> SimulationStats:
    slots = (
        [s.model_dump() for s in payload.custom_reward_slots]
        if payload.custom_reward_slots is not None
        else store.get("custom_reward_slots")
    )
    return simulate_rolls(
        trials=payload.trials,
        min_discount=payload.min_discount,
        max_discount=payload.max_discount,
        safe_cap=payload.safe_cap,
        safe_weight=payload.safe_weight,
        discount_mode=payload.discount_mode,
        custom_reward_slots=slots,
        visit_count=payload.visit_count,
        daily_jackpot_limit=payload.daily_jackpot_limit,
        gift_reward_mode=store.get("gift_reward_mode") or "weighted_custom",
        better_luck_weight=payload.better_luck_weight,
    )


@router.get("/customers", response_model=CustomerListResponse)
def list_customers(
    search: Optional[str] = Query(default=None),
    segment: Literal["all", "birthdays", "inactive", "vip"] = Query(default="all"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    store: Dict[str, Any] = Depends(get_owner_store),
) -> CustomerListResponse:
    if is_placeholder_supabase():
        items = [
            CustomerCRMItem(
                id=c["id"],
                name=c["name"],
                phone=c["phone"],
                masked_phone=mask_phone(c["phone"]),
                birth_month=c.get("birth_month"),
                birth_day=c.get("birth_day"),
                visit_count=int(c.get("visit_count") or 1),
                last_visit_at=c["last_visit_at"],
                last_promo_sent_at=c.get("last_promo_sent_at"),
                opted_in=bool(c.get("opted_in", True)),
                created_at=c["created_at"],
            )
            for c in [c for c in DEMO_CUSTOMERS if c["store_id"] == store["id"]]
        ]
        return CustomerListResponse(items=items, total=len(items), page=page, page_size=page_size)

    sb = get_supabase_client()
    q = sb.table("customers").select("*", count="exact").eq("store_id", store["id"])

    if segment == "birthdays":
        q = q.eq("birth_month", datetime.now(IST).month)
    elif segment == "inactive":
        days = int(store.get("inactivity_trigger_days") or 30)
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        q = q.lte("last_visit_at", cutoff)
    elif segment == "vip":
        q = q.gte("visit_count", 3)

    if search and search.strip():
        term = search.strip()
        q = q.or_(f"name.ilike.%{term}%,phone.ilike.%{term}%")

    start = (page - 1) * page_size
    end = start + page_size - 1
    resp = q.order("last_visit_at", desc=True).range(start, end).execute()

    items = [
        CustomerCRMItem(
            id=c["id"],
            name=c["name"],
            phone=c["phone"],
            masked_phone=mask_phone(c["phone"]),
            birth_month=c.get("birth_month"),
            birth_day=c.get("birth_day"),
            visit_count=int(c.get("visit_count") or 1),
            last_visit_at=c["last_visit_at"],
            last_promo_sent_at=c.get("last_promo_sent_at"),
            opted_in=bool(c.get("opted_in", True)),
            created_at=c["created_at"],
        )
        for c in (resp.data or [])
    ]
    return CustomerListResponse(
        items=items,
        total=int(resp.count or len(items)),
        page=page,
        page_size=page_size,
    )


@router.get("/customers/export")
def export_customers_csv(store: Dict[str, Any] = Depends(get_owner_store)) -> StreamingResponse:
    """Stream downloadable UTF-8 CSV of all customers for this store."""
    sb = get_supabase_client()
    rows = (
        sb.table("customers")
        .select("name, phone, birth_month, birth_day, visit_count, last_visit_at, opted_in, created_at")
        .eq("store_id", store["id"])
        .order("created_at", desc=True)
        .execute()
    ).data or []

    def generate():
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            ["Name", "Phone", "Birth Month", "Birth Day", "Visits", "Last Visit", "Opted In", "Joined At"]
        )
        yield buf.getvalue()
        buf.seek(0)
        buf.truncate(0)

        for r in rows:
            writer.writerow(
                [
                    r.get("name", ""),
                    r.get("phone", ""),
                    r.get("birth_month") or "",
                    r.get("birth_day") or "",
                    r.get("visit_count", 1),
                    r.get("last_visit_at", ""),
                    "Yes" if r.get("opted_in", True) else "No",
                    r.get("created_at", ""),
                ]
            )
            yield buf.getvalue()
            buf.seek(0)
            buf.truncate(0)

    filename = f"{store['slug']}-customers.csv"
    return StreamingResponse(
        generate(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/customers/export.xlsx")
def export_customers_excel(store: Dict[str, Any] = Depends(get_owner_store)):
    """Download customer visits, loyalty tier & opt-in status as a formatted Excel (.xlsx) sheet."""
    if is_placeholder_supabase():
        rows = [c for c in DEMO_CUSTOMERS if c["store_id"] == store["id"]]
    else:
        sb = get_supabase_client()
        rows = (
            sb.table("customers")
            .select("name, phone, birth_month, birth_day, visit_count, last_visit_at, opted_in, created_at")
            .eq("store_id", store["id"])
            .order("visit_count", desc=True)
            .execute()
            .data
            or []
        )

    wb = Workbook()
    ws = wb.active
    ws.title = "Customer Visits"
    ws.append(
        ["Customer Name", "WhatsApp Number", "Total Visits", "Loyalty Tier", "Birthday", "WhatsApp Opt-In", "Last Visit"]
    )

    for r in rows:
        visits = int(r.get("visit_count") or 1)
        tier = "VIP Jackpot Boost (3+)" if visits >= 3 else ("Repeat Guest (6-10%)" if visits == 2 else "First Visit")
        bday = f"{r.get('birth_day')}/{r.get('birth_month')}" if r.get("birth_day") and r.get("birth_month") else "-"
        ws.append(
            [
                r.get("name", ""),
                r.get("phone", ""),
                visits,
                tier,
                bday,
                "Yes" if r.get("opted_in", True) else "No",
                str(r.get("last_visit_at") or ""),
            ]
        )

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    filename = f"{store['slug']}-customer-visits.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/logs")
def list_message_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
    store: Dict[str, Any] = Depends(get_owner_store),
) -> Dict[str, Any]:
    sb = get_supabase_client()
    start = (page - 1) * page_size
    end = start + page_size - 1
    resp = (
        sb.table("message_logs")
        .select("*, customers(name, phone)", count="exact")
        .eq("store_id", store["id"])
        .order("sent_at", desc=True)
        .range(start, end)
        .execute()
    )
    items = []
    for row in resp.data or []:
        cust = row.get("customers") or {}
        items.append(
            {
                "id": row["id"],
                "customer_name": cust.get("name", "Customer"),
                "masked_phone": mask_phone(cust.get("phone", "")),
                "template_name": row["template_name"],
                "message_category": row["message_category"],
                "trigger_type": row["trigger_type"],
                "rendered_preview": row["rendered_preview"],
                "status": row["status"],
                "estimated_cost_inr": float(row.get("estimated_cost_inr") or 0),
                "error_message": row.get("error_message"),
                "sent_at": row["sent_at"],
            }
        )
    return {
        "items": items,
        "total": int(resp.count or len(items)),
        "page": page,
        "page_size": page_size,
    }


@router.put("/cashier-pin")
def update_cashier_pin(
    payload: CashierPinUpdateRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> Dict[str, Any]:
    """Allow store owner to rotate the 4-6 digit Cashier Counter PIN (bcrypt hashed)."""
    if is_placeholder_supabase():
        return {"success": True, "message": "Cashier PIN updated in local preview mode."}
    sb = get_supabase_client()
    sb.table("stores").update({"cashier_pin_hash": hash_pin(payload.new_pin)}).eq(
        "id", store["id"]
    ).execute()
    return {"success": True, "message": "Cashier PIN updated successfully."}


@router.get("/cashiers", response_model=list[CashierStaffResponse])
def list_authorized_cashiers(
    store: Dict[str, Any] = Depends(get_owner_store),
):
    if is_placeholder_supabase():
        return DEMO_STAFF
    sb = get_supabase_client()
    resp = (
        sb.table("store_cashiers")
        .select("*")
        .eq("store_id", store["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return resp.data or []


@router.post("/cashiers", response_model=CashierStaffResponse, status_code=201)
def add_authorized_cashier(
    payload: CashierStaffCreateRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
):
    phone_e164 = normalize_indian_phone(payload.phone)
    if is_placeholder_supabase():
        clean_email = payload.email.strip().lower() if payload.email else None
        row = {
            "id": f"demo-staff-{secrets.token_hex(4)}",
            "store_id": store["id"],
            "name": payload.name.strip(),
            "phone_e164": phone_e164,
            "email": clean_email,
            "role": payload.role.strip() or "Cashier",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        DEMO_STAFF.insert(0, row)
        return row
    sb = get_supabase_client()
    clean_email = payload.email.strip().lower() if payload.email else None
    resp = (
        sb.table("store_cashiers")
        .upsert(
            {
                "store_id": store["id"],
                "name": payload.name.strip(),
                "phone_e164": phone_e164,
                "email": clean_email,
                "role": payload.role.strip() or "Cashier",
                "is_active": True,
            },
            on_conflict="store_id,phone_e164",
        )
        .execute()
    )
    return resp.data[0]


@router.patch("/cashiers/{staff_id}", response_model=CashierStaffResponse)
def update_authorized_cashier(
    staff_id: str,
    payload: CashierStaffUpdateRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
):
    data = payload.model_dump(exclude_unset=True)
    if not data:
        raise HTTPException(status_code=400, detail="No fields provided.")
    if is_placeholder_supabase():
        for s in DEMO_STAFF:
            if s["id"] == staff_id:
                s.update(data)
                return s
        raise HTTPException(status_code=404, detail="Cashier staff member not found.")
    sb = get_supabase_client()
    resp = (
        sb.table("store_cashiers")
        .update(data)
        .eq("id", staff_id)
        .eq("store_id", store["id"])
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=404, detail="Cashier staff member not found.")
    return resp.data[0]


@router.delete("/cashiers/{staff_id}")
def delete_authorized_cashier(
    staff_id: str,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> Dict[str, Any]:
    if is_placeholder_supabase():
        DEMO_STAFF[:] = [s for s in DEMO_STAFF if s["id"] != staff_id]
        return {"success": True}
    sb = get_supabase_client()
    sb.table("store_cashiers").delete().eq("id", staff_id).eq("store_id", store["id"]).execute()
    return {"success": True}


@router.get("/cashiers/{staff_id}/invite", response_model=CashierInviteResponse)
def get_cashier_invite(
    staff_id: str,
    frontend_url: str = Query(default="https://app.loyalfrost.in"),
    store: Dict[str, Any] = Depends(get_owner_store),
):
    if is_placeholder_supabase():
        staff = next((s for s in DEMO_STAFF if s["id"] == staff_id), None)
        if not staff:
            raise HTTPException(status_code=404, detail="Cashier staff member not found.")
    else:
        sb = get_supabase_client()
        resp = (
            sb.table("store_cashiers")
            .select("*")
            .eq("id", staff_id)
            .eq("store_id", store["id"])
            .limit(1)
            .execute()
        )
        if not resp.data:
            raise HTTPException(status_code=404, detail="Cashier staff member not found.")
        staff = resp.data[0]
    if not staff.get("is_active", True):
        raise HTTPException(status_code=403, detail="Cashier staff member is currently paused.")
    cashier_url = f"{frontend_url.rstrip('/')}/redeem"
    owner_hint = f"Owner Email: {store['owner_email']}\n" if store.get("owner_email") else ""
    message_text = (
        f"Hi {staff['name']}, you are authorized as {staff['role']} for {store['name']} on LoyalFrost.\n"
        f"Cashier Login: {cashier_url}\n"
        f"{owner_hint}"
        f"Type the Owner Email above and enter the store's active Cashier PIN (shared by the owner) to verify vouchers and calculate bills."
    )
    digits = staff["phone_e164"].replace("+", "")
    return CashierInviteResponse(
        staff_name=staff["name"],
        phone_e164=staff["phone_e164"],
        cashier_url=cashier_url,
        message_text=message_text,
        whatsapp_url=f"https://wa.me/{digits}?text={quote(message_text)}",
    )


@router.get("/subscription-alert")
def check_subscription_renewal_popup(store: Dict[str, Any] = Depends(get_owner_store)) -> Dict[str, Any]:
    """
    Returns show_popup=True ONLY ONCE per calendar day (IST) when subscription ends within 2 days.
    Opening the dashboard a second time the same day returns show_popup=False.
    """
    sub_end_raw = store.get("subscription_end_date")
    if not sub_end_raw:
        return {"show_popup": False, "days_remaining": None, "subscription_end_date": None, "message": None}

    today = datetime.now(IST).date()
    sub_end = date.fromisoformat(str(sub_end_raw)[:10])
    days_left = (sub_end - today).days
    last_shown = str(store.get("last_renewal_popup_date") or "")[:10]

    should_show = (days_left <= 2) and (last_shown != today.isoformat())
    if should_show:
        sb = get_supabase_client()
        sb.table("stores").update({"last_renewal_popup_date": today.isoformat()}).eq("id", store["id"]).execute()

    return {
        "show_popup": should_show,
        "days_remaining": days_left,
        "subscription_end_date": sub_end.isoformat(),
        "message": (
            f"Your LoyalFrost subscription ends on {sub_end.isoformat()} ({max(0, days_left)} day(s) left). Renew now to keep WhatsApp rewards running."
            if days_left <= 2
            else None
        ),
    }


class EnhanceMessageRequest(BaseModel):
    raw_message: str = Field(min_length=2, max_length=500)
    offer_highlight: Optional[str] = None
    image_url: Optional[str] = None


@router.post("/ai/enhance-message")
async def ai_enhance_manual_message(
    payload: EnhanceMessageRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> Dict[str, Any]:
    """Enhance a manual owner message into rich, engaging WhatsApp copy with optional image."""
    return await enhance_owner_message(
        store_name=store["name"],
        raw_message=payload.raw_message,
        offer_highlight=payload.offer_highlight,
        image_url=payload.image_url,
        business_type=store.get("custom_business_type") or store.get("business_type") or "local shop",
        brand_voice=store.get("ai_brand_voice") or "warm, friendly, concise, local Indian hospitality",
    )


class AutoRetentionPreviewRequest(BaseModel):
    auto_include_discount: Optional[bool] = None
    auto_link_custom_odds: Optional[bool] = None
    auto_birthday_image_url: Optional[str] = None
    auto_reminder_image_url: Optional[str] = None
    inactivity_trigger_days: Optional[int] = Field(default=None, ge=1, le=365)
    min_discount: Optional[int] = Field(default=None, ge=1, le=95)
    max_discount: Optional[int] = Field(default=None, ge=1, le=95)
    ai_brand_voice: Optional[str] = None


@router.post("/auto-retention/preview")
async def preview_auto_retention_messages(
    payload: AutoRetentionPreviewRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> Dict[str, Any]:
    """Generate live comfortable AI previews for autonomous Birthday & Normal Reminder messages."""
    merged = {**store}
    for k, v in payload.model_dump(exclude_unset=True).items():
        if v is not None:
            merged[k] = v

    sample_cust = {"name": "Aarav", "visit_count": 2, "last_auto_template_variant": 0}
    days_absent = int(merged.get("inactivity_trigger_days") or 30)
    include_disc = bool(merged.get("auto_include_discount", True))

    bday_hook = await generate_comfortable_birthday_hook(merged, sample_cust)
    rem_hook, _ = await generate_personalized_checkin_hook(merged, sample_cust, days_absent)

    if include_disc:
        bday_roll = roll_auto_retention_discount(merged, sample_cust, jackpots_today=0)
        rem_roll = roll_auto_retention_discount(merged, sample_cust, jackpots_today=0)
        bday_code = generate_coupon_code("birthday", discount_pct=bday_roll.discount_percent)
        rem_code = generate_coupon_code("inactive_reminder", discount_pct=rem_roll.discount_percent)
        valid_str = (datetime.now(IST) + timedelta(days=int(merged.get("coupon_validity_days", 14)))).strftime("%d %b %Y")
        bday_text = f"{bday_hook}\n\n" + render_master_template(
            "birthday_treat",
            [sample_cust["name"], merged["name"], f"{bday_roll.discount_percent}% OFF", bday_code, valid_str],
        )
        rem_text = render_master_template(
            "auto_monthly_ai_checkin",
            [sample_cust["name"], f"{rem_hook} (Enjoy {rem_roll.discount_percent}% OFF)", rem_code, merged["name"], valid_str],
        )
    else:
        bday_roll = None
        rem_roll = None
        bday_code = None
        rem_code = None
        bday_text = render_master_template(
            "owner_new_arrival_update",
            [sample_cust["name"], merged["name"], "🎂 Happy Birthday!", bday_hook],
        )
        rem_text = render_master_template(
            "owner_new_arrival_update",
            [sample_cust["name"], merged["name"], f"Hello from {merged['name']}", rem_hook],
        )

    return {
        "linked_discount_mode": merged.get("discount_mode") if merged.get("auto_link_custom_odds", True) else "weighted_default",
        "auto_link_custom_odds": bool(merged.get("auto_link_custom_odds", True)),
        "discount_range": f"{int(merged.get('min_discount') or 1)}%–{int(merged.get('max_discount') or 20)}% OFF",
        "birthday_preview": {
            "text": bday_text,
            "image_url": merged.get("auto_birthday_image_url") or None,
            "discount_percent": bday_roll.discount_percent if bday_roll else None,
            "is_jackpot": bday_roll.is_jackpot if bday_roll else False,
            "coupon_code": bday_code,
        },
        "reminder_preview": {
            "text": rem_text,
            "image_url": merged.get("auto_reminder_image_url") or None,
            "discount_percent": rem_roll.discount_percent if rem_roll else None,
            "is_jackpot": rem_roll.is_jackpot if rem_roll else False,
            "coupon_code": rem_code,
        },
    }


@router.post("/media/upload")
async def upload_campaign_image(
    request: Request,
    file: UploadFile = File(...),
    store: Dict[str, Any] = Depends(get_owner_store),
) -> Dict[str, Any]:
    """Upload a promo image (PNG/JPEG/WEBP, max 4 MB) for Meta WhatsApp media header dispatch."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Only PNG, JPG, JPEG, or WEBP promo images are supported.",
        )
    content = await file.read()
    if len(content) > 4 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image must be under 4 MB for WhatsApp Cloud API delivery.",
        )
    safe_name = f"{store['slug']}-{secrets.token_hex(8)}{ext}"
    settings = get_settings()
    try:
        use_cloudinary = cloudinary_configured(settings)
    except ValueError:
        raise HTTPException(status_code=503, detail="Cloudinary configuration is incomplete.")
    if use_cloudinary:
        try:
            image_url = await asyncio.to_thread(upload_to_cloudinary, content, safe_name, settings)
        except Exception:
            raise HTTPException(status_code=502, detail="Cloudinary image upload failed.")
    else:
        MEDIA_DIR.mkdir(parents=True, exist_ok=True)
        (MEDIA_DIR / safe_name).write_bytes(content)
        image_url = str(request.url_for("get_uploaded_media", filename=safe_name))
    return {"image_url": image_url, "filename": safe_name, "content_type": ALLOWED_IMAGE_EXTS[ext]}
