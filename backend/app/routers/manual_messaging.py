from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status

from app.core.config import get_settings
from app.core.security import get_owner_store
from app.core.supabase_client import get_supabase_client
from app.schemas.messaging import (
    AiAssistOption,
    AiAssistRequest,
    AiAssistResponse,
    ManualDispatchPayload,
    ManualHistoryItem,
    ManualHistoryResponse,
    PreviewDispatchResponse,
    SendManualResponse,
)
from app.services.ai_campaign_service import generate_manual_copy_options
from app.services.antispam_guard import can_send_promo, get_store_monthly_send_count
from app.services.coupon_service import (
    create_coupon_record,
    generate_coupon_code,
    get_jackpots_awarded_today,
)
from app.services.discount_engine import roll_weighted_discount
from app.services.master_templates import (
    render_master_template,
    resolve_manual_master_template,
)
from app.services.whatsapp_client import send_whatsapp_template

router = APIRouter(prefix="/api/v1/messages", tags=["Manual Messaging & Gift Cards"])
IST = ZoneInfo("Asia/Kolkata")


def _fetch_target_customers(
    store_id: str,
    payload: ManualDispatchPayload,
) -> List[Dict[str, Any]]:
    sb = get_supabase_client()
    now_utc = datetime.now(timezone.utc)

    if payload.target_mode == "single_customer":
        if not payload.target_customer_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="target_customer_id is required for single_customer mode.",
            )
        resp = (
            sb.table("customers")
            .select("*")
            .eq("store_id", store_id)
            .eq("id", payload.target_customer_id)
            .limit(1)
            .execute()
        )
        return resp.data or []

    q = sb.table("customers").select("*").eq("store_id", store_id)
    if payload.target_mode == "segment" and payload.target_segment:
        seg = payload.target_segment
        if seg == "inactive_7d":
            q = q.lte("last_visit_at", (now_utc - timedelta(days=7)).isoformat())
        elif seg == "inactive_30d":
            q = q.lte("last_visit_at", (now_utc - timedelta(days=30)).isoformat())
        elif seg == "inactive_90d":
            q = q.lte("last_visit_at", (now_utc - timedelta(days=90)).isoformat())
        elif seg == "vip_3plus_visits":
            q = q.gte("visit_count", 3)
        elif seg == "new_1_visit":
            q = q.eq("visit_count", 1)
        elif seg == "birthdays_this_month":
            q = q.eq("birth_month", datetime.now(IST).month)

    return q.execute().data or []


def _build_template_params(
    store: Dict[str, Any],
    customer_name: str,
    payload: ManualDispatchPayload,
    coupon_code: Optional[str],
    reward_display: str,
    valid_till: str,
) -> Tuple[str, List[str], str]:
    template_name = resolve_manual_master_template(payload.message_type)
    rc = payload.reward_config

    if template_name == "owner_digital_gift_card":
        amt = str(rc.flat_amount_inr if rc and rc.flat_amount_inr else 250)
        min_bill_note = (
            f"Valid on min. bill ₹{rc.min_bill_inr}. " if rc and rc.min_bill_inr > 0 else ""
        )
        params = [
            customer_name,
            store["name"],
            amt,
            f"{min_bill_note}{payload.custom_body_note}".strip(),
            coupon_code or "GIFT-250-DEMO",
            valid_till,
        ]
    elif template_name == "owner_special_offer":
        params = [
            customer_name,
            payload.custom_body_note,
            reward_display,
            store["name"],
            coupon_code or "PROMO-15-DEMO",
            valid_till,
        ]
    elif template_name == "owner_freebie_perk":
        freebie = rc.freebie_label if rc and rc.freebie_label else "a Complimentary Perk"
        params = [
            customer_name,
            store["name"],
            freebie,
            payload.custom_body_note,
            coupon_code or "FREE-PRK-DEMO",
            valid_till,
        ]
    else:
        params = [
            customer_name,
            store["name"],
            payload.message_headline,
            payload.custom_body_note,
        ]

    rendered = render_master_template(template_name, params)
    return template_name, params, rendered


