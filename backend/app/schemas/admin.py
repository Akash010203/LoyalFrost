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
    monthly_message_cap: int = Field(default=500, ge=50, le=100000)
    is_demo_mode: bool = True


class AdminUpdateStoreRequest(BaseModel):
    is_active: Optional[bool] = None
    is_demo_mode: Optional[bool] = None
    monthly_message_cap: Optional[int] = Field(default=None, ge=10, le=100000)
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
    is_active: bool
    is_demo_mode: bool
    monthly_message_cap: int
    customer_count: int = 0
    messages_this_month: int = 0
    created_at: datetime


class AdminStoreListResponse(BaseModel):
    items: List[AdminStoreSummary]
    total: int
