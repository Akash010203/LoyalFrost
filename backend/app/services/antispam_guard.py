from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
from zoneinfo import ZoneInfo

from app.core.supabase_client import get_supabase_client

IST = ZoneInfo("Asia/Kolkata")


def is_within_quiet_hours(store: Dict[str, Any], now_ist: Optional[datetime] = None) -> bool:
    """
    Returns True if current IST hour falls inside quiet hours
    (default 21:00 to 09:00 IST — no automated messages dispatched).
    """
    now = now_ist or datetime.now(IST)
    start_h = int(store.get("quiet_hours_start", 21))
    end_h = int(store.get("quiet_hours_end", 9))
    hour = now.hour

    if start_h == end_h:
        return False
    if start_h > end_h:
        # Overnight window e.g. 21 -> 9
        return hour >= start_h or hour < end_h
    return start_h <= hour < end_h


def check_welcome_cooldown(store_id: str, customer_id: str) -> Optional[Dict[str, Any]]:
    """
    7-day rescan lock: if the customer already claimed a welcome coupon in the
    last 7 days, return that existing coupon so no one can spam re-scans for 20% OFF.
    """
    sb = get_supabase_client()
    cutoff = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    resp = (
        sb.table("coupons")
        .select("*")
        .eq("store_id", store_id)
        .eq("customer_id", customer_id)
        .eq("trigger_type", "welcome")
        .gte("created_at", cutoff)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    if resp.data:
        return resp.data[0]
    return None


def get_store_monthly_send_count(store_id: str) -> int:
    """Count messages sent by this store since start of current UTC month."""
    sb = get_supabase_client()
    month_start = datetime.now(timezone.utc).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    resp = (
        sb.table("message_logs")
        .select("id", count="exact")
        .eq("store_id", store_id)
        .gte("sent_at", month_start.isoformat())
        .neq("status", "failed")
        .execute()
    )
    return int(resp.count or 0)


def get_customer_auto_messages_30d(store_id: str, customer_id: str) -> int:
    """Count automated inactivity/expiry messages sent to a customer in the last 30 days."""
    sb = get_supabase_client()
    cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    resp = (
        sb.table("message_logs")
        .select("id", count="exact")
        .eq("store_id", store_id)
        .eq("customer_id", customer_id)
        .in_("trigger_type", ["inactive_reminder", "expiry_reminder"])
        .gte("sent_at", cutoff)
        .neq("status", "failed")
        .execute()
    )
    return int(resp.count or 0)


def get_customer_last_birthday_sent(store_id: str, customer_id: str) -> Optional[datetime]:
    """Check if customer already received a birthday message within the last 330 days."""
    sb = get_supabase_client()
    cutoff = (datetime.now(timezone.utc) - timedelta(days=330)).isoformat()
    resp = (
        sb.table("message_logs")
        .select("sent_at")
        .eq("store_id", store_id)
        .eq("customer_id", customer_id)
        .eq("trigger_type", "birthday")
        .gte("sent_at", cutoff)
        .neq("status", "failed")
        .limit(1)
        .execute()
    )
    if resp.data:
        return datetime.fromisoformat(resp.data[0]["sent_at"].replace("Z", "+00:00"))
    return None


def can_send_promo(
    store: Dict[str, Any],
    customer: Dict[str, Any],
    trigger_type: str,
    bypass_cooldown_for_single: bool = False,
    store_monthly_used: Optional[int] = None,
) -> Tuple[bool, str]:
    """
    5-Layer Anti-Spam Protection Engine:
    1. Store active & Customer Opt-In respect (never bypassed)
    2. Store Monthly Budget Cap
    3. Birthday 330-day cooldown
    4. Monthly Automated Message Cap per customer (default max 1/30d)
    5. Rolling Global Promo Cooldown (default 14 days; optional override for 1-to-1 Gift Cards)
    """
    if not store.get("is_active", True):
        return False, "store_paused"

    if not customer.get("opted_in", True):
        return False, "customer_opted_out"

    monthly_cap = int(store.get("monthly_message_cap", 500))
    used = (
        store_monthly_used
        if store_monthly_used is not None
        else get_store_monthly_send_count(store["id"])
    )
    if used >= monthly_cap:
        return False, "store_monthly_cap_reached"

    if trigger_type == "birthday":
        if get_customer_last_birthday_sent(store["id"], customer["id"]):
            return False, "birthday_cooldown_330d"
        return True, "ok"

    # Rule 2: Monthly auto cap for automated reminders
    if trigger_type in ("inactive_reminder", "expiry_reminder"):
        max_auto = int(store.get("max_auto_messages_per_month", 1))
        recent_auto = get_customer_auto_messages_30d(store["id"], customer["id"])
        if recent_auto >= max_auto:
            return False, f"monthly_auto_cap_{max_auto}_reached"

    # Rule 3 & 4: Rolling global promo cooldown (14d default)
    if not bypass_cooldown_for_single:
        min_days = int(store.get("min_days_between_any_promo", 14))
        last_promo_raw = customer.get("last_promo_sent_at")
        if last_promo_raw:
            last_promo = (
                datetime.fromisoformat(last_promo_raw.replace("Z", "+00:00"))
                if isinstance(last_promo_raw, str)
                else last_promo_raw
            )
            if datetime.now(timezone.utc) - last_promo < timedelta(days=min_days):
                return False, f"rolling_cooldown_{min_days}d"

    return True, "ok"
