import secrets
from typing import List
from pydantic import BaseModel


class DiscountRoll(BaseModel):
    discount_percent: int
    is_jackpot: bool


class SimulationStats(BaseModel):
    trials: int
    safe_zone_pct: float
    jackpot_zone_pct: float
    expected_avg_discount: float
    sample_10_rolls: List[DiscountRoll]


def generate_weighted_discount(
    min_pct: int,
    max_pct: int,
    safe_cap: int,
    safe_weight: float = 0.85,
) -> DiscountRoll:
    """
    Cryptographically secure server-side weighted discount engine.
    Protects shop margins by concentrating `safe_weight` (default 85%) of rolls
    in [min_pct, safe_cap] while still letting customers win exciting jackpots
    in [safe_cap + 1, max_pct].
    """
    if not (1 <= min_pct <= safe_cap <= max_pct <= 95):
        raise ValueError(
            f"Invalid discount bounds: min={min_pct}, safe_cap={safe_cap}, max={max_pct}"
        )
    if not (0.0 < safe_weight <= 1.0):
        raise ValueError(f"safe_weight must be in (0, 1], got {safe_weight}")

    if max_pct <= safe_cap:
        span = max_pct - min_pct + 1
        rolled = min_pct + secrets.randbelow(span)
        return DiscountRoll(discount_percent=rolled, is_jackpot=False)

    r = secrets.randbelow(10_000) / 10_000.0
    if r < safe_weight:
        span = safe_cap - min_pct + 1
        rolled = min_pct + secrets.randbelow(span)
        return DiscountRoll(discount_percent=rolled, is_jackpot=False)

    jackpot_low = safe_cap + 1
    span = max_pct - jackpot_low + 1
    rolled = jackpot_low + secrets.randbelow(span)
    return DiscountRoll(discount_percent=rolled, is_jackpot=True)


def simulate_discount_distribution(
    min_pct: int,
    max_pct: int,
    safe_cap: int,
    safe_weight: float = 0.85,
    trials: int = 1000,
) -> SimulationStats:
    """Run Monte Carlo simulation for live preview inside the Owner Dashboard."""
    rolls = [
        generate_weighted_discount(min_pct, max_pct, safe_cap, safe_weight)
        for _ in range(trials)
    ]
    jackpots = sum(1 for item in rolls if item.is_jackpot)
    safe_count = trials - jackpots
    avg_discount = sum(item.discount_percent for item in rolls) / trials

    return SimulationStats(
        trials=trials,
        safe_zone_pct=round((safe_count / trials) * 100, 2),
        jackpot_zone_pct=round((jackpots / trials) * 100, 2),
        expected_avg_discount=round(avg_discount, 2),
        sample_10_rolls=rolls[:10],
    )
