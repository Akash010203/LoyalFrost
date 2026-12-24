from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict
from zoneinfo import ZoneInfo

from app.core.supabase_client import get_supabase_client
from app.services.ai_campaign_service import generate_personalized_checkin_hook
from app.services.antispam_guard import (
    can_send_promo,
    get_store_monthly_send_count,
    is_within_quiet_hours,
)
from app.services.coupon_service import create_coupon_record, get_jackpots_awarded_today
from app.services.discount_engine import roll_weighted_discount
from app.services.master_templates import render_master_template
from app.services.whatsapp_client import send_whatsapp_owner_alert, send_whatsapp_template

IST = ZoneInfo("Asia/Kolkata")


async def run_subscription_renewal_alerts(dry_run: bool = False) -> int:
    """Send a WhatsApp renewal reminder to shop owners 2 days before subscription_end_date."""
    target_date = (datetime.now(IST).date() + timedelta(days=2)).isoformat()
    sb = get_supabase_client()
    stores = (
        sb.table("stores")
        .select("*")
        .eq("is_active", True)
        .eq("subscription_end_date", target_date)
        .execute()
        .data
        or []
    )
    sent = 0
    for st in stores:
        if str(st.get("subscription_alert_sent_for") or "")[:10] == target_date:
            continue
        owner_phone = st.get("owner_phone_e164")
        if not owner_phone:
            continue
        alert_msg = (
            f"⏰ LoyalFrost Renewal Alert for {st['name']}: Your subscription ends in 2 days "
            f"({target_date}). Renew now to keep QR rewards & automated WhatsApp retention active."
        )
        if not dry_run:
            await send_whatsapp_owner_alert(st, owner_phone, alert_msg)
            sb.table("stores").update({"subscription_alert_sent_for": target_date}).eq("id", st["id"]).execute()
        sent += 1
    return sent


