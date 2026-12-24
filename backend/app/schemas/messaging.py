from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

MessageType = Literal[
    "gift_card",
    "discount_offer",
    "freebie_perk",
    "new_arrival",
    "festival_greeting",
    "vip_invite",
    "custom_announcement",
]

TargetMode = Literal["single_customer", "segment", "all_opted_in"]

TargetSegment = Literal[
    "inactive_7d",
    "inactive_30d",
    "inactive_90d",
    "vip_3plus_visits",
    "new_1_visit",
    "birthdays_this_month",
]


class RewardConfig(BaseModel):
    reward_type: Literal["percent_discount", "flat_gift_card", "freebie_item"] = "percent_discount"
    discount_percent: Optional[int] = Field(default=None, ge=1, le=95)
    use_weighted_roll: bool = False
    flat_amount_inr: Optional[int] = Field(default=None, ge=10, le=50000)
    min_bill_inr: int = Field(default=0, ge=0, le=500000)
    freebie_label: Optional[str] = Field(default=None, max_length=120)
    validity_days: int = Field(default=14, ge=1, le=180)


class AiAssistRequest(BaseModel):
    message_type: MessageType
    rough_idea: str = Field(min_length=2, max_length=300)
    reward_summary: Optional[str] = Field(default=None, max_length=140)
    tone: Literal["warm", "festive", "luxury", "friendly", "concise"] = "warm"


class AiAssistOption(BaseModel):
    label: str
    headline: str
    body_note: str


class AiAssistResponse(BaseModel):
    options: List[AiAssistOption]


class ManualDispatchPayload(BaseModel):
    message_type: MessageType
    target_mode: TargetMode
    target_segment: Optional[TargetSegment] = None
    target_customer_id: Optional[str] = None
    message_headline: str = Field(min_length=2, max_length=120)
    custom_body_note: str = Field(min_length=2, max_length=320)
    reward_config: Optional[RewardConfig] = None
    image_url: Optional[str] = Field(default=None, max_length=600)
    ai_enhanced: bool = True
    bypass_cooldown_for_single: bool = False


class PreviewDispatchResponse(BaseModel):
    total_matched_customers: int
    eligible_to_send_count: int
    skipped_opted_out_count: int
    skipped_antispam_count: int
    antispam_explanation: str
    estimated_meta_cost_inr: float
    master_template_name: str
    sample_whatsapp_bubble_text: str
    sample_coupon_code: Optional[str] = None
    image_url: Optional[str] = None


class SendManualResponse(BaseModel):
    dispatch_id: str
    queued_count: int
    skipped_antispam_count: int
    estimated_cost_inr: float
    master_template_name: str


class ManualHistoryItem(BaseModel):
    id: str
    message_type: str
    target_mode: str
    target_segment: Optional[str] = None
    master_template_name: str
    message_headline: str
    custom_body_note: str
    reward_config: Optional[Dict[str, Any]] = None
    image_url: Optional[str] = None
    ai_enhanced: bool = True
    eligible_count: int
    skipped_antispam_count: int
    sent_count: int
    redeemed_count: int = 0
    estimated_cost_inr: float
    created_at: datetime


class ManualHistoryResponse(BaseModel):
    items: List[ManualHistoryItem]
    total: int
