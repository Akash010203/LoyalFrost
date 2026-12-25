from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field

from app.schemas.store import BusinessType


class AdminOverviewResponse(BaseModel):
    total_stores: int
    active_stores: int
    demo_stores: int
    total_customers: int
    monthly_messages_sent: int
    estimated_agency_mrr_inr: int


class AdminCreateStoreRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    business_type: BusinessType = "cafe"
    custom_business_type: Optional[str] = Field(default=None, max_length=80)
    reminder_days: Optional[int] = Field(default=None, ge=1, le=365)
    city: Optional[str] = Field(default=None, max_length=80)
    address: Optional[str] = Field(default=None, max_length=240)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    google_review_url: Optional[str] = None
    cashier_pin: str = Field(default="1234", pattern=r"^\d{4,6}$")
    owner_email: Optional[str] = None
    send_clerk_invite: bool = True
    owner_phone_e164: Optional[str] = None
    whatsapp_sender_phone: Optional[str] = None
    whatsapp_phone_number_id: Optional[str] = None
    whatsapp_access_token: Optional[str] = None
    capture_mode: str = Field(default="qr_scan", pattern=r"^(qr_scan|cashier_manual)$")
    gift_reward_mode: str = Field(default="weighted_custom", pattern=r"^(better_luck_next_visit|weighted_custom|standard_current)$")
    next_visit_reward_percent: int = Field(default=8, ge=1, le=95)
    subscription_end_date: Optional[str] = None
    daily_jackpot_limit: int = Field(default=1, ge=0, le=50)
    monthly_message_cap: int = Field(default=500, ge=50, le=100000)
    is_demo_mode: bool = True


class AdminUpdateStoreRequest(BaseModel):
    is_active: Optional[bool] = None
    is_demo_mode: Optional[bool] = None
    monthly_message_cap: Optional[int] = Field(default=None, ge=10, le=100000)
    capture_mode: Optional[str] = Field(default=None, pattern=r"^(qr_scan|cashier_manual)$")
    gift_reward_mode: Optional[str] = Field(default=None, pattern=r"^(better_luck_next_visit|weighted_custom|standard_current)$")
    next_visit_reward_percent: Optional[int] = Field(default=None, ge=1, le=95)
    whatsapp_sender_phone: Optional[str] = None
    whatsapp_phone_number_id: Optional[str] = None
    whatsapp_access_token: Optional[str] = None
    owner_email: Optional[str] = None
    owner_phone_e164: Optional[str] = None
    subscription_end_date: Optional[str] = None
    daily_jackpot_limit: Optional[int] = Field(default=None, ge=0, le=50)
    reminder_days: Optional[int] = Field(default=None, ge=1, le=365)
    custom_business_type: Optional[str] = Field(default=None, max_length=80)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)


class AdminStoreSummary(BaseModel):
    id: str
    slug: str
    name: str
    business_type: BusinessType
    custom_business_type: Optional[str] = None
    reminder_days: Optional[int] = None
    city: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    owner_email: Optional[str] = None
    clerk_user_id: Optional[str] = None
    owner_phone_e164: Optional[str] = None
    unique_qr_token: Optional[str] = None
    whatsapp_sender_phone: Optional[str] = None
    whatsapp_phone_number_id: Optional[str] = None
    capture_mode: str = "qr_scan"
    gift_reward_mode: str = "weighted_custom"
    next_visit_reward_percent: int = 8
    subscription_end_date: Optional[str] = None
    daily_jackpot_limit: int = 1
    is_active: bool
    is_demo_mode: bool
    is_trial_demo: bool = False
    trial_expires_at: Optional[datetime] = None
    monthly_message_cap: int
    customer_count: int = 0
    messages_this_month: int = 0
    owner_invite_status: Optional[str] = None
    owner_invite_detail: Optional[str] = None
    created_at: datetime


class AdminStoreListResponse(BaseModel):
    items: List[AdminStoreSummary]
    total: int
