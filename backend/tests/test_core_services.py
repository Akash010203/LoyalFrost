from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException

from app.services.antispam_guard import is_within_quiet_hours
from app.services.coupon_service import format_reward_badge, generate_coupon_code
from app.services.discount_engine import (
    generate_weighted_discount,
    simulate_discount_distribution,
)
from app.services.industry_presets import get_industry_preset
from app.services.master_templates import (
    render_master_template,
    resolve_manual_master_template,
)
from app.services.phone_utils import mask_phone, normalize_indian_phone


def test_weighted_discount_bounds_and_distribution():
    stats = simulate_discount_distribution(1, 20, 10, 0.85, trials=2000)
    assert 80.0 <= stats.safe_zone_pct <= 90.0
    assert 10.0 <= stats.jackpot_zone_pct <= 20.0
    assert len(stats.sample_10_rolls) == 10

    roll = generate_weighted_discount(5, 10, 10, 0.85)
    assert 5 <= roll.discount_percent <= 10
    assert roll.is_jackpot is False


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
    from app.services.coupon_service import compute_bill_discount

    pct = compute_bill_discount("percent_discount", 1000, discount_percent=8, min_bill_inr=0)
    assert pct["discount_amount_inr"] == 80.0
    assert pct["final_payable_inr"] == 920.0

    gift = compute_bill_discount("flat_gift_card", 1000, flat_amount_inr=250, min_bill_inr=799)
    assert gift["discount_amount_inr"] == 250.0
    assert gift["final_payable_inr"] == 750.0

    below = compute_bill_discount("flat_gift_card", 500, flat_amount_inr=250, min_bill_inr=799)
    assert below["discount_amount_inr"] == 0.0
    assert below["final_payable_inr"] == 500.0
