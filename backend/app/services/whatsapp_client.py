import asyncio
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client

COST_MAP_INR = {
    "marketing": 1.02,  # Incl. 18% GST approx Meta India rate
    "utility": 0.14,
    "service": 0.00,
}


def compute_message_cost(message_category: str, is_demo: bool) -> float:
    if is_demo:
        return 0.00
    return COST_MAP_INR.get(message_category, 1.02)


def _resolve_store_phone_id(store: Dict[str, Any]) -> Optional[str]:
    return store.get("whatsapp_phone_number_id") or store.get("whatsapp_phone_id")


async def send_whatsapp_template(
    store: Dict[str, Any],
    customer: Dict[str, Any],
    template_name: str,
    body_params: List[str],
    rendered_preview: str,
    trigger_type: str,
    message_category: str = "marketing",
    coupon_id: Optional[str] = None,
    manual_dispatch_id: Optional[str] = None,
    image_url: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Send an official Meta WhatsApp Cloud API v21.0 template message (with optional
    image media header and exponential backoff retry on 429/5xx), OR run in
    instant zero-cost Demo Simulation Mode.
    """
    settings = get_settings()
    sb = get_supabase_client()

    phone_id = _resolve_store_phone_id(store)
    is_demo = bool(store.get("is_demo_mode", True)) or not store.get("whatsapp_access_token") or not phone_id
    estimated_cost = compute_message_cost(message_category, is_demo)
    now_iso = datetime.now(timezone.utc).isoformat()

    status_val = "demo_simulated"
    meta_message_id: Optional[str] = None
    error_message: Optional[str] = None

    if not is_demo and phone_id:
        access_token = store["whatsapp_access_token"]
        to_digits = customer["phone"].lstrip("+")
        url = f"https://graph.facebook.com/{settings.meta_graph_api_version}/{phone_id}/messages"

        components: List[Dict[str, Any]] = []
        if image_url and image_url.startswith(("http://", "https://")):
            components.append(
                {
                    "type": "header",
                    "parameters": [{"type": "image", "image": {"link": image_url}}],
                }
            )
        components.append(
            {
                "type": "body",
                "parameters": [{"type": "text", "text": str(p)} for p in body_params],
            }
        )

        payload = {
            "messaging_product": "whatsapp",
            "to": to_digits,
            "type": "template",
            "template": {
                "name": template_name,
                "language": {"code": "en"},
                "components": components,
            },
        }
        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            for attempt in range(3):
                try:
                    resp = await client.post(url, json=payload, headers=headers)
                    if 200 <= resp.status_code < 300:
                        data = resp.json()
                        messages = data.get("messages") or []
                        meta_message_id = messages[0].get("id") if messages else None
                        status_val = "sent"
                        error_message = None
                        break
                    if resp.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                        await asyncio.sleep(0.8 * (2**attempt))
                        continue
                    status_val = "failed"
                    error_message = f"Meta HTTP {resp.status_code}: {resp.text[:220]}"
                    estimated_cost = 0.00
                    break
                except httpx.RequestError as exc:
                    if attempt < 2:
                        await asyncio.sleep(0.8 * (2**attempt))
                        continue
                    status_val = "failed"
                    error_message = f"Network error: {str(exc)[:200]}"
                    estimated_cost = 0.00

    log_row: Dict[str, Any] = {
        "store_id": store["id"],
        "customer_id": customer["id"],
        "coupon_id": coupon_id,
        "template_name": template_name,
        "message_category": message_category,
        "trigger_type": trigger_type,
        "rendered_preview": rendered_preview,
        "status": status_val,
        "meta_message_id": meta_message_id,
        "error_message": error_message,
        "estimated_cost_inr": estimated_cost,
        "sent_at": now_iso,
    }
    if manual_dispatch_id:
        log_row["manual_dispatch_id"] = manual_dispatch_id

    sb.table("message_logs").insert(log_row).execute()

    if status_val in ("sent", "demo_simulated") and trigger_type != "welcome":
        sb.table("customers").update({"last_promo_sent_at": now_iso}).eq("id", customer["id"]).execute()

    return {
        "status": status_val,
        "meta_message_id": meta_message_id,
        "rendered_preview": rendered_preview,
        "estimated_cost_inr": estimated_cost,
        "error_message": error_message,
        "has_image": bool(image_url),
    }


async def send_whatsapp_freeform_reply(
    store: Dict[str, Any],
    customer_phone: str,
    text: str,
) -> Dict[str, Any]:
    """Send a free 24-hour Service Window text reply via Meta Cloud API."""
    phone_id = _resolve_store_phone_id(store)
    if bool(store.get("is_demo_mode", True)) or not store.get("whatsapp_access_token") or not phone_id:
        return {"status": "demo_simulated", "text": text}

    settings = get_settings()
    url = f"https://graph.facebook.com/{settings.meta_graph_api_version}/{phone_id}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "to": customer_phone.lstrip("+"),
        "type": "text",
        "text": {"body": text[:1000]},
    }
    headers = {
        "Authorization": f"Bearer {store['whatsapp_access_token']}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
        if 200 <= resp.status_code < 300:
            return {"status": "sent", "text": text}
        return {"status": "failed", "error": resp.text[:200]}


async def send_whatsapp_owner_alert(
    store: Dict[str, Any],
    owner_phone: str,
    text: str,
) -> Dict[str, Any]:
    """Send 2-day subscription expiry alert to shop owner via Meta Cloud API or Demo Simulation."""
    phone_id = _resolve_store_phone_id(store)
    if bool(store.get("is_demo_mode", True)) or not store.get("whatsapp_access_token") or not phone_id:
        return {"status": "demo_simulated", "to": owner_phone, "text": text}

    settings = get_settings()
    url = f"https://graph.facebook.com/{settings.meta_graph_api_version}/{phone_id}/messages"
    payload = {
        "messaging_product": "whatsapp",
        "to": owner_phone.lstrip("+"),
        "type": "text",
        "text": {"body": text[:1000]},
    }
    headers = {
        "Authorization": f"Bearer {store['whatsapp_access_token']}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        try:
            resp = await client.post(url, json=payload, headers=headers)
            if 200 <= resp.status_code < 300:
                return {"status": "sent", "to": owner_phone}
            return {"status": "failed", "error": resp.text[:200]}
        except httpx.RequestError as exc:
            return {"status": "failed", "error": str(exc)[:200]}
