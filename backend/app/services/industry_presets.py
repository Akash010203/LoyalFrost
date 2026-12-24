from typing import Dict, TypedDict


class IndustryPreset(TypedDict):
    label: str
    reminder_interval_days: int
    avg_bill_value_inr: int
    min_discount: int
    max_discount: int
    safe_cap: int
    offer_headline: str
    offer_subtext: str
    inactivity_template_name: str
    sample_whatsapp_copy: str
    sample_freebie: str


INDUSTRY_PRESETS: Dict[str, IndustryPreset] = {
    "cafe": {
        "label": "Cafe & Coffee Bar",
        "reminder_interval_days": 30,
        "avg_bill_value_inr": 450,
        "min_discount": 1,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Scratch & Win Up to 20% OFF Your Brew",
        "offer_subtext": "Unlock your instant WhatsApp reward for freshly roasted coffee & bakes.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "Your favorite corner table & freshly brewed latte are waiting! Show code COME-09-K4M8 for 9% OFF today.",
        "sample_freebie": "1 Free Cold Coffee",
    },
    "restaurant": {
        "label": "Restaurant & Dining",
        "reminder_interval_days": 30,
        "avg_bill_value_inr": 1100,
        "min_discount": 2,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Unlock Up to 20% OFF Your Table Bill",
        "offer_subtext": "Instant WhatsApp voucher + exclusive birthday dining treats.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "We've added chef specials since your last dinner! Enjoy 10% OFF your next family meal.",
        "sample_freebie": "Complimentary Chef's Dessert",
    },
    "optical": {
        "label": "Optical & Lens Shop",
        "reminder_interval_days": 180,
        "avg_bill_value_inr": 2800,
        "min_discount": 5,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Unlock 5% to 20% OFF Eyewear & Lenses",
        "offer_subtext": "Instant frame voucher + free 6-month eye checkup & lens polish alerts.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "It's been 6 months since your last eye checkup! Drop in for a free lens polish + 10% OFF new frames.",
        "sample_freebie": "Free Lens Cleaning & Nose Pad Replacement",
    },
    "mobile_shop": {
        "label": "Mobile Phone & Accessories",
        "reminder_interval_days": 75,
        "avg_bill_value_inr": 1400,
        "min_discount": 2,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Win Up to 20% OFF Cases, Chargers & Audio",
        "offer_subtext": "Claim your instant WhatsApp discount on accessories & tempered glass.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "Need a fresh tempered glass or fast charger? Your VIP accessory code gives you 8% OFF this week.",
        "sample_freebie": "Free HD Tempered Glass",
    },
    "salon": {
        "label": "Salon & Grooming Studio",
        "reminder_interval_days": 35,
        "avg_bill_value_inr": 950,
        "min_discount": 5,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Reveal Up to 20% OFF Your Next Styling",
        "offer_subtext": "Get instant WhatsApp grooming perks & birthday makeover offers.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "Time for a fresh trim or glow-up? Enjoy 10% OFF your next appointment this week!",
        "sample_freebie": "Complimentary Hair Wash & Styling",
    },
    "gym": {
        "label": "Gym & Fitness Studio",
        "reminder_interval_days": 25,
        "avg_bill_value_inr": 1800,
        "min_discount": 5,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Unlock Up to 20% OFF Renewals & Supplements",
        "offer_subtext": "Scan to claim your member reward & personalized check-in perks.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "Missed seeing you on the floor! Come back strong with 10% OFF PT sessions or protein shakes.",
        "sample_freebie": "1 Free Personal Training Assessment",
    },
    "bakery": {
        "label": "Bakery & Patisserie",
        "reminder_interval_days": 21,
        "avg_bill_value_inr": 520,
        "min_discount": 2,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Scratch & Win Up to 20% OFF Fresh Bakes",
        "offer_subtext": "Instant WhatsApp treat + sweet birthday cake discounts.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "Fresh sourdough & chocolate truffles just came out of the oven! Enjoy 9% OFF today.",
        "sample_freebie": "1 Free Butter Croissant",
    },
    "boutique": {
        "label": "Fashion Boutique & Apparel",
        "reminder_interval_days": 45,
        "avg_bill_value_inr": 2400,
        "min_discount": 5,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Unlock Up to 20% OFF New Collection",
        "offer_subtext": "Join our VIP WhatsApp lookbook for instant style savings.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "New festive & weekend styles just landed! Unlock 10% OFF your next boutique pick.",
        "sample_freebie": "Complimentary Express Alteration",
    },
    "clinic": {
        "label": "Dental & Wellness Clinic",
        "reminder_interval_days": 90,
        "avg_bill_value_inr": 1500,
        "min_discount": 5,
        "max_discount": 15,
        "safe_cap": 10,
        "offer_headline": "Claim Up to 15% OFF Wellness Consultation",
        "offer_subtext": "Receive gentle quarterly checkup reminders & family care savings.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "Time for your routine wellness checkup! Enjoy 10% OFF your consultation this month.",
        "sample_freebie": "Complimentary Routine Consultation Check",
    },
    "other": {
        "label": "Local Retail & Services",
        "reminder_interval_days": 45,
        "avg_bill_value_inr": 750,
        "min_discount": 2,
        "max_discount": 20,
        "safe_cap": 10,
        "offer_headline": "Scan & Win Up to 20% OFF Today",
        "offer_subtext": "Enter your WhatsApp number to unlock your instant loyalty reward.",
        "inactivity_template_name": "auto_monthly_ai_checkin",
        "sample_whatsapp_copy": "We've missed having you at our store! Use your VIP code for an instant comeback discount.",
        "sample_freebie": "Complimentary Loyalty Gift",
    },
}


def get_industry_preset(business_type: str) -> IndustryPreset:
    return INDUSTRY_PRESETS.get(business_type, INDUSTRY_PRESETS["other"])
