from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import get_owner_store
from app.core.supabase_client import get_supabase_client
from app.schemas.campaign import (
    CampaignBroadcastRequest,
    CampaignBroadcastResponse,
    CampaignGenerateRequest,
    CampaignItem,
)
from app.services.ai_campaign_service import generate_meta_safe_template
from app.services.antispam_guard import can_send_promo, get_store_monthly_send_count
from app.services.coupon_service import create_coupon_record, get_jackpots_awarded_today
from app.services.discount_engine import roll_weighted_discount
from app.services.whatsapp_client import send_whatsapp_template

router = APIRouter(prefix="/api/v1/campaigns", tags=["AI Campaigns"])


@router.get("", response_model=List[CampaignItem])
def list_campaigns(store: Dict[str, Any] = Depends(get_owner_store)) -> List[CampaignItem]:
    sb = get_supabase_client()
    resp = (
        sb.table("ai_campaigns")
        .select("*")
        .eq("store_id", store["id"])
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )
    return [CampaignItem(**row) for row in (resp.data or [])]


@router.post("/generate", response_model=CampaignItem)
async def generate_campaign(
    payload: CampaignGenerateRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> CampaignItem:
    record = await generate_meta_safe_template(
        store=store,
        occasion=payload.occasion,
        tone=payload.tone,
        include_discount=payload.include_discount,
        extra_notes=payload.extra_notes,
        image_url=payload.image_url,
    )
    return CampaignItem(**record)


@router.post("/{campaign_id}/broadcast", response_model=CampaignBroadcastResponse)
async def broadcast_campaign(
    campaign_id: str,
    payload: CampaignBroadcastRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> CampaignBroadcastResponse:
    sb = get_supabase_client()
    camp_resp = (
        sb.table("ai_campaigns")
        .select("*")
        .eq("id", campaign_id)
        .eq("store_id", store["id"])
        .limit(1)
        .execute()
    )
    if not camp_resp.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found.")
    campaign = camp_resp.data[0]

    q = sb.table("customers").select("*").eq("store_id", store["id"]).eq("opted_in", True)
    if payload.segment == "inactive_30d":
        cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
        q = q.lte("last_visit_at", cutoff)
    elif payload.segment == "vip_3plus_visits":
        q = q.gte("visit_count", 3)

    customers = q.execute().data or []
    store_used = get_store_monthly_send_count(store["id"])
    jackpots_today = get_jackpots_awarded_today(store["id"])
    daily_jp_limit = int(store.get("daily_jackpot_limit") or 1)

    sent_count = 0
    skipped_count = 0
    total_cost = 0.0

    for cust in customers:
        allowed, _ = can_send_promo(
            store, cust, "festival_campaign", store_monthly_used=store_used
        )
        if not allowed:
            skipped_count += 1
            continue

        coupon_id = None
        coupon_code = "VIP-FEST"
        offer_label = "Special VIP Treat"

        if campaign.get("discount_enabled", True):
            roll = roll_weighted_discount(
                min_discount=int(store["min_discount"]),
                max_discount=int(store["max_discount"]),
                safe_cap=int(store["safe_cap"]),
                safe_weight=float(store["safe_weight"]),
                discount_mode=store.get("discount_mode") or "weighted_default",
                custom_reward_slots=store.get("custom_reward_slots"),
                visit_count=max(2, int(cust.get("visit_count") or 1)),
                jackpots_awarded_today=jackpots_today,
                daily_jackpot_limit=daily_jp_limit,
            )
            if roll.is_jackpot:
                jackpots_today += 1
            pct = max(1, roll.discount_percent)
            coupon = create_coupon_record(
                store_id=store["id"],
                customer_id=cust["id"],
                trigger_type="festival_campaign",
                validity_days=int(store.get("coupon_validity_days", 14)),
                discount_percent=pct,
                is_jackpot=roll.is_jackpot,
                issued_by="owner_manual",
            )
            coupon_id = coupon["id"]
            coupon_code = coupon["code"]
            offer_label = f"{pct}% OFF"

        body = campaign["generated_body"]
        rendered = (
            body.replace("{{1}}", cust["name"])
            .replace("{{2}}", offer_label)
            .replace("{{3}}", coupon_code)
        )
        wa_res = await send_whatsapp_template(
            store=store,
            customer=cust,
            template_name=campaign["meta_template_name"],
            body_params=[cust["name"], offer_label, coupon_code],
            rendered_preview=rendered,
            trigger_type="festival_campaign",
            message_category="marketing",
            coupon_id=coupon_id,
            image_url=campaign.get("image_url"),
        )
        if wa_res["status"] in ("sent", "demo_simulated"):
            sent_count += 1
            store_used += 1
            total_cost += float(wa_res["estimated_cost_inr"])

    sb.table("ai_campaigns").update(
        {
            "status": "sent",
            "recipient_count": sent_count,
            "sent_at": datetime.now(timezone.utc).isoformat(),
        }
    ).eq("id", campaign_id).execute()

    return CampaignBroadcastResponse(
        campaign_id=campaign_id,
        status="sent",
        sent_count=sent_count,
        skipped_antispam_count=skipped_count,
        estimated_cost_inr=round(total_cost, 2),
    )
