from typing import Any, Dict

from fastapi import APIRouter, Depends, Query

from app.core.security import verify_cron_secret
from app.services.retention_scheduler import run_daily_retention_job

router = APIRouter(prefix="/api/v1/cron", tags=["Retention Cron"])


@router.post("/daily-retention")
async def trigger_daily_retention(
    dry_run: bool = Query(default=False),
    _: bool = Depends(verify_cron_secret),
) -> Dict[str, Any]:
    """Secured manual/external trigger (Render/Railway Cron) for daily IST retention job."""
    return await run_daily_retention_job(dry_run=dry_run)
