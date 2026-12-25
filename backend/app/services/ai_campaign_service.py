"""Rich, non-repetitive AI WhatsApp copy generator, manual enhancer & 24h auto-reply."""
import json
import secrets
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client

RICH_HOOKS = [
    "✨ Something special is waiting for you at {store}!",
    "🎉 Hey there! Your table & treat are calling at {store}.",
    "💫 A little VIP surprise just dropped from {store}!",
    "🔥 Good vibes + exclusive perks await at {store} today.",
    "🌟 Because our regulars deserve extra love — from {store}!",
]

CLOSERS = [
    "Show this message at the counter to unlock your perk. 🎁",
    "Drop by soon and flash your code at billing! 🥂",
    "Valid exclusively at {store} — we can't wait to host you! 💙",
    "Tap reply anytime if you'd like to reserve a spot. ✨",
]

CHECKIN_VARIANTS = [
    "✨ It's been a little while ({days} days) — your favorite {category} corner at {store} is always ready for you!",
    "☕ Just a warm hello from {store}! Whenever you're in the mood for a relaxing {category} break, we'd love to see you.",
    "💫 Hope your week is going smoothly! Drop by {store} anytime for a fresh {category} treat on your next visit.",
    "🌟 Missing your friendly face at {store}! Take it easy and enjoy a little regular's perk when you swing by.",
]

BIRTHDAY_VARIANTS = [
    "🎂 Wishing you a joyful birthday ahead from all of us at {store}! Come celebrate with a cozy {category} treat on us.",
    "🎉 Happy Birthday week from {store}! Here's a little celebratory {category} gift to brighten your special day.",
    "✨ Warmest birthday wishes from the {store} family! Drop by whenever you celebrate and enjoy a special birthday treat.",
]


async def _call_llm_chat(system_prompt: str, user_prompt: str) -> Optional[str]:
    """Call OpenAI-compatible LLM when LLM_API_KEY is configured; returns None on fallback."""
    settings = get_settings()
    if not settings.llm_api_key.strip():
        return None
    url = f"{settings.llm_api_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.llm_api_key.strip()}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.llm_model,
        "temperature": 0.85,
        "max_tokens": 360,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if 200 <= resp.status_code < 300:
                data = resp.json()
                return (
                    data.get("choices", [{}])[0]
                    .get("message", {})
                    .get("content", "")
                    .strip()
                    or None
                )
    except Exception:
        return None
    return None


async def enhance_owner_message(
    store_name: str,
    raw_message: str,
    offer_highlight: Optional[str] = None,
    image_url: Optional[str] = None,
    business_type: str = "local shop",
    brand_voice: str = "warm, friendly, concise, local Indian hospitality",
) -> Dict[str, Any]:
    """
    Transform a plain owner-typed note into an engaging, varied, Meta-safe WhatsApp message.
    Never returns plain/dry text; rotates hooks & closers so repeat sends stay fresh.
    """
    clean = (raw_message or "").strip()
    b_label = business_type.replace("_", " ")
    llm_out = await _call_llm_chat(
        f"You are a WhatsApp marketing copywriter for {store_name} ({b_label}). Voice: {brand_voice}. "
        "Rewrite the owner's draft into a warm, crisp, Meta-safe WhatsApp message with 2-4 fitting emojis, "
        "clear CTA, and NO policy-violating spam claims. Keep under 300 characters.",
        f"Draft: {clean}\nOffer highlight: {offer_highlight or 'None'}",
    )

    if llm_out:
        enhanced = llm_out
    else:
        hook = secrets.choice(RICH_HOOKS).format(store=store_name)
        closer = secrets.choice(CLOSERS).format(store=store_name)
        offer_line = f"🎁 Offer: *{offer_highlight}*\n" if offer_highlight else ""
        enhanced = f"{hook}\n\n{clean}\n\n{offer_line}{closer}"

    return {
        "original": clean,
        "enhanced_message": enhanced,
        "has_image": bool(image_url),
        "image_url": image_url,
        "meta_safe": True,
        "variation_id": secrets.token_hex(4),
    }