async def _execute_manual_dispatch_bg(
    dispatch_id: str,
    store: Dict[str, Any],
    eligible_customers: List[Dict[str, Any]],
    payload: ManualDispatchPayload,
) -> None:
    sb = get_supabase_client()
    sent_count = 0
    total_cost = 0.0
    rc = payload.reward_config
    validity_days = rc.validity_days if rc else int(store.get("coupon_validity_days", 14))
    jackpots_today = get_jackpots_awarded_today(store["id"])
    daily_jp_limit = int(store.get("daily_jackpot_limit") or 1)

    for cust in eligible_customers:
        coupon_id: Optional[str] = None
        coupon_code: Optional[str] = None
        reward_display = "Exclusive Offer"
        valid_till = (datetime.now(IST) + timedelta(days=validity_days)).strftime("%d %b %Y")

        if rc:
            if rc.reward_type == "flat_gift_card":
                amt = int(rc.flat_amount_inr or 250)
                cp = create_coupon_record(
                    store_id=store["id"],
                    customer_id=cust["id"],
                    trigger_type="festival_campaign",
                    validity_days=validity_days,
                    reward_type="flat_gift_card",
                    flat_amount_inr=amt,
                    min_bill_inr=rc.min_bill_inr,
                    personal_note=payload.custom_body_note,
                    issued_by="owner_manual",
                    manual_dispatch_id=dispatch_id,
                )
                coupon_id = cp["id"]
                coupon_code = cp["code"]
                reward_display = f"₹{amt} Gift Card"
            elif rc.reward_type == "freebie_item":
                label = rc.freebie_label or "Complimentary Perk"
                cp = create_coupon_record(
                    store_id=store["id"],
                    customer_id=cust["id"],
                    trigger_type="festival_campaign",
                    validity_days=validity_days,
                    reward_type="freebie_item",
                    min_bill_inr=rc.min_bill_inr,
                    freebie_label=label,
                    personal_note=payload.custom_body_note,
                    issued_by="owner_manual",
                    manual_dispatch_id=dispatch_id,
                )
                coupon_id = cp["id"]
                coupon_code = cp["code"]
                reward_display = label
            else:
                if rc.use_weighted_roll or not rc.discount_percent:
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
                    is_jackpot = roll.is_jackpot
                else:
                    pct = int(rc.discount_percent)
                    is_jackpot = pct > int(store["safe_cap"])
                cp = create_coupon_record(
                    store_id=store["id"],
                    customer_id=cust["id"],
                    trigger_type="festival_campaign",
                    validity_days=validity_days,
                    reward_type="percent_discount",
                    discount_percent=pct,
                    is_jackpot=is_jackpot,
                    min_bill_inr=rc.min_bill_inr,
                    personal_note=payload.custom_body_note,
                    issued_by="owner_manual",
                    manual_dispatch_id=dispatch_id,
                )
                coupon_id = cp["id"]
                coupon_code = cp["code"]
                reward_display = f"{pct}% OFF"

        template_name, params, rendered = _build_template_params(
            store=store,
            customer_name=cust["name"],
            payload=payload,
            coupon_code=coupon_code,
            reward_display=reward_display,
            valid_till=valid_till,
        )
        res = await send_whatsapp_template(
            store=store,
            customer=cust,
            template_name=template_name,
            body_params=params,
            rendered_preview=rendered,
            trigger_type="festival_campaign",
            message_category="marketing",
            coupon_id=coupon_id,
            manual_dispatch_id=dispatch_id,
            image_url=payload.image_url,
        )
        if res["status"] in ("sent", "demo_simulated"):
            sent_count += 1
            total_cost += float(res["estimated_cost_inr"])

    sb.table("manual_dispatches").update(
        {
            "sent_count": sent_count,
            "estimated_cost_inr": round(total_cost, 2),
        }
    ).eq("id", dispatch_id).execute()


