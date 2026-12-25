"""Cryptographically secure weighted discount & progressive loyalty engine."""
import secrets
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from pydantic import BaseModel


@dataclass
class DiscountRoll:
    discount_percent: int
    is_jackpot: bool
    is_better_luck: bool
    label: str
    tier_reason: str


class SimulationStats(BaseModel):
    trials: int
    average_discount_percent: float
    safe_zone_percent: float
    jackpot_percent: float
    better_luck_percent: float
    safe_zone_pct: float
    jackpot_zone_pct: float
    samples: List[Dict[str, Any]]
    sample_10_rolls: List[int]


def _weighted_pick(items: List[Dict[str, Any]]) -> Dict[str, Any]:
    total = sum(max(1, int(it.get("weight", 1))) for it in items)
    r = secrets.randbelow(total)
    acc = 0
    for it in items:
        acc += max(1, int(it.get("weight", 1)))
        if r < acc:
            return it
    return items[-1]


DEFAULT_BETTER_LUCK_SLOTS: List[Dict[str, Any]] = [
    {"label": "Better Luck Next Time", "discount_percent": 0, "weight": 40, "is_jackpot": False, "is_better_luck": True},
    {"label": "5% OFF", "discount_percent": 5, "weight": 40, "is_jackpot": False, "is_better_luck": False},
    {"label": "8% OFF", "discount_percent": 8, "weight": 15, "is_jackpot": False, "is_better_luck": False},
    {"label": "15% Jackpot", "discount_percent": 15, "weight": 5, "is_jackpot": True, "is_better_luck": False},
]


def roll_weighted_discount(
    min_discount: int = 1,
    max_discount: int = 20,
    safe_cap: int = 10,
    safe_weight: float = 0.95,
    discount_mode: str = "weighted_default",
    custom_reward_slots: Optional[List[Dict[str, Any]]] = None,
    visit_count: int = 1,
    jackpots_awarded_today: int = 0,
    daily_jackpot_limit: int = 1,
    gift_reward_mode: str = "weighted_custom",
    better_luck_weight: float = 0.60,
) -> DiscountRoll:
    """
    Generate a server-side discount roll supporting the 3 Admin-enabled Gift/Reward Modes:
    - better_luck_next_visit: Visit 1 uses better_luck_weight (default 60% Better Luck / 35% Safe / 5% Jackpot); Visit 2+ guaranteed 6-10%.
    - weighted_custom: Mandatory 95/5 weighted baseline + owner can customize slots (e.g. add Better Luck Next Time).
    - standard_current: Standard weighted 95/5 instant 1-20% reward (never Better Luck Next Time).
    """
    jackpot_allowed = jackpots_awarded_today < max(0, int(daily_jackpot_limit))

    if gift_reward_mode == "better_luck_next_visit":
        if visit_count <= 1:
            bl_prob = max(0.0, min(0.90, float(better_luck_weight)))
            jp_prob = min(1.0 - bl_prob, max(0.0, 1.0 - float(safe_weight)))
            bl_cutoff = int(round(bl_prob * 1000))
            jp_cutoff = min(1000, bl_cutoff + int(round(jp_prob * 1000)))
            roll_1000 = secrets.randbelow(1000)

            if roll_1000 < bl_cutoff:
                return DiscountRoll(0, False, True, "Better Luck Next Time", "better_luck_next_visit")

            if jackpot_allowed and roll_1000 < jp_cutoff and max_discount > safe_cap:
                low = min(max_discount, safe_cap + 1)
                pct = low + secrets.randbelow(max(1, max_discount - low + 1))
                return DiscountRoll(pct, True, False, f"{pct}% OFF Jackpot", "jackpot")

            safe_low = min_discount
            safe_high = max(safe_low, min(safe_cap, max_discount))
            pct = safe_low + secrets.randbelow(max(1, safe_high - safe_low + 1))
            return DiscountRoll(pct, False, False, f"{pct}% OFF", "safe_zone")
        effective_mode = "weighted_default"
        effective_slots = custom_reward_slots
    else:
        effective_mode = discount_mode
        effective_slots = custom_reward_slots
        if gift_reward_mode == "standard_current":
            effective_mode = "weighted_default"

    # --- MODE A: CUSTOM OUTCOMES / BETTER LUCK ---
    if effective_mode == "custom_outcomes" and effective_slots:
        pool: List[Dict[str, Any]] = []
        for slot in effective_slots:
            pct_val = int(slot.get("discount_percent", 0))
            is_bl = bool(slot.get("is_better_luck")) or pct_val == 0
            is_jp = (bool(slot.get("is_jackpot")) or pct_val > safe_cap) and not is_bl
            # Repeat visitors (visit 2+) NEVER receive Better Luck Next Time
            if visit_count >= 2 and is_bl:
                continue
            if is_jp and not jackpot_allowed:
                continue
            weight = max(1, int(slot.get("weight", 10)))
            if visit_count >= 3 and is_jp:
                weight = int(weight * 1.5)
            elif visit_count >= 2 and pct_val >= 6 and not is_jp:
                weight = int(weight * 1.35)
            pool.append({**slot, "weight": weight, "is_better_luck": is_bl, "is_jackpot": is_jp})

        if not pool:
            pct = max(6, min(safe_cap, 10)) if visit_count >= 2 else max(1, min(safe_cap, max_discount))
            return DiscountRoll(pct, False, False, f"{pct}% OFF", "repeat_guaranteed" if visit_count >= 2 else "fallback")

        chosen = _weighted_pick(pool)
        pct = int(chosen.get("discount_percent", 0))
        is_bl = bool(chosen.get("is_better_luck")) or pct == 0
        is_jp = bool(chosen.get("is_jackpot")) and not is_bl

        # Guarantee Visit 2+ floor of 6%-10% OFF even if custom safe slot was < 6%
        if visit_count >= 2 and not is_jp and pct < 6:
            pct = 6 + secrets.randbelow(max(1, min(safe_cap, 10) - 6 + 1)) if safe_cap >= 6 else 6
            label = f"{pct}% OFF"
            is_bl = False
        else:
            label = str(chosen.get("label") or ("Better Luck Next Time" if is_bl else f"{pct}% OFF"))

        reason = "repeat_boost" if visit_count >= 2 else "custom_slot"
        return DiscountRoll(pct, is_jp, is_bl, label, reason)

    # --- MODE B: WEIGHTED DEFAULT (95% safe / 5% jackpot + daily cap) ---
    effective_safe_weight = max(0.50, min(0.99, float(safe_weight)))
    if visit_count >= 3 and jackpot_allowed:
        effective_safe_weight = max(0.50, effective_safe_weight - 0.05)

    roll_1000 = secrets.randbelow(1000)
    is_jackpot = (
        jackpot_allowed
        and (roll_1000 >= int(effective_safe_weight * 1000))
        and (max_discount > safe_cap)
    )

    if is_jackpot:
        low = min(max_discount, safe_cap + 1)
        pct = low + secrets.randbelow(max(1, max_discount - low + 1))
        return DiscountRoll(
            discount_percent=pct,
            is_jackpot=True,
            is_better_luck=False,
            label=f"{pct}% OFF Jackpot",
            tier_reason="repeat_jackpot_boost" if visit_count >= 3 else "jackpot",
        )

    # Safe zone: Visit 2+ gets elevated floor (6%–10%) so returning guests feel rewarded
    safe_low = max(min_discount, 6) if visit_count >= 2 else min_discount
    safe_high = max(safe_low, min(safe_cap, max_discount))
    pct = safe_low + secrets.randbelow(max(1, safe_high - safe_low + 1))
    return DiscountRoll(
        discount_percent=pct,
        is_jackpot=False,
        is_better_luck=False,
        label=f"{pct}% OFF",
        tier_reason="repeat_loyal_tier" if visit_count >= 2 else "safe_zone",
    )


