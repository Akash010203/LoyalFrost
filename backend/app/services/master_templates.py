from typing import Dict, List

# 6 Pre-approved Meta Cloud API Master Templates (Zero-Wait Sending)
MASTER_TEMPLATES: Dict[str, Dict[str, str]] = {
    "auto_monthly_ai_checkin": {
        "category": "marketing",
        "body": (
            "Hi {{1}}! {{2}} Show code *{{3}}* at {{4}} to enjoy your special "
            "comeback treat (valid till {{5}}). Reply STOP to opt out."
        ),
    },
    "owner_digital_gift_card": {
        "category": "marketing",
        "body": (
            "🎁 Hi {{1}}, {{2}} has gifted you a *₹{{3}} Digital Gift Card*! "
            "{{4}} Use code *{{5}}* (Valid till {{6}})."
        ),
    },
    "owner_special_offer": {
        "category": "marketing",
        "body": (
            "✨ Hi {{1}}! {{2}} — enjoy *{{3}}* at {{4}}. "
            "Show code *{{5}}* before {{6}}."
        ),
    },
    "owner_freebie_perk": {
        "category": "marketing",
        "body": (
            "🎉 Hi {{1}}, a special thank-you from {{2}}! Claim *{{3}}* on your next visit. "
            "{{4}} Code: *{{5}}* (Valid till {{6}})."
        ),
    },
    "owner_new_arrival_update": {
        "category": "marketing",
        "body": "🚀 Hi {{1}}, fresh update from {{2}}! {{3}} {{4}}",
    },
    "birthday_treat": {
        "category": "marketing",
        "body": (
            "🎂 Happy Birthday {{1}}! Celebrate with {{2}} this week and unlock *{{3}}* "
            "on your bill. Show code *{{4}}* (Valid till {{5}})."
        ),
    },
    "welcome_reward": {
        "category": "utility",
        "body": (
            "🎉 Welcome {{1}}! Your instant reward at {{2}} is *{{3}}*. "
            "Show code *{{4}}* at the counter (Valid till {{5}}). Reply STOP to opt out."
        ),
    },
    "expiry_nudge": {
        "category": "marketing",
        "body": (
            "⏳ Hi {{1}}, quick reminder! Your *{{2}}* reward (code *{{3}}*) at {{4}} "
            "expires on {{5}}. Drop by before it's gone!"
        ),
    },
}


def render_master_template(template_name: str, params: List[str]) -> str:
    """Render a Meta master template with positional {{1}}..{{n}} parameters."""
    template = MASTER_TEMPLATES.get(template_name)
    if not template:
        return " ".join(params)

    rendered = template["body"]
    for idx, val in enumerate(params, start=1):
        rendered = rendered.replace(f"{{{{{idx}}}}}", str(val))
    return rendered


def resolve_manual_master_template(message_type: str) -> str:
    """Map manual studio message_type to its pre-approved Meta Master Template."""
    mapping = {
        "gift_card": "owner_digital_gift_card",
        "discount_offer": "owner_special_offer",
        "freebie_perk": "owner_freebie_perk",
        "new_arrival": "owner_new_arrival_update",
        "festival_greeting": "owner_special_offer",
        "vip_invite": "owner_new_arrival_update",
        "custom_announcement": "owner_new_arrival_update",
    }
    return mapping.get(message_type, "owner_new_arrival_update")
