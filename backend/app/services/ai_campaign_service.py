import json
import re
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client
from app.services.industry_presets import get_industry_preset


def _slugify_template_name(prefix: str, occasion: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "_", occasion.lower()).strip("_")[:32]
    return f"{prefix}_{clean or 'promo'}"


async def _call_llm_json(system_prompt: str, user_prompt: str) -> Optional[Dict[str, Any]]:
    """Optional OpenAI-compatible LLM helper; returns None if LLM_API_KEY is unset."""
    settings = get_settings()
    if not settings.llm_api_key:
        return None
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{settings.llm_api_base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.llm_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.llm_model,
                    "temperature": 0.7,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                },
            )
            if 200 <= resp.status_code < 300:
                content = resp.json()["choices"][0]["message"]["content"]
                return json.loads(content)
    except Exception:
        return None
    return None


async def generate_meta_safe_template(
    store: Dict[str, Any],
    occasion: str,
    tone: str = "warm",
    include_discount: bool = True,
    extra_notes: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Generate a Meta-compliant promotional WhatsApp template (<= 350 chars,
    {{1}} name, {{2}} offer/discount, {{3}} coupon code) and save as a draft
    in `ai_campaigns`.
    """
    sb = get_supabase_client()
    preset = get_industry_preset(store.get("business_type", "other"))
    meta_name = _slugify_template_name(store.get("slug", "shop").replace("-", "_"), occasion)

    llm_data = await _call_llm_json(
        system_prompt=(
            "You write Meta WhatsApp Cloud API marketing templates for Indian local businesses. "
            "Rules: <= 320 chars, use {{1}} for customer first name, {{2}} for discount/offer, "
            "{{3}} for coupon code. No ALL-CAPS spam, no misleading claims. "
            "Return JSON: {\"meta_template_name\": str, \"body\": str}."
        ),
        user_prompt=(
            f"Store: {store['name']} ({preset['label']}), City: {store.get('city', 'India')}. "
            f"Occasion: {occasion}. Tone: {tone}. Include discount: {include_discount}. "
            f"Brand voice: {store.get('ai_brand_voice', 'warm Indian hospitality')}. "
            f"Notes: {extra_notes or 'None'}."
        ),
    )

    if llm_data and llm_data.get("body"):
        generated_body = str(llm_data["body"])[:350]
        meta_name = _slugify_template_name("camp", str(llm_data.get("meta_template_name") or occasion))
    else:
        if include_discount:
            generated_body = (
                f"✨ Hi {{{{1}}}}, celebrate {occasion} with {store['name']}! "
                f"We've reserved *{{{{2}}}}* exclusively for you. "
                f"Show code *{{{{3}}}}* at the counter before the offer wraps up. "
                f"Reply STOP to opt out."
            )
        else:
            generated_body = (
                f"✨ Hi {{{{1}}}}, warm {occasion} wishes from all of us at {store['name']}! "
                f"{extra_notes or 'Drop by this week to explore our newest arrivals.'} "
                f"Reply STOP to opt out."
            )
        generated_body = generated_body[:350]

    insert_resp = (
        sb.table("ai_campaigns")
        .insert(
            {
                "store_id": store["id"],
                "occasion": occasion,
                "meta_template_name": meta_name,
                "generated_body": generated_body,
                "discount_enabled": include_discount,
                "status": "draft",
                "recipient_count": 0,
            }
        )
        .execute()
    )
    return insert_resp.data[0]


async def generate_personalized_checkin_hook(
    store: Dict[str, Any],
    customer: Dict[str, Any],
    days_absent: int,
) -> tuple[str, int]:
    """
    Generate a concise (< 140 chars) non-repetitive check-in hook rotating
    across 4 distinct angles based on customer.last_auto_template_variant % 4.
    """
    variant = int(customer.get("last_auto_template_variant") or 0) % 4
    next_variant = variant + 1
    btype = store.get("business_type", "other")
    preset = get_industry_preset(btype)

    fallback_angles = {
        0: f"We've missed seeing you at {store['name']} over the last {days_absent} days!",
        1: {
            "optical": "Time for a quick complimentary eye checkup & fresh frame polish?",
            "cafe": "Your favorite coffee table & freshly roasted brews are waiting for you!",
            "mobile_shop": "Need a fresh tempered glass, fast charger, or audio upgrade this week?",
            "salon": "Ready for a refreshing trim or quick grooming session this week?",
            "gym": "Your workout crew misses you — drop back in strong this week!",
        }.get(btype, f"It's been {days_absent} days — we'd love to welcome you back at {store['name']}!"),
        2: f"As one of our valued regulars at {store['name']}, we saved a little surprise for you.",
        3: f"We've added exciting new arrivals at {store['name']} since your last visit!",
    }

    llm_data = await _call_llm_json(
        system_prompt=(
            "Write ONE warm WhatsApp opening hook under 125 characters for a local Indian shop. "
            "No greetings like 'Hi Name' (already in template). Return JSON: {\"hook\": str}."
        ),
        user_prompt=(
            f"Shop: {store['name']} ({preset['label']}), Voice: {store.get('ai_brand_voice')}. "
            f"Customer absent {days_absent} days. Angle #{variant}: {fallback_angles[variant]}"
        ),
    )
    hook = (
        str(llm_data["hook"]).strip()[:140]
        if llm_data and llm_data.get("hook")
        else fallback_angles[variant][:140]
    )
    return hook, next_variant


async def generate_manual_copy_options(
    store: Dict[str, Any],
    message_type: str,
    rough_idea: str,
    reward_summary: Optional[str] = None,
    tone: str = "warm",
) -> List[Dict[str, str]]:
    """
    Turn a 5-word owner note into 3 polished, warm, Meta-safe copy options
    ready to pick in 1 click inside the Manual Messaging & Gift Card Studio.
    """
    preset = get_industry_preset(store.get("business_type", "other"))
    llm_data = await _call_llm_json(
        system_prompt=(
            "Create 3 distinct, concise, Meta-safe WhatsApp message options for an Indian local business owner. "
            "Return JSON: {\"options\": [{\"label\": str, \"headline\": str, \"body_note\": str}, ...]} "
            "Keep body_note under 160 chars."
        ),
        user_prompt=(
            f"Store: {store['name']} ({preset['label']}). Type: {message_type}. "
            f"Owner rough idea: {rough_idea}. Reward: {reward_summary or 'None'}. Tone: {tone}."
        ),
    )
    if llm_data and isinstance(llm_data.get("options"), list) and len(llm_data["options"]) >= 3:
        return [
            {
                "label": str(o.get("label", f"Option {i+1}")),
                "headline": str(o.get("headline", rough_idea))[:100],
                "body_note": str(o.get("body_note", rough_idea))[:240],
            }
            for i, o in enumerate(llm_data["options"][:3])
        ]

    reward_bit = f" ({reward_summary})" if reward_summary else ""
    return [
        {
            "label": "Warm & Personal",
            "headline": f"A special treat from {store['name']}",
            "body_note": f"We truly appreciate your visits! Enjoy {rough_idea}{reward_bit} on your next stop by.",
        },
        {
            "label": "Crisp & Direct",
            "headline": f"Exclusive VIP Offer at {store['name']}",
            "body_note": f"Just for our WhatsApp members: {rough_idea}{reward_bit}. Show your code at the counter!",
        },
        {
            "label": "Celebratory & Local",
            "headline": f"Something special awaits at {store['name']}",
            "body_note": f"Drop in this week and treat yourself — {rough_idea}{reward_bit}, crafted just for you.",
        },
    ]


async def generate_whatsapp_auto_reply(
    store: Dict[str, Any],
    customer: Dict[str, Any],
    incoming_text: str,
) -> str:
    """Answer customer replies inside Meta's free 24-hour Service Window."""
    sb = get_supabase_client()
    lower = incoming_text.strip().lower()

    active_coupon_resp = (
        sb.table("coupons")
        .select("*")
        .eq("store_id", store["id"])
        .eq("customer_id", customer["id"])
        .eq("is_redeemed", False)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    coupon = active_coupon_resp.data[0] if active_coupon_resp.data else None

    if any(k in lower for k in ("address", "location", "where", "map")):
        return (
            f"📍 {store['name']} is located at {store.get('address') or store.get('city') or 'our main store'}. "
            f"We'd love to see you soon!"
        )

    if any(k in lower for k in ("code", "coupon", "offer", "discount", "gift", "voucher")):
        if coupon:
            exp = coupon["expires_at"][:10]
            return (
                f"🎟️ Hi {customer['name']}! Your active code at {store['name']} is *{coupon['code']}* "
                f"(valid till {exp}). Just show this message at the billing counter!"
            )
        return (
            f"Hi {customer['name']}! You don't have an active unused code right now. "
            f"Scan our counter QR on your next visit to unlock a fresh reward!"
        )

    return (
        f"Hi {customer['name']}! Thanks for messaging {store['name']}. "
        + (
            f"Your active code is *{coupon['code']}*. "
            if coupon
            else ""
        )
        + "Reply with 'CODE' for your voucher, 'ADDRESS' for directions, or 'STOP' to opt out."
    )