@router.post("/ai-assist", response_model=AiAssistResponse)
async def ai_assist_copy(
    payload: AiAssistRequest,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> AiAssistResponse:
    """Turn a short rough owner note into 3 polished Meta-safe WhatsApp options."""
    opts = await generate_manual_copy_options(
        store=store,
        message_type=payload.message_type,
        rough_idea=payload.rough_idea,
        reward_summary=payload.reward_summary,
        tone=payload.tone,
    )
    return AiAssistResponse(options=[AiAssistOption(**o) for o in opts])


@router.post("/preview-dispatch", response_model=PreviewDispatchResponse)
def preview_manual_dispatch(
    payload: ManualDispatchPayload,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> PreviewDispatchResponse:
    """Dry-run anti-spam check, Meta cost estimator, and live WhatsApp bubble preview."""
    if "placeholder.supabase.co" in get_settings().supabase_url:
        rc = payload.reward_config
        validity_days = rc.validity_days if rc else int(store.get("coupon_validity_days", 14))
        valid_till = (datetime.now(IST) + timedelta(days=validity_days)).strftime("%d %b %Y")
        sample_code = (
            generate_coupon_code("festival_campaign", reward_type="flat_gift_card", flat_amount_inr=int(rc.flat_amount_inr or 250))
            if rc and rc.reward_type == "flat_gift_card"
            else (
                generate_coupon_code("festival_campaign", reward_type="freebie_item", freebie_label=rc.freebie_label)
                if rc and rc.reward_type == "freebie_item"
                else (generate_coupon_code("manual_discount", discount_pct=int(rc.discount_percent or 10)) if rc else None)
            )
        )
        reward_display = (
            f"₹{int(rc.flat_amount_inr or 250)} Gift Card"
            if rc and rc.reward_type == "flat_gift_card"
            else (rc.freebie_label or "Freebie Perk" if rc and rc.reward_type == "freebie_item" else f"{int(rc.discount_percent or 10)}% OFF" if rc else "Special Offer")
        )
        tpl, _, rendered = _build_template_params(store, "Aarav", payload, sample_code, reward_display, valid_till)
        return PreviewDispatchResponse(
            total_matched_customers=2,
            eligible_to_send_count=2,
            skipped_opted_out_count=0,
            skipped_antispam_count=0,
            antispam_explanation="All 2 demo customers pass the anti-spam shield.",
            estimated_meta_cost_inr=0.0,
            master_template_name=tpl,
            sample_whatsapp_bubble_text=rendered,
            sample_coupon_code=sample_code,
            image_url=payload.image_url,
        )

    matched = _fetch_target_customers(store["id"], payload)
    store_used = get_store_monthly_send_count(store["id"])
    allow_bypass = payload.target_mode == "single_customer" and payload.bypass_cooldown_for_single

    eligible = []
    skipped_opt_out = 0
    skipped_antispam = 0

    for cust in matched:
        if not cust.get("opted_in", True):
            skipped_opt_out += 1
            continue
        allowed, _ = can_send_promo(
            store,
            cust,
            "festival_campaign",
            bypass_cooldown_for_single=allow_bypass,
            store_monthly_used=store_used + len(eligible),
        )
        if allowed:
            eligible.append(cust)
        else:
            skipped_antispam += 1

    min_days = int(store.get("min_days_between_any_promo", 14))
    explanation = (
        f"{skipped_antispam} customer(s) were skipped because they already received a promo in the last {min_days} days or monthly cap was reached."
        if skipped_antispam > 0
        else "All matched opted-in customers pass the anti-spam shield."
    )

    sample_name = eligible[0]["name"] if eligible else (matched[0]["name"] if matched else "Aarav")
    rc = payload.reward_config
    validity_days = rc.validity_days if rc else int(store.get("coupon_validity_days", 14))
    valid_till = (datetime.now(IST) + timedelta(days=validity_days)).strftime("%d %b %Y")

    sample_code = None
    reward_display = "Special Offer"
    if rc:
        if rc.reward_type == "flat_gift_card":
            amt = int(rc.flat_amount_inr or 250)
            sample_code = generate_coupon_code("festival_campaign", reward_type="flat_gift_card", flat_amount_inr=amt)
            reward_display = f"₹{amt} Gift Card"
        elif rc.reward_type == "freebie_item":
            sample_code = generate_coupon_code("festival_campaign", reward_type="freebie_item", freebie_label=rc.freebie_label)
            reward_display = rc.freebie_label or "Freebie Perk"
        else:
            pct = int(rc.discount_percent or 12)
            sample_code = generate_coupon_code("manual_discount", discount_pct=pct)
            reward_display = f"{pct}% OFF"

    template_name, _, rendered = _build_template_params(
        store=store,
        customer_name=sample_name,
        payload=payload,
        coupon_code=sample_code,
        reward_display=reward_display,
        valid_till=valid_till,
    )

    unit_cost = 0.0 if store.get("is_demo_mode", True) else 1.02
    return PreviewDispatchResponse(
        total_matched_customers=len(matched),
        eligible_to_send_count=len(eligible),
        skipped_opted_out_count=skipped_opt_out,
        skipped_antispam_count=skipped_antispam,
        antispam_explanation=explanation,
        estimated_meta_cost_inr=round(len(eligible) * unit_cost, 2),
        master_template_name=template_name,
        sample_whatsapp_bubble_text=rendered,
        sample_coupon_code=sample_code,
        image_url=payload.image_url,
    )


@router.post("/send-manual", response_model=SendManualResponse)
def send_manual_dispatch(
    payload: ManualDispatchPayload,
    background_tasks: BackgroundTasks,
    store: Dict[str, Any] = Depends(get_owner_store),
) -> SendManualResponse:
    """Validate manual dispatch, record audit row, and execute WhatsApp sends in BackgroundTasks."""
    if "placeholder.supabase.co" in get_settings().supabase_url:
        return SendManualResponse(
            dispatch_id="demo-dispatch-1",
            queued_count=2,
            skipped_antispam_count=0,
            estimated_cost_inr=0.0,
            master_template_name=resolve_manual_master_template(payload.message_type),
        )
    sb = get_supabase_client()
    matched = _fetch_target_customers(store["id"], payload)
    store_used = get_store_monthly_send_count(store["id"])
    allow_bypass = payload.target_mode == "single_customer" and payload.bypass_cooldown_for_single

    eligible = []
    skipped_antispam = 0
    for cust in matched:
        allowed, _ = can_send_promo(
            store,
            cust,
            "festival_campaign",
            bypass_cooldown_for_single=allow_bypass,
            store_monthly_used=store_used + len(eligible),
        )
        if allowed:
            eligible.append(cust)
        else:
            skipped_antispam += 1

    if not eligible:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No eligible customers passed the opt-in and anti-spam checks.",
        )

    template_name = resolve_manual_master_template(payload.message_type)
    unit_cost = 0.0 if store.get("is_demo_mode", True) else 1.02
    estimated_cost = round(len(eligible) * unit_cost, 2)

    inserted = (
        sb.table("manual_dispatches")
        .insert(
            {
                "store_id": store["id"],
                "message_type": payload.message_type,
                "target_mode": payload.target_mode,
                "target_segment": payload.target_segment,
                "target_customer_id": payload.target_customer_id,
                "master_template_name": template_name,
                "message_headline": payload.message_headline,
                "custom_body_note": payload.custom_body_note,
                "reward_config": payload.reward_config.model_dump() if payload.reward_config else None,
                "image_url": payload.image_url,
                "ai_enhanced": payload.ai_enhanced,
                "eligible_count": len(eligible),
                "skipped_antispam_count": skipped_antispam,
                "sent_count": 0,
                "estimated_cost_inr": estimated_cost,
            }
        )
        .execute()
    )
    dispatch_row = inserted.data[0]

    background_tasks.add_task(
        _execute_manual_dispatch_bg,
        dispatch_row["id"],
        store,
        eligible,
        payload,
    )

    return SendManualResponse(
        dispatch_id=dispatch_row["id"],
        queued_count=len(eligible),
        skipped_antispam_count=skipped_antispam,
        estimated_cost_inr=estimated_cost,
        master_template_name=template_name,
    )


@router.get("/manual-history", response_model=ManualHistoryResponse)
def get_manual_history(store: Dict[str, Any] = Depends(get_owner_store)) -> ManualHistoryResponse:
    """List past manual owner dispatches, gift cards issued, redemption counts, and cost."""
    if "placeholder.supabase.co" in get_settings().supabase_url:
        return ManualHistoryResponse(items=[], total=0)
    sb = get_supabase_client()
    rows = (
        sb.table("manual_dispatches")
        .select("*")
        .eq("store_id", store["id"])
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    ).data or []

    dispatch_ids = [r["id"] for r in rows]
    redeemed_map: Dict[str, int] = {}
    if dispatch_ids:
        cp_rows = (
            sb.table("coupons")
            .select("manual_dispatch_id")
            .eq("store_id", store["id"])
            .eq("is_redeemed", True)
            .in_("manual_dispatch_id", dispatch_ids)
            .execute()
        ).data or []
        for cp in cp_rows:
            did = cp.get("manual_dispatch_id")
            if did:
                redeemed_map[did] = redeemed_map.get(did, 0) + 1

    items = [
        ManualHistoryItem(
            id=r["id"],
            message_type=r["message_type"],
            target_mode=r["target_mode"],
            target_segment=r.get("target_segment"),
            master_template_name=r["master_template_name"],
            message_headline=r["message_headline"],
            custom_body_note=r["custom_body_note"],
            reward_config=r.get("reward_config"),
            image_url=r.get("image_url"),
            ai_enhanced=bool(r.get("ai_enhanced", True)),
            eligible_count=int(r.get("eligible_count") or 0),
            skipped_antispam_count=int(r.get("skipped_antispam_count") or 0),
            sent_count=int(r.get("sent_count") or 0),
            redeemed_count=redeemed_map.get(r["id"], 0),
            estimated_cost_inr=float(r.get("estimated_cost_inr") or 0),
            created_at=r["created_at"],
        )
        for r in rows
    ]
    return ManualHistoryResponse(items=items, total=len(items))