def simulate_rolls(
    trials: int = 1000,
    min_discount: int = 1,
    max_discount: int = 20,
    safe_cap: int = 10,
    safe_weight: float = 0.95,
    discount_mode: str = "weighted_default",
    custom_reward_slots: Optional[List[Dict[str, Any]]] = None,
    visit_count: int = 1,
    daily_jackpot_limit: int = 1000,
    gift_reward_mode: str = "weighted_custom",
    better_luck_weight: float = 0.60,
) -> SimulationStats:
    rolls = [
        roll_weighted_discount(
            min_discount=min_discount,
            max_discount=max_discount,
            safe_cap=safe_cap,
            safe_weight=safe_weight,
            discount_mode=discount_mode,
            custom_reward_slots=custom_reward_slots,
            visit_count=visit_count,
            jackpots_awarded_today=0,
            daily_jackpot_limit=daily_jackpot_limit,
            gift_reward_mode=gift_reward_mode,
            better_luck_weight=better_luck_weight,
        )
        for _ in range(trials)
    ]
    jackpots = sum(1 for r in rolls if r.is_jackpot)
    better_luck = sum(1 for r in rolls if r.is_better_luck)
    avg = round(sum(r.discount_percent for r in rolls) / max(1, trials), 2)
    safe_pct = round(((trials - jackpots - better_luck) / max(1, trials)) * 100, 1)
    jp_pct = round((jackpots / max(1, trials)) * 100, 1)
    bl_pct = round((better_luck / max(1, trials)) * 100, 1)
    return SimulationStats(
        trials=trials,
        average_discount_percent=avg,
        safe_zone_percent=safe_pct,
        jackpot_percent=jp_pct,
        better_luck_percent=bl_pct,
        safe_zone_pct=safe_pct,
        jackpot_zone_pct=jp_pct,
        samples=[
            {
                "discount_percent": r.discount_percent,
                "is_jackpot": r.is_jackpot,
                "is_better_luck": r.is_better_luck,
                "label": r.label,
            }
            for r in rolls[:10]
        ],
        sample_10_rolls=[r.discount_percent for r in rolls[:10]],
    )
