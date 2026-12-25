from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class CustomerCaptureRequest(BaseModel):
    store_slug: str = Field(min_length=2, max_length=80)
    qr_token: Optional[str] = Field(default=None, max_length=64)
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    birth_month: Optional[int] = Field(default=None, ge=1, le=12)
    birth_day: Optional[int] = Field(default=None, ge=1, le=31)
    opted_in: bool = True


class CustomerCaptureResponse(BaseModel):
    customer_id: str
    customer_name: str
    masked_phone: str
    coupon_id: str
    coupon_code: str
    discount_percent: int
    is_jackpot: bool
    is_better_luck: bool = False
    label: Optional[str] = None
    next_visit_coupon_code: Optional[str] = None
    next_visit_discount_percent: Optional[int] = None
    next_visit_valid_from: Optional[datetime] = None
    visit_count: int = 1
    expiry_minutes: int = 10
    already_claimed: bool
    expires_at: datetime
    whatsapp_status: str
    whatsapp_preview: str
    is_demo_mode: bool
    store_name: str
    google_review_url: Optional[str] = None


class CustomerCRMItem(BaseModel):
    id: str
    name: str
    phone: str
    masked_phone: str
    birth_month: Optional[int] = None
    birth_day: Optional[int] = None
    visit_count: int
    last_visit_at: datetime
    last_promo_sent_at: Optional[datetime] = None
    opted_in: bool
    created_at: datetime


class CustomerListResponse(BaseModel):
    items: List[CustomerCRMItem]
    total: int
    page: int
    page_size: int