def generate_varied_campaign_options(
    store_name: str,
    business_type: str,
    occasion: str = "weekend_treat",
    image_url: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Return 3 distinct, engaging, emoji-styled WhatsApp campaign drafts (never plain)."""
    b = business_type.replace("_", " ")
    occ = occasion.replace("_", " ")
    return [
        {
            "tone": "Warm & VIP",
            "headline": f"✨ A VIP {occ} treat from {store_name}",
            "body": f"✨ Missing your energy at {store_name}! Drop in for our {occ} {b} special and flash your exclusive member voucher at billing. 🎁",
            "image_url": image_url,
        },
        {
            "tone": "Playful & Urgent",
            "headline": f"🔥 Flash {occ} perk unlocked at {store_name}",
            "body": f"🔥 Spontaneous plans? {store_name} has a surprise reward waiting just for you! Valid for a limited window — show this WhatsApp pass at the counter. 💫",
            "image_url": image_url,
        },
        {
            "tone": "Celebratory",
            "headline": f"🎉 Thank you for being a {store_name} regular",
            "body": f"🎉 Loyal guests like you make {store_name} special! Enjoy your next visit with an instant counter reward — no app needed, just show this chat. 💙",
            "image_url": image_url,
        },
    ]


async def generate_manual_copy_options(
    store: Dict[str, Any],
    message_type: str,
    rough_idea: str,
    reward_summary: Optional[str] = None,
    tone: str = "warm",
) -> List[Dict[str, str]]:
    """Generate 3 distinct Meta-safe WhatsApp options for Manual Messaging Studio."""
    store_name = store.get("name", "our shop")
    btype = (store.get("custom_business_type") or store.get("business_type") or "shop").replace("_", " ")
    reward_tag = f" ({reward_summary})" if reward_summary else ""
    clean_idea = rough_idea.strip()

    llm_out = await _call_llm_chat(
        f"Write 3 distinct WhatsApp copy options in JSON array format "
        f'[{{"label":"...","headline":"...","body_note":"..."}}] for {store_name} ({btype}). '
        f"Tone: {tone}. Message type: {message_type}. Keep body_note <= 180 chars with tasteful emojis.",
        f"Idea: {clean_idea}\nReward: {reward_summary or 'None'}",
    )
    if llm_out:
        try:
            start = llm_out.find("[")
            end = llm_out.rfind("]")
            if start != -1 and end > start:
                parsed = json.loads(llm_out[start : end + 1])
                if isinstance(parsed, list) and len(parsed) >= 1:
                    return [
                        {
                            "label": str(item.get("label") or f"Option {i + 1}")[:40],
                            "headline": str(item.get("headline") or f"Special update from {store_name}")[:120],
                            "body_note": str(item.get("body_note") or clean_idea)[:300],
                        }
                        for i, item in enumerate(parsed[:3])
                    ]
        except Exception:
            pass

    return [
        {
            "label": f"{tone.title()} & Personal",
            "headline": f"✨ Special {btype} treat from {store_name}",
            "body_note": f"✨ {clean_idea}{reward_tag}! Drop by {store_name} and flash this WhatsApp pass at the counter. 🎁",
        },
        {
            "label": "Playful VIP",
            "headline": f"🎉 Your VIP invite at {store_name}",
            "body_note": f"🎉 Good news for our regulars — {clean_idea}{reward_tag}! Treat yourself this week at {store_name}. 💫",
        },
        {
            "label": "Short & Punchy",
            "headline": f"🔥 Limited perk at {store_name}",
            "body_note": f"🔥 {clean_idea}{reward_tag}. Show this message at {store_name} billing desk before it wraps up! 💙",
        },
    ]


async def generate_meta_safe_template(
    store: Dict[str, Any],
    occasion: str,
    tone: str = "warm",
    include_discount: bool = True,
    extra_notes: Optional[str] = None,
    image_url: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate and persist a Meta-safe AI campaign template row in ai_campaigns."""
    sb = get_supabase_client()
    store_name = store.get("name", "our store")
    note_part = f" {extra_notes.strip()}" if extra_notes else ""

    llm_body = await _call_llm_chat(
        f"Write 1 Meta WhatsApp marketing template for {store_name} for occasion '{occasion}' in a '{tone}' tone. "
        "Include placeholders {{1}} for customer name, {{2}} for offer label, and {{3}} for coupon code. "
        "Use 2-3 emojis, keep under 260 characters.",
        f"Extra notes: {extra_notes or 'None'} | Include discount: {include_discount}",
    )

    if llm_body and "{{1}}" in llm_body and "{{3}}" in llm_body:
        generated_body = llm_body
    else:
        emoji = "🎉" if tone in ("festive", "playful") else ("🔥" if tone == "urgent" else "✨")
        if include_discount:
            generated_body = (
                f"{emoji} Hi {{{{1}}}}! Celebrate {occasion} at {store_name} with *{{{{2}}}}*!{note_part} "
                f"Show code *{{{{3}}}}* at the counter. Reply STOP to opt out."
            )
        else:
            generated_body = (
                f"{emoji} Hi {{{{1}}}}! Warm {occasion} wishes from {store_name}!{note_part} "
                f"Drop by soon for {{{{2}}}} (Pass: *{{{{3}}}}*). Reply STOP to opt out."
            )

    row: Dict[str, Any] = {
        "store_id": store["id"],
        "occasion": occasion,
        "meta_template_name": "owner_special_offer",
        "generated_body": generated_body,
        "discount_enabled": include_discount,
        "status": "approved",
        "recipient_count": 0,
    }
    if image_url:
        row["image_url"] = image_url

    resp = sb.table("ai_campaigns").insert(row).execute()
    return resp.data[0]


async def generate_personalized_checkin_hook(
    store: Dict[str, Any],
    customer: Dict[str, Any],
    days_absent: int,
) -> Tuple[str, int]:
    """Return a rotated, category-aware comeback hook and next template variant index."""
    last_variant = int(customer.get("last_auto_template_variant") or 0)
    next_variant = (last_variant + 1) % len(CHECKIN_VARIANTS)
    category = (store.get("custom_business_type") or store.get("business_type") or "shop").replace("_", " ")
    store_name = store.get("name", "our store")

    llm_hook = await _call_llm_chat(
        f"Write 1 short (max 110 chars), non-repetitive WhatsApp comeback hook for {customer.get('name', 'friend')} "
        f"from {store_name} ({category}) after {days_absent} days away. Include 1-2 emojis.",
        f"Variation #{next_variant + 1}; avoid repeating standard clichés.",
    )
    if llm_hook:
        return llm_hook[:160], next_variant

    hook = CHECKIN_VARIANTS[next_variant].format(
        days=days_absent,
        store=store_name,
        category=category,
    )
    return hook, next_variant


async def generate_comfortable_birthday_hook(
    store: Dict[str, Any],
    customer: Dict[str, Any],
) -> str:
    """Return a warm, comfortable, non-pushy AI birthday greeting tailored to the shop."""
    category = (store.get("custom_business_type") or store.get("business_type") or "shop").replace("_", " ")
    store_name = store.get("name", "our store")
    voice = store.get("ai_brand_voice") or "warm, comfortable, friendly"

    llm_hook = await _call_llm_chat(
        f"Write 1 warm, comfortable, non-pushy birthday greeting (max 140 chars) for {customer.get('name', 'friend')} "
        f"from {store_name} ({category}). Voice: {voice}. Include 1-2 gentle emojis.",
        "Autonomous birthday treat message; feel natural and hospitable, not salesy.",
    )
    if llm_hook:
        return llm_hook[:180]

    return secrets.choice(BIRTHDAY_VARIANTS).format(store=store_name, category=category)


def generate_24h_auto_reply(store_name: str, incoming_text: str) -> str:
    txt = (incoming_text or "").lower()
    if any(k in txt for k in ["time", "open", "hour", "close"]):
        return f"🕒 {store_name} is delighted to welcome you! Reply with your preferred time or drop right in and flash your WhatsApp pass at the counter. ✨"
    if any(k in txt for k in ["offer", "discount", "coupon", "code"]):
        return f"🎁 Your active {store_name} vouchers are saved right in this chat! Just show your latest code at the billing desk to claim your savings. 💙"
    return f"✨ Thanks for messaging {store_name}! Our team has received your note and will get right back to you. Show any active reward code in this chat on your next visit! 🎉"


async def generate_whatsapp_auto_reply(
    store: Dict[str, Any],
    customer: Dict[str, Any],
    incoming_text: str,
) -> str:
    """Generate a free 24-hour Meta Service Window reply for incoming WhatsApp queries."""
    store_name = store.get("name", "our store")
    llm_reply = await _call_llm_chat(
        f"You are the friendly WhatsApp concierge for {store_name}. Reply briefly (under 240 chars) to customer {customer.get('name', '')}.",
        incoming_text,
    )
    if llm_reply:
        return llm_reply
    return generate_24h_auto_reply(store_name, incoming_text)
