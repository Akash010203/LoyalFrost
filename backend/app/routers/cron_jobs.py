from typing import Any, Dict

from fastapi import APIRouter, Depends, Query

from app.core.security import verify_cron_secret
from app.services.retention_scheduler import (
    run_daily_retention_job,
    run_subscription_renewal_alerts,
)

router = APIRouter(prefix="/api/v1/cron", tags=["Retention Cron"])


@router.post("/daily-retention")
async def trigger_daily_retention(
    dry_run: bool = Query(default=False),
    _: bool = Depends(verify_cron_secret),
) -> Dict[str, Any]:
    """Secured manual/external trigger (Render/Railway Cron) for daily IST retention & renewal alerts."""
    return await run_daily_retention_job(dry_run=dry_run)


@router.post("/subscription-alerts")
async def trigger_subscription_alerts(
    dry_run: bool = Query(default=False),
    _: bool = Depends(verify_cron_secret),
) -> Dict[str, Any]:
    """Trigger 2-day WhatsApp subscription renewal alerts for shop owners."""
    sent = await run_subscription_renewal_alerts(dry_run=dry_run)
    return {"ok": True, "dry_run": dry_run, "alerts_sent": sent}