async def run_daily_retention_job(dry_run: bool = False) -> Dict[str, Any]:
    """
    Daily IST retention engine (runs at 11:00 AM IST via APScheduler or external cron).
    Processes all active stores with auto_retention_enabled=True outside quiet hours:
      1. Upcoming Birthdays (today_ist + birthday_advance_days)
      2. Smart Inactivity Comeback (last_visit_at <= now - inactivity_trigger_days)
      3. 48-Hour Expiry Nudge for unredeemed coupons
      4. 2-Day Owner Subscription Expiry WhatsApp Alerts
    """
    sb = get_supabase_client()
    now_ist = datetime.now(IST)
    now_utc = datetime.now(timezone.utc)

    stores_resp = (
        sb.table("stores")
        .select("*")
        .eq("is_active", True)
        .eq("auto_retention_enabled", True)
        .execute()
    )
    stores = stores_resp.data or []

    summary: Dict[str, Any] = {
        "run_at_ist": now_ist.isoformat(),
        "dry_run": dry_run,
        "stores_processed": 0,
        "stores_skipped_quiet_hours": 0,
        "birthdays_sent": 0,
        "inactivity_sent": 0,
        "expiry_nudges_sent": 0,
        "subscription_alerts_sent": 0,
        "skipped_antispam": 0,
        "details": [],
    }

    for store in stores:
        if is_within_quiet_hours(store, now_ist) and not dry_run:
            summary["stores_skipped_quiet_hours"] += 1
            continue

        summary["stores_processed"] += 1
        store_used = get_store_monthly_send_count(store["id"])
        jackpots_today = get_jackpots_awarded_today(store["id"])
        daily_jp_limit = int(store.get("daily_jackpot_limit") or 1)
        store_detail = {"store_slug": store["slug"], "birthdays": 0, "inactivity": 0, "expiry": 0}

        # 1. UPCOMING BIRTHDAYS
        bday_advance = int(store.get("birthday_advance_days", 2))
        target_bday = now_ist + timedelta(days=bday_advance)
        bday_customers = (
            sb.table("customers")
            .select("*")
            .eq("store_id", store["id"])
            .eq("opted_in", True)
            .eq("birth_month", target_bday.month)
            .eq("birth_day", target_bday.day)
            .execute()
        ).data or []

        for cust in bday_customers:
            allowed, _ = can_send_promo(store, cust, "birthday", store_monthly_used=store_used)
            if not allowed:
                summary["skipped_antispam"] += 1
                continue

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
            if not dry_run:
                coupon = create_coupon_record(
                    store_id=store["id"],
                    customer_id=cust["id"],
                    trigger_type="birthday",
                    validity_days=int(store.get("coupon_validity_days", 14)),
                    discount_percent=roll.discount_percent,
                    is_jackpot=roll.is_jackpot,
                )
                exp_str = coupon["expires_at"][:10]
                params = [
                    cust["name"],
                    store["name"],
                    f"{roll.discount_percent}% OFF",
                    coupon["code"],
                    exp_str,
                ]
                preview = render_master_template("birthday_treat", params)
                await send_whatsapp_template(
                    store=store,
                    customer=cust,
                    template_name="birthday_treat",
                    body_params=params,
                    rendered_preview=preview,
                    trigger_type="birthday",
                    message_category="marketing",
                    coupon_id=coupon["id"],
                )
            store_used += 1
            store_detail["birthdays"] += 1
            summary["birthdays_sent"] += 1

        # 2. SMART INACTIVITY COMEBACK
        inactivity_days = int(
            store.get("inactivity_trigger_days") or store.get("reminder_interval_days") or 30
        )
        inactivity_cutoff = (now_utc - timedelta(days=inactivity_days)).isoformat()
        inactive_customers = (
            sb.table("customers")
            .select("*")
            .eq("store_id", store["id"])
            .eq("opted_in", True)
            .lte("last_visit_at", inactivity_cutoff)
            .limit(100)
            .execute()
        ).data or []

        for cust in inactive_customers:
            allowed, _ = can_send_promo(
                store, cust, "inactive_reminder", store_monthly_used=store_used
            )
            if not allowed:
                summary["skipped_antispam"] += 1
                continue

            last_visit = datetime.fromisoformat(cust["last_visit_at"].replace("Z", "+00:00"))
            days_absent = max(inactivity_days, (now_utc - last_visit).days)
            hook, next_variant = await generate_personalized_checkin_hook(store, cust, days_absent)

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
            if not dry_run:
                coupon = create_coupon_record(
                    store_id=store["id"],
                    customer_id=cust["id"],
                    trigger_type="inactive_reminder",
                    validity_days=int(store.get("coupon_validity_days", 14)),
                    discount_percent=roll.discount_percent,
                    is_jackpot=roll.is_jackpot,
                )
                exp_str = coupon["expires_at"][:10]
                params = [cust["name"], hook, coupon["code"], store["name"], exp_str]
                preview = render_master_template("auto_monthly_ai_checkin", params)
                await send_whatsapp_template(
                    store=store,
                    customer=cust,
                    template_name="auto_monthly_ai_checkin",
                    body_params=params,
                    rendered_preview=preview,
                    trigger_type="inactive_reminder",
                    message_category="marketing",
                    coupon_id=coupon["id"],
                )
                sb.table("customers").update(
                    {
                        "last_auto_template_variant": next_variant,
                        "auto_messages_sent_30d": int(cust.get("auto_messages_sent_30d") or 0) + 1,
                    }
                ).eq("id", cust["id"]).execute()

            store_used += 1
            store_detail["inactivity"] += 1
            summary["inactivity_sent"] += 1

        # 3. 48-HOUR EXPIRY NUDGE
        expiry_window_end = (now_utc + timedelta(hours=48)).isoformat()
        expiring_coupons = (
            sb.table("coupons")
            .select("*, customers(*)")
            .eq("store_id", store["id"])
            .eq("is_redeemed", False)
            .gte("expires_at", now_utc.isoformat())
            .lte("expires_at", expiry_window_end)
            .limit(50)
            .execute()
        ).data or []

        for cp in expiring_coupons:
            cust = cp.get("customers")
            if not cust:
                continue
            allowed, _ = can_send_promo(
                store, cust, "expiry_reminder", store_monthly_used=store_used
            )
            if not allowed:
                summary["skipped_antispam"] += 1
                continue

            reward_text = (
                f"₹{cp.get('flat_amount_inr')} Gift Card"
                if cp.get("reward_type") == "flat_gift_card"
                else (
                    cp.get("freebie_label") or "Freebie Perk"
                    if cp.get("reward_type") == "freebie_item"
                    else f"{cp.get('discount_percent')}% OFF"
                )
            )
            if not dry_run:
                params = [
                    cust["name"],
                    reward_text,
                    cp["code"],
                    store["name"],
                    cp["expires_at"][:10],
                ]
                preview = render_master_template("expiry_nudge", params)
                await send_whatsapp_template(
                    store=store,
                    customer=cust,
                    template_name="expiry_nudge",
                    body_params=params,
                    rendered_preview=preview,
                    trigger_type="expiry_reminder",
                    message_category="marketing",
                    coupon_id=cp["id"],
                )
            store_used += 1
            store_detail["expiry"] += 1
            summary["expiry_nudges_sent"] += 1

        summary["details"].append(store_detail)

    summary["subscription_alerts_sent"] = await run_subscription_renewal_alerts(dry_run=dry_run)
    return summary
