import asyncio
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException
from jose import jwt as jose_jwt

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

    fractional = compute_bill_discount("percent_discount", 100.05, discount_percent=10, min_bill_inr=0)
    assert fractional["discount_amount_inr"] == 10.01
    assert fractional["final_payable_inr"] == 90.04

    fractional_flat = compute_bill_discount("flat_gift_card", 100.005, flat_amount_inr=250, min_bill_inr=0)
    assert fractional_flat["discount_amount_inr"] == 100.01
    assert fractional_flat["final_payable_inr"] == 0.0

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
    assert "brewhouse" in res["enhanced_message"].lower()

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


def _disable_clerk_for_demo_tests(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("CLERK_JWKS_URL", "")
    monkeypatch.setenv("CLERK_ISSUER", "")
    monkeypatch.setenv("CLERK_SECRET_KEY", "")
    monkeypatch.setenv("SUPABASE_URL", "https://placeholder.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "placeholder-service-role-key")
    monkeypatch.setenv(
        "SUPER_ADMIN_EMAILS",
        "akashupadhyay0303@gmail.com,akashupadhyay010203@gmail.com",
    )
    get_settings.cache_clear()


def _create_test_super_admin_token(email):
    from app.core.config import get_settings

    now = datetime.now(timezone.utc)
    return jose_jwt.encode(
        {
            "sub": "test-super-admin",
            "email": email,
            "role": "demo_admin",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        get_settings().cashier_jwt_secret,
        algorithm="HS256",
    )


def test_super_admin_requires_allowlisted_email(monkeypatch):
    from app.core.config import get_settings
    from app.core.security import _is_super_admin

    with monkeypatch.context() as scoped:
        scoped.setenv(
            "SUPER_ADMIN_EMAILS",
            "akashupadhyay0303@gmail.com,akashupadhyay010203@gmail.com",
        )
        get_settings.cache_clear()

        assert _is_super_admin({"email": "AkashUpadhyay0303@gmail.com", "claims": {}})
        assert _is_super_admin({"email": "akashupadhyay010203@gmail.com", "claims": {}})
        assert not _is_super_admin(
            {
                "user_id": "not-a-uuid",
                "email": "someone-else@example.com",
                "claims": {"public_metadata": {"role": "super_admin"}},
            }
        )
        assert not _is_super_admin(
            {
                "user_id": "demo-admin",
                "email": "admin-demo@loyalfrost.in",
                "claims": {"role": "demo_admin"},
            }
        )
    get_settings.cache_clear()


def test_fastapi_auth_guards_and_health(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app
    from app.core.config import get_settings

    client = TestClient(app)

    # Verify Clerk active mode locks down demo-auth endpoints
    monkeypatch.setenv("CLERK_ISSUER", "https://literate-grouper-7414.clerk.accounts.dev")
    monkeypatch.setenv("CLERK_JWKS_URL", "https://literate-grouper-7414.clerk.accounts.dev/.well-known/jwks.json")
    monkeypatch.setenv("CLERK_SECRET_KEY", "sk_test_dummy")
    get_settings.cache_clear()
    assert client.post("/api/v1/owner/demo-auth", json={"pin": "1234"}).status_code == 403
    assert client.post("/api/v1/admin/demo-auth", json={"pin": "1234"}).status_code == 403

    # Clear Clerk overrides to exercise demo-PIN paths when unconfigured
    _disable_clerk_for_demo_tests(monkeypatch)
    from app.core.security import _is_super_admin
    monkeypatch.setenv("SUPER_ADMIN_EMAILS", "akashupadhyay0303@gmail.com,akashupadhyay010203@gmail.com")
    get_settings.cache_clear()
    assert _is_super_admin({"user_id": "user_1", "email": "akashupadhyay0303@gmail.com", "claims": {}}) is True
    assert _is_super_admin({"user_id": "user_2", "email": "akashupadhyay010203@gmail.com", "claims": {}}) is True
    assert _is_super_admin({"user_id": "user_3", "email": "other@cafe.com", "claims": {}}) is False
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # Protected routes must reject unauthenticated calls with 401
    assert client.get("/api/v1/owner/overview").status_code == 401
    assert client.get("/api/v1/admin/overview").status_code == 401
    assert client.post("/api/v1/cron/daily-retention").status_code == 401

    # Demo 4-digit PIN (1234) works for both Cashier & Owner when unconfigured
    c_auth = client.post("/api/v1/cashier/brewhouse-cafe/auth", json={"pin": "1234"})
    assert c_auth.status_code == 200
    assert c_auth.json()["access_token"]

    o_auth = client.post("/api/v1/owner/demo-auth", json={"pin": "1234"})
    assert o_auth.status_code == 200
    ov = client.get("/api/v1/owner/overview", headers={"Authorization": f"Bearer {o_auth.json()['access_token']}"})
    assert ov.status_code == 200

    a_auth = client.post("/api/v1/admin/demo-auth", json={"pin": "1234"})
    assert a_auth.status_code == 403

    # System 1 (qr_scan) blocks manual-capture; System 2 (cashier_manual) blocks QR capture & adds customer with NO gift card
    c_headers = {"Authorization": f"Bearer {c_auth.json()['access_token']}"}
    assert client.post(
        "/api/v1/cashier/brewhouse-cafe/manual-capture",
        headers=c_headers,
        json={"name": "Test Guest", "phone": "9876543211", "birth_month": 5, "birth_day": 14},
    ).status_code == 403

    volt_auth = client.post("/api/v1/cashier/volt-mobile-zone/auth", json={"pin": "1234"})
    assert volt_auth.status_code == 200
    assert volt_auth.json()["capture_mode"] == "cashier_manual"
    v_headers = {"Authorization": f"Bearer {volt_auth.json()['access_token']}"}
    mc = client.post(
        "/api/v1/cashier/volt-mobile-zone/manual-capture",
        headers=v_headers,
        json={"name": "Test Guest", "phone": "9876543211", "birth_month": 5, "birth_day": 14},
    )
    assert mc.status_code == 200
    assert mc.json()["reward_issued"] is False
    assert mc.json()["visit_count"] == 1

    # Scanner voucher verify must be blocked when cashier_manual is active
    assert client.post(
        "/api/v1/cashier/volt-mobile-zone/verify",
        headers=v_headers,
        json={"query": "WELC-08-K9M4"},
    ).status_code == 403

    # Auto AI Retention rules update & comfortable AI preview (with images + custom odds link)
    o_headers = {"Authorization": f"Bearer {o_auth.json()['access_token']}"}
    rules_resp = client.patch(
        "/api/v1/owner/automation-rules",
        headers=o_headers,
        json={
            "auto_retention_enabled": True,
            "auto_birthday_enabled": True,
            "auto_inactivity_enabled": True,
            "auto_include_discount": True,
            "auto_link_custom_odds": True,
            "auto_birthday_image_url": "https://example.com/bday.png",
            "auto_reminder_image_url": "https://example.com/comeback.png",
        },
    )
    assert rules_resp.status_code == 200
    assert rules_resp.json()["auto_birthday_image_url"] == "https://example.com/bday.png"

    prev_resp = client.post(
        "/api/v1/owner/auto-retention/preview",
        headers=o_headers,
        json={"auto_include_discount": True, "auto_link_custom_odds": True},
    )
    assert prev_resp.status_code == 200
    pdata = prev_resp.json()
    assert 1 <= pdata["birthday_preview"]["discount_percent"] <= 20
    assert 1 <= pdata["reminder_preview"]["discount_percent"] <= 20
    assert pdata["birthday_preview"]["image_url"] == "https://example.com/bday.png"
    assert pdata["reminder_preview"]["image_url"] == "https://example.com/comeback.png"


def test_three_gift_reward_modes(monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app
    from app.services.discount_engine import roll_weighted_discount

    _disable_clerk_for_demo_tests(monkeypatch)

    slots_with_bl = [
        {"label": "Better Luck Next Time", "discount_percent": 0, "weight": 100, "is_jackpot": False, "is_better_luck": True}
    ]
    # Option 3 (standard_current): NEVER returns Better Luck even if custom slots have it
    for _ in range(25):
        r3 = roll_weighted_discount(
            1, 20, 10, 0.95, discount_mode="custom_outcomes", custom_reward_slots=slots_with_bl,
            visit_count=1, jackpots_awarded_today=0, daily_jackpot_limit=1, gift_reward_mode="standard_current"
        )
        assert r3.is_better_luck is False
        assert 1 <= r3.discount_percent <= 20

    # Option 2 (weighted_custom): respects custom Better Luck slots on Visit #1, strips on Visit #2
    r2_v1 = roll_weighted_discount(
        1, 20, 10, 0.95, discount_mode="custom_outcomes", custom_reward_slots=slots_with_bl,
        visit_count=1, jackpots_awarded_today=0, daily_jackpot_limit=1, gift_reward_mode="weighted_custom"
    )
    assert r2_v1.is_better_luck is True
    r2_v2 = roll_weighted_discount(
        1, 20, 10, 0.95, discount_mode="custom_outcomes", custom_reward_slots=slots_with_bl,
        visit_count=2, jackpots_awarded_today=0, daily_jackpot_limit=1, gift_reward_mode="weighted_custom"
    )
    assert r2_v2.is_better_luck is False
    assert r2_v2.discount_percent >= 6

    # Option 1 (better_luck_next_visit): Visit #1 uses 60% Better Luck / 35% Safe / 5% Jackpot, Visit #2+ always wins instant reward
    from app.services.discount_engine import simulate_rolls
    sim1 = simulate_rolls(
        trials=2000, min_discount=2, max_discount=20, safe_cap=10, safe_weight=0.95,
        visit_count=1, daily_jackpot_limit=1000, gift_reward_mode="better_luck_next_visit", better_luck_weight=0.60
    )
    assert 50.0 <= sim1.better_luck_percent <= 70.0
    assert 25.0 <= sim1.safe_zone_percent <= 45.0
    assert 1.0 <= sim1.jackpot_percent <= 10.0
    for _ in range(25):
        r1_v2 = roll_weighted_discount(
            1, 20, 10, 0.95, visit_count=2, jackpots_awarded_today=0, daily_jackpot_limit=1,
            gift_reward_mode="better_luck_next_visit"
        )
        assert r1_v2.is_better_luck is False

    # End-to-end API flow: Admin toggles Option 1 & issues NEXT-... Gift Pass on Better Luck -> upcoming & blocked same visit
    client = TestClient(app)
    a_tok = _create_test_super_admin_token("akashupadhyay0303@gmail.com")
    a_hdr = {"Authorization": f"Bearer {a_tok}"}
    patch_resp = client.patch(
        "/api/v1/admin/stores/demo-store-2",
        headers=a_hdr,
        json={"gift_reward_mode": "better_luck_next_visit", "next_visit_reward_percent": 12},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["gift_reward_mode"] == "better_luck_next_visit"
    assert patch_resp.json()["next_visit_reward_percent"] == 12

    from app.core.demo_state import find_demo_store_by_slug
    clarity = find_demo_store_by_slug("clarity-lens-hub")
    assert clarity is not None
    orig_slots = clarity.get("custom_reward_slots")
    orig_dmode = clarity.get("discount_mode")
    # Force clarity store to hit 100% Better Luck under weighted_default? Use deterministic loop with unique phones
    next_coupon_id = None
    next_coupon_code = None
    try:
        for i in range(60):
            phone = f"98989800{i:02d}"
            cap = client.post(
                "/api/v1/customers/capture",
                json={"store_slug": "clarity-lens-hub", "qr_token": clarity["unique_qr_token"], "name": f"Guest {i}", "phone": phone, "birth_month": 6, "birth_day": 15, "opted_in": True},
            )
            assert cap.status_code == 200
            body = cap.json()
            if body["is_better_luck"]:
                assert body["next_visit_coupon_code"].startswith("NEXT-12-")
                assert body["next_visit_discount_percent"] == 12
                next_coupon_id = body["coupon_id"]
                next_coupon_code = body["coupon_code"]
                break
        assert next_coupon_code is not None
    finally:
        clarity["custom_reward_slots"] = orig_slots
        clarity["discount_mode"] = orig_dmode

    # Cashier verify should show upcoming & disallow same-visit redeem (422); also cross-store WELC-08-K9M4 must be rejected (404)
    c2_tok = client.post("/api/v1/cashier/clarity-lens-hub/auth", json={"pin": "1234"}).json()["access_token"]
    c2_hdr = {"Authorization": f"Bearer {c2_tok}"}
    cross = client.post("/api/v1/cashier/clarity-lens-hub/verify", headers=c2_hdr, json={"query": "WELC-08-K9M4"})
    assert cross.status_code == 404

    ver = client.post("/api/v1/cashier/clarity-lens-hub/verify", headers=c2_hdr, json={"query": next_coupon_code})
    assert ver.status_code == 200
    assert ver.json()["status"] == "upcoming"
    red = client.post(
        "/api/v1/cashier/clarity-lens-hub/redeem",
        headers=c2_hdr,
        json={"coupon_id": next_coupon_id, "bill_amount_inr": 500},
    )
    assert red.status_code == 422


def test_owner_isolation_email_invite_and_cashier_email_login(monkeypatch):
    from fastapi import HTTPException
    from fastapi.testclient import TestClient
    from unittest.mock import AsyncMock, patch
    from app.main import app
    from app.core.security import get_owner_store

    _disable_clerk_for_demo_tests(monkeypatch)
    client = TestClient(app)

    # 1. Universal cashier login via typed Owner Gmail + Cashier PIN (no Gmail OAuth)
    ok_login = client.post(
        "/api/v1/cashier/login",
        json={"owner_email": "owner@brewhouse.in", "pin": "1234"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json()["slug"] == "brewhouse-cafe"
    assert ok_login.json()["access_token"]

    assert client.post(
        "/api/v1/cashier/login",
        json={"owner_email": "owner@brewhouse.in", "pin": "9999"},
    ).status_code == 401
    assert client.post(
        "/api/v1/cashier/login",
        json={"owner_email": "nobody@example.com", "pin": "1234"},
    ).status_code == 404

    # 2. Strict owner isolation: unbound email cannot see any other shop
    try:
        get_owner_store({"user_id": "user_random", "email": "stranger@gmail.com", "phone": None, "claims": {}})
        assert False, "Expected 404 for unbound owner email"
    except HTTPException as exc:
        assert exc.status_code == 404

    from app.core.demo_state import find_demo_store_by_slug
    clarity_email = find_demo_store_by_slug("clarity-lens-hub")["owner_email"]
    bound = get_owner_store({"user_id": "user_clarity", "email": clarity_email, "phone": None, "claims": {}})
    assert bound["slug"] == "clarity-lens-hub"

    # 3. Admin onboarding triggers owner onboarding email & custom cashier PIN works via /cashier/login
    from app.core.security import require_super_admin

    app.dependency_overrides[require_super_admin] = lambda: {
        "user_id": "user_admin",
        "email": "akashupadhyay0303@gmail.com",
        "admin_role": "super_admin",
    }
    try:
        with patch("app.routers.super_admin.send_owner_onboarding_email", new_callable=AsyncMock) as mock_invite:
            mock_invite.return_value = {
                "status": "sent_via_clerk",
                "detail": "Clerk invitation email sent to newcafe@gmail.com.",
                "owner_login_url": "http://localhost:3000/dashboard/login",
                "cashier_login_url": "http://localhost:3000/redeem",
            }
            res = client.post(
                "/api/v1/admin/stores",
                json={
                    "name": "New Bean Cafe",
                    "slug": "new-bean-cafe",
                    "business_type": "cafe",
                    "owner_email": "newcafe@gmail.com",
                    "cashier_pin": "5678",
                },
            )
            assert res.status_code == 201
            assert res.json()["owner_invite_status"] == "sent_via_clerk"
            mock_invite.assert_awaited_once_with("newcafe@gmail.com", "New Bean Cafe", "5678")
    finally:
        app.dependency_overrides.pop(require_super_admin, None)

    # 6. One-time voucher expiry & single-use enforcement
    from datetime import datetime, timedelta, timezone
    from app.core.demo_state import DEMO_COUPONS

    c1_tok = client.post("/api/v1/cashier/brewhouse-cafe/auth", json={"pin": "1234"}).json()["access_token"]
    c1_hdr = {"Authorization": f"Bearer {c1_tok}"}
    exp_code = "EXP-TEST-0001"
    DEMO_COUPONS[exp_code] = {
        "coupon_id": "demo-cp-exp-1",
        "store_id": "demo-store-1",
        "code": exp_code,
        "reward_type": "percent_discount",
        "discount_percent": 10,
        "flat_amount_inr": None,
        "min_bill_inr": 0,
        "freebie_label": None,
        "personal_note": None,
        "is_jackpot": False,
        "trigger_type": "welcome",
        "issued_by": "system_auto",
        "is_redeemed": False,
        "redeemed_at": None,
        "valid_from": datetime.now(timezone.utc) - timedelta(hours=2),
        "expires_at": datetime.now(timezone.utc) - timedelta(minutes=5),
        "customer_name": "Expired Guest",
        "masked_phone": "+91 XXXXX-0001",
        "visit_count": 1,
    }
    ver_exp = client.post("/api/v1/cashier/brewhouse-cafe/verify", headers=c1_hdr, json={"query": exp_code})
    assert ver_exp.status_code == 200
    assert ver_exp.json()["status"] == "expired"
    red_exp = client.post(
        "/api/v1/cashier/brewhouse-cafe/redeem",
        headers=c1_hdr,
        json={"coupon_id": "demo-cp-exp-1", "bill_amount_inr": 500},
    )
    assert red_exp.status_code == 410

    custom_login = client.post(
        "/api/v1/cashier/login",
        json={"owner_email": "newcafe@gmail.com", "pin": "5678"},
    )
    assert custom_login.status_code == 200
    assert custom_login.json()["slug"] == "new-bean-cafe"

    # 4. Owner can add 1 or more cashiers with 10-digit WhatsApp + optional Gmail, and cashier can log in with optional Gmail
    from app.core.security import get_owner_store as real_get_owner_store
    from app.core.demo_state import find_demo_store_by_slug as find_demo

    app.dependency_overrides[real_get_owner_store] = lambda: find_demo("new-bean-cafe")
    try:
        c1 = client.post(
            "/api/v1/owner/cashiers",
            json={"name": "Cashier One", "phone": "9876543210", "email": "cashier1@gmail.com", "role": "Cashier"},
        )
        c2 = client.post(
            "/api/v1/owner/cashiers",
            json={"name": "Cashier Two", "phone": "9876543211", "role": "Shift Lead"},
        )
        assert c1.status_code == 201 and c1.json()["email"] == "cashier1@gmail.com"
        assert c2.status_code == 201 and c2.json()["email"] is None
    finally:
        app.dependency_overrides.pop(real_get_owner_store, None)

    staff_login = client.post(
        "/api/v1/cashier/login",
        json={"owner_email": "cashier1@gmail.com", "pin": "5678"},
    )
    assert staff_login.status_code == 200
    assert staff_login.json()["slug"] == "new-bean-cafe"

    # 5. Super Admin can inspect/manage any shop via X-Store-Id & delete a shop via DELETE /api/v1/admin/stores/{id}
    new_store_id = find_demo("new-bean-cafe")["id"]
    admin_user = {"user_id": "user_admin", "email": "akashupadhyay0303@gmail.com", "phone": None, "claims": {}}
    assert get_owner_store(admin_user, x_store_id=new_store_id)["slug"] == "new-bean-cafe"

    app.dependency_overrides[require_super_admin] = lambda: {
        "user_id": "user_admin",
        "email": "akashupadhyay0303@gmail.com",
        "admin_role": "super_admin",
    }
    try:
        del_resp = client.delete(f"/api/v1/admin/stores/{new_store_id}")
        assert del_resp.status_code == 200
        assert del_resp.json()["success"] is True
        assert find_demo("new-bean-cafe") is None
    finally:
        app.dependency_overrides.pop(require_super_admin, None)

    # 6. One-time voucher expiry & single-use enforcement
    from datetime import datetime, timedelta, timezone
    from app.core.demo_state import DEMO_COUPONS

    c1_tok = client.post("/api/v1/cashier/brewhouse-cafe/auth", json={"pin": "1234"}).json()["access_token"]
    c1_hdr = {"Authorization": f"Bearer {c1_tok}"}
    exp_code = "EXP-TEST-0001"
    DEMO_COUPONS[exp_code] = {
        "coupon_id": "demo-cp-exp-1",
        "store_id": "demo-store-1",
        "code": exp_code,
        "reward_type": "percent_discount",
        "discount_percent": 10,
        "flat_amount_inr": None,
        "min_bill_inr": 0,
        "freebie_label": None,
        "personal_note": None,
        "is_jackpot": False,
        "trigger_type": "welcome",
        "issued_by": "system_auto",
        "is_redeemed": False,
        "redeemed_at": None,
        "valid_from": datetime.now(timezone.utc) - timedelta(hours=2),
        "expires_at": datetime.now(timezone.utc) - timedelta(minutes=5),
        "customer_name": "Expired Guest",
        "masked_phone": "+91 XXXXX-0001",
        "visit_count": 1,
    }
    ver_exp = client.post("/api/v1/cashier/brewhouse-cafe/verify", headers=c1_hdr, json={"query": exp_code})
    assert ver_exp.status_code == 200
    assert ver_exp.json()["status"] == "expired"
    red_exp = client.post(
        "/api/v1/cashier/brewhouse-cafe/redeem",
        headers=c1_hdr,
        json={"coupon_id": "demo-cp-exp-1", "bill_amount_inr": 500},
    )
    assert red_exp.status_code == 410

    # 7. 6-Hour full owner trial provisioning & automatic lock after 6 hours
    with patch("app.routers.demo_trial.send_owner_onboarding_email", new_callable=AsyncMock) as mock_trial_invite:
        mock_trial_invite.return_value = {"status": "sent_via_clerk", "detail": "ok"}
        tr = client.post(
            "/api/v1/demo/start-1day-trial",
            json={
                "shop_name": "Trial Espresso",
                "owner_email": "trial6h@gmail.com",
                "owner_phone": "9876543299",
                "business_type": "cafe",
            },
        )
        assert tr.status_code == 201
        assert tr.json()["duration_hours"] == 6
        trial_store = find_demo_store_by_slug(tr.json()["slug"])
        assert trial_store is not None
        assert get_owner_store({"user_id": "user_t6", "email": "trial6h@gmail.com", "phone": None, "claims": {}})["slug"] == tr.json()["slug"]
        trial_store["trial_expires_at"] = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
        try:
            get_owner_store({"user_id": "user_t6", "email": "trial6h@gmail.com", "phone": None, "claims": {}})
            assert False, "Expected 403 once 6-hour trial expires"
        except HTTPException as exc:
            assert exc.status_code == 403



