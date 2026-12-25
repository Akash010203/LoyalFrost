from contextlib import asynccontextmanager
import os
from typing import Any, Dict, Optional
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_client
from app.routers import (
    campaigns,
    cashier_redeem,
    cron_jobs,
    demo_trial,
    manual_messaging,
    owner_dashboard,
    public_capture,
    super_admin,
    whatsapp_webhook,
)
from app.services.retention_scheduler import run_daily_retention_job

IST = ZoneInfo("Asia/Kolkata")
scheduler = AsyncIOScheduler(timezone=IST)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if settings.enable_internal_scheduler:
        scheduler.add_job(
            run_daily_retention_job,
            CronTrigger(hour=11, minute=0, timezone=IST),
            id="daily_ist_retention_job",
            replace_existing=True,
        )
        scheduler.start()
    yield
    if scheduler.running:
        scheduler.shutdown(wait=False)


settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="2.0.0",
    description="Multi-Tenant QR-to-WhatsApp Loyalty, Weighted Rewards & AI Retention SaaS API",
    lifespan=lifespan,
)

# Rate limiter setup
app.state.limiter = public_capture.limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"^https?://(?:localhost|127\.0\.0\.1|(?:\d{1,3}\.){3}\d{1,3})(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Versioned Routers
app.include_router(public_capture.router)
app.include_router(cashier_redeem.router)
app.include_router(owner_dashboard.router, prefix="/api/v1/owner")
app.include_router(owner_dashboard.router, prefix="/api/v1/dashboard", include_in_schema=False)
app.include_router(campaigns.router)
app.include_router(manual_messaging.router)
app.include_router(whatsapp_webhook.router)
app.include_router(cron_jobs.router)
app.include_router(super_admin.router)
app.include_router(demo_trial.router)


@app.get("/api/v1/media/{filename}", name="get_uploaded_media", tags=["Media"])
def get_uploaded_media(filename: str):
    """Serve uploaded campaign promo images for previews and Meta WhatsApp media headers."""
    safe = os.path.basename(filename)
    if not safe or safe != filename or ".." in safe:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    target = owner_dashboard.MEDIA_DIR / safe
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found.")
    return FileResponse(target)


@app.get("/health", tags=["Health"])
def health_check() -> Dict[str, Any]:
    job = scheduler.get_job("daily_ist_retention_job") if scheduler.running else None
    next_run: Optional[str] = (
        job.next_run_time.isoformat() if job and job.next_run_time else None
    )

    db_ok = False
    try:
        sb = get_supabase_client()
        sb.table("stores").select("id").limit(1).execute()
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "ok",
        "service": settings.app_name,
        "scheduler_running": scheduler.running,
        "next_retention_run_ist": next_run,
        "database_connected": db_ok,
    }
