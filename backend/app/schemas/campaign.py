from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


class CampaignGenerateRequest(BaseModel):
    occasion: str = Field(min_length=2, max_length=120)
    tone: Literal["warm", "festive", "luxury", "playful", "urgent"] = "warm"
    include_discount: bool = True
    extra_notes: Optional[str] = Field(default=None, max_length=300)
    image_url: Optional[str] = Field(default=None, max_length=600)


class CampaignItem(BaseModel):
    id: str
    store_id: str
    occasion: str
    meta_template_name: str
    generated_body: str
    discount_enabled: bool
    image_url: Optional[str] = None
    status: str
    recipient_count: int
    sent_at: Optional[datetime] = None
    created_at: datetime


class CampaignBroadcastRequest(BaseModel):
    segment: Literal["all_opted_in", "inactive_30d", "vip_3plus_visits"] = "all_opted_in"


class CampaignBroadcastResponse(BaseModel):
    campaign_id: str
    status: str
    sent_count: int
    skipped_antispam_count: int
    estimated_cost_inr: float
