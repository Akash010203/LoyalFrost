import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException

from app.core.security import create_cashier_token, hash_pin, verify_cashier_token, verify_pin
from app.services.ai_campaign_service import (
    enhance_owner_message,
    generate_24h_auto_reply,
    generate_varied_campaign_options,
)
from app.services.antispam_guard import is_within_quiet_hours
from app.services.coupon_service import (
    compute_bill_discount,
    format_reward_badge,
    generate_coupon_code,
)
from app.services.discount_engine import roll_weighted_discount, simulate_rolls
from app.services.industry_presets import get_industry_preset
from app.services.master_templates import (
    render_master_template,
    resolve_manual_master_template,
)
from app.services.phone_utils import mask_phone, normalize_indian_phone


def test_weighted_discount_95_5_and_daily_cap():
    stats = simulate_rolls(
        trials=2000,
        min_discount=1,
        max_discount=20,
        safe_cap=10,
        safe_weight=0.95,
    )
    assert 91.0 <= stats.safe_zone_percent <= 99.0
    assert 1.0 <= stats.jackpot_percent <= 9.0
    assert len(stats.sample_10_rolls) == 10

    # Daily jackpot cap enforcement: 1 jackpot awarded today & limit=1 -> zero jackpots allowed
    for _ in range(50):
        roll = roll_weighted_discount(
            min_discount=1,
            max_discount=20,
            safe_cap=10,
            safe_weight=0.50,
            jackpots_awarded_today=1,
            daily_jackpot_limit=1,
        )
        assert 1 <= roll.discount_percent <= 10
        assert roll.is_jackpot is False


def test_custom_outcomes_and_visit2_progressive_boost():
    slots = [
        {"label": "Better Luck Next Time", "discount_percent": 0, "weight": 80, "is_jackpot": False, "is_better_luck": True},
        {"label": "5% OFF", "discount_percent": 5, "weight": 15, "is_jackpot": False, "is_better_luck": False},
        {"label": "15% Jackpot", "discount_percent": 15, "weight": 5, "is_jackpot": True, "is_better_luck": False},
    ]
    # Visit 2+: strips Better Luck Next Time & guarantees >= 6% safe floor
    for _ in range(40):
        roll = roll_weighted_discount(
            min_discount=1,
            max_discount=20,
            safe_cap=10,
            discount_mode="custom_outcomes",
            custom_reward_slots=slots,
            visit_count=2,
            jackpots_awarded_today=0,
            daily_jackpot_limit=1,
        )
        assert roll.is_better_luck is False
        assert roll.discount_percent >= 6


def test_indian_phone_normalization_and_masking():
    assert normalize_indian_phone("9876543210") == "+919876543210"
    assert normalize_indian_phone("+91 98765-43210") == "+919876543210"
    assert normalize_indian_phone("09876543210") == "+919876543210"
    assert mask_phone("+919876543210") == "+91 XXXXX-3210"

    with pytest.raises(HTTPException):
        normalize_indian_phone("1234567890")


def test_coupon_codes_and_badges():
    pct_code = generate_coupon_code("birthday", discount_pct=7)
    assert pct_code.startswith("BDAY-07-")
    assert len(pct_code.split("-")[-1]) == 4

    gift_code = generate_coupon_code("festival_campaign", reward_type="flat_gift_card", flat_amount_inr=250)
    assert gift_code.startswith("GIFT-250-")

    free_code = generate_coupon_code("festival_campaign", reward_type="freebie_item", freebie_label="Cold Coffee")
    assert free_code.startswith("FREE-COL-")

    assert "₹250 GIFT CARD" in format_reward_badge(
        {"reward_type": "flat_gift_card", "flat_amount_inr": 250, "min_bill_inr": 799}
    )


def test_quiet_hours_ist():
    store = {"quiet_hours_start": 21, "quiet_hours_end": 9}
    ist = ZoneInfo("Asia/Kolkata")
    assert is_within_quiet_hours(store, datetime(2026, 12, 24, 22, 30, tzinfo=ist)) is True
    assert is_within_quiet_hours(store, datetime(2026, 12, 24, 11, 0, tzinfo=ist)) is False


def test_industry_presets_and_master_templates():
    optical = get_industry_preset("optical")
    assert optical["reminder_interval_days"] == 180

    tpl = resolve_manual_master_template("gift_card")
    assert tpl == "owner_digital_gift_card"
    rendered = render_master_template(
        tpl, ["Aarav", "Brewhouse Cafe", "250", "Enjoy!", "GIFT-250-K8M4", "31 Dec 2026"]
    )
    assert "₹250 Digital Gift Card" in rendered
    assert "GIFT-250-K8M4" in rendered


def test_compute_bill_discount_percent_and_gift_card():
    pct = compute_bill_discount("percent_discount", 1000, discount_percent=8, min_bill_inr=0)
    assert pct["discount_amount_inr"] == 80.0
    assert pct["final_payable_inr"] == 920.0

    gift = compute_bill_discount("flat_gift_card", 1000, flat_amount_inr=250, min_bill_inr=799)
    assert gift["discount_amount_inr"] == 250.0
    assert gift["final_payable_inr"] == 750.0

    below = compute_bill_discount("flat_gift_card", 500, flat_amount_inr=250, min_bill_inr=799)
    assert below["discount_amount_inr"] == 0.0
    assert below["final_payable_inr"] == 500.0


def test_ai_enhancer_and_cashier_pin_security():
    res = asyncio.run(
        enhance_owner_message(
            store_name="Brewhouse Cafe",
            raw_message="Come try our hazelnut latte",
            offer_highlight="10% OFF",
            image_url="https://example.com/latte.png",
        )
    )
    assert res["meta_safe"] is True
    assert res["has_image"] is True
    assert "Brewhouse Cafe" in res["enhanced_message"]

    opts = generate_varied_campaign_options("Brewhouse Cafe", "cafe")
    assert len(opts) == 3

    reply = generate_24h_auto_reply("Brewhouse Cafe", "What time do you open?")
    assert "Brewhouse Cafe" in reply

    hashed = hash_pin("4829")
    assert verify_pin("4829", hashed) is True
    assert verify_pin("1234", hashed) is False

    token = create_cashier_token("store-1", "brewhouse-cafe")
    claims = verify_cashier_token(token, "brewhouse-cafe")
    assert claims["store_id"] == "store-1"


def test_fastapi_auth_guards_and_health():
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # Protected routes must reject unauthenticated calls with 401
    assert client.get("/api/v1/owner/overview").status_code == 401
    assert client.get("/api/v1/admin/overview").status_code == 401
    assert client.post("/api/v1/cron/daily-retention").status_code == 401

