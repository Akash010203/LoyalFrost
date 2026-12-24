from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator

BusinessType = Literal[
    "cafe",
    "restaurant",
    "optical",
    "mobile_shop",
    "salon",
    "gym",
    "bakery",
    "boutique",
    "clinic",
    "other",
]


class StorePublicResponse(BaseModel):
    id: str
    slug: str
    name: str
    business_type: BusinessType
    logo_url: Optional[str] = None
    brand_color: str = "#0B7CFF"
    city: Optional[str] = None
    address: Optional[str] = None
    google_review_url: Optional[str] = None
    offer_headline: str
    offer_subtext: str
    min_discount: int
    max_discount: int
    coupon_validity_days: int
    is_demo_mode: bool
    is_active: bool


class StoreSettingsResponse(StorePublicResponse):
    safe_cap: int
    safe_weight: float
    reminder_interval_days: int
    birthday_advance_days: int
    avg_bill_value_inr: int
    monthly_message_cap: int
    whatsapp_phone_id: Optional[str] = None
    whatsapp_waba_id: Optional[str] = None
    has_whatsapp_token: bool = False
    auto_retention_enabled: bool = True
    inactivity_trigger_days: int = 30
    max_auto_messages_per_month: int = 1
    min_days_between_any_promo: int = 14
    quiet_hours_start: int = 21
    quiet_hours_end: int = 9
    ai_brand_voice: str = "warm, friendly, concise, local Indian hospitality"
    created_at: Optional[datetime] = None


class StoreSettingsUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    business_type: Optional[BusinessType] = None
    logo_url: Optional[str] = None
    brand_color: Optional[str] = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    city: Optional[str] = Field(default=None, max_length=80)
    address: Optional[str] = Field(default=None, max_length=240)
    google_review_url: Optional[str] = None
    offer_headline: Optional[str] = Field(default=None, max_length=140)
    offer_subtext: Optional[str] = Field(default=None, max_length=260)
    min_discount: Optional[int] = Field(default=None, ge=1, le=95)
    max_discount: Optional[int] = Field(default=None, ge=1, le=95)
    safe_cap: Optional[int] = Field(default=None, ge=1, le=95)
    safe_weight: Optional[float] = Field(default=None, gt=0.0, le=1.0)
    coupon_validity_days: Optional[int] = Field(default=None, ge=1, le=365)
    reminder_interval_days: Optional[int] = Field(default=None, ge=5, le=365)
    birthday_advance_days: Optional[int] = Field(default=None, ge=0, le=14)
    avg_bill_value_inr: Optional[int] = Field(default=None, ge=50, le=500000)
    monthly_message_cap: Optional[int] = Field(default=None, ge=10, le=100000)
    cashier_pin: Optional[str] = Field(default=None, pattern=r"^\d{4,6}$")
    whatsapp_phone_id: Optional[str] = None
    whatsapp_waba_id: Optional[str] = None
    whatsapp_access_token: Optional[str] = None
    is_demo_mode: Optional[bool] = None

    @model_validator(mode="after")
    def validate_discount_bounds(self) -> "StoreSettingsUpdate":
        if (
            self.min_discount is not None
            and self.safe_cap is not None
            and self.min_discount > self.safe_cap
        ):
            raise ValueError("min_discount cannot exceed safe_cap")
        if (
            self.safe_cap is not None
            and self.max_discount is not None
            and self.safe_cap > self.max_discount
        ):
            raise ValueError("safe_cap cannot exceed max_discount")
        return self


class AutomationRulesUpdate(BaseModel):
    auto_retention_enabled: Optional[bool] = None
    inactivity_trigger_days: Optional[int] = Field(default=None, ge=5, le=365)
    max_auto_messages_per_month: Optional[int] = Field(default=None, ge=1, le=4)
    min_days_between_any_promo: Optional[int] = Field(default=None, ge=3, le=90)
    quiet_hours_start: Optional[int] = Field(default=None, ge=0, le=23)
    quiet_hours_end: Optional[int] = Field(default=None, ge=0, le=23)
    ai_brand_voice: Optional[str] = Field(default=None, min_length=4, max_length=240)


class DiscountSimulationRequest(BaseModel):
    min_discount: int = Field(ge=1, le=95)
    max_discount: int = Field(ge=1, le=95)
    safe_cap: int = Field(ge=1, le=95)
    safe_weight: float = Field(default=0.85, gt=0.0, le=1.0)
    trials: int = Field(default=1000, ge=100, le=10000)

    @model_validator(mode="after")
    def validate_bounds(self) -> "DiscountSimulationRequest":
        if not (self.min_discount <= self.safe_cap <= self.max_discount):
            raise ValueError("Must satisfy min_discount <= safe_cap <= max_discount")
        return self


class PublicPlatformStats(BaseModel):
    active_shops: int
    total_customers: int
    total_coupons_redeemed: int
    avg_repeat_lift_pct: int = 42
