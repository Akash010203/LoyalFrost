from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import PlainTextResponse

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client
from app.services.ai_campaign_service import generate_whatsapp_auto_reply
from app.services.whatsapp_client import send_whatsapp_freeform_reply

router = APIRouter(prefix="/api/v1/webhooks/whatsapp", tags=["WhatsApp Webhook"])

OPT_OUT_KEYWORDS = {"stop", "unsubscribe", "optout", "opt out", "cancel"}


@router.get("")
def verify_meta_webhook(
    hub_mode: str = Query(default="", alias="hub.mode"),
    hub_verify_token: str = Query(default="", alias="hub.verify_token"),
    hub_challenge: str = Query(default="", alias="hub.challenge"),
) -> PlainTextResponse:
    """Meta WhatsApp Cloud API webhook verification handshake."""
    settings = get_settings()
    if hub_mode == "subscribe" and hub_verify_token == settings.meta_webhook_verify_token:
        return PlainTextResponse(content=hub_challenge, status_code=200)
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Webhook verify token mismatch.")


@router.post("")
async def receive_meta_webhook(request: Request) -> Dict[str, Any]:
    """
    Process Meta WhatsApp Cloud API events:
    1. Delivery receipts (sent / delivered / read / failed) -> updates message_logs
    2. Incoming STOP/UNSUBSCRIBE -> sets opted_in=False immediately
    3. Incoming customer questions -> free 24-hour AI Service Window auto-reply
    """
    payload = await request.json()
    sb = get_supabase_client()
    processed_statuses = 0
    processed_messages = 0

    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            metadata = value.get("metadata") or {}
            phone_number_id = metadata.get("phone_number_id")

            # 1. Delivery Status Updates
            for st in value.get("statuses") or []:
                meta_id = st.get("id")
                wa_status = st.get("status")
                if meta_id and wa_status in ("sent", "delivered", "read", "failed"):
                    update_fields: Dict[str, Any] = {"status": wa_status}
                    if wa_status == "failed" and st.get("errors"):
                        update_fields["error_message"] = str(st["errors"][0].get("message", "Delivery failed"))[:220]
                    sb.table("message_logs").update(update_fields).eq("meta_message_id", meta_id).execute()
                    processed_statuses += 1

            # 2. Incoming Customer Messages
            incoming = value.get("messages") or []
            if not incoming or not phone_number_id:
                continue

            store_resp = (
                sb.table("stores")
                .select("*")
                .or_(f"whatsapp_phone_number_id.eq.{phone_number_id},whatsapp_phone_id.eq.{phone_number_id}")
                .limit(1)
                .execute()
            )
            if not store_resp.data:
                continue
            store = store_resp.data[0]

            for msg in incoming:
                if msg.get("type") != "text":
                    continue
                sender_raw = msg.get("from", "")
                sender_phone = f"+{sender_raw.lstrip('+')}"
                text_body = (msg.get("text") or {}).get("body", "").strip()
                if not text_body:
                    continue

                cust_resp = (
                    sb.table("customers")
                    .select("*")
                    .eq("store_id", store["id"])
                    .eq("phone", sender_phone)
                    .limit(1)
                    .execute()
                )
                if not cust_resp.data:
                    continue
                customer = cust_resp.data[0]

                if text_body.lower() in OPT_OUT_KEYWORDS:
                    sb.table("customers").update(
                        {
                            "opted_in": False,
                            "opted_out_at": datetime.now(timezone.utc).isoformat(),
                        }
                    ).eq("id", customer["id"]).execute()
                    await send_whatsapp_freeform_reply(
                        store,
                        sender_phone,
                        f"You have been unsubscribed from {store['name']} promotional WhatsApp updates.",
                    )
                else:
                    reply_text = await generate_whatsapp_auto_reply(store, customer, text_body)
                    await send_whatsapp_freeform_reply(store, sender_phone, reply_text)

                processed_messages += 1

    return {
        "ok": True,
        "processed_statuses": processed_statuses,
        "processed_messages": processed_messages,
    }
