from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field

RewardType = Literal["percent_discount", "flat_gift_card", "freebie_item"]


class CashierAuthRequest(BaseModel):
    pin: str = Field(pattern=r"^\d{4,6}$")


class CashierEmailLoginRequest(BaseModel):
    owner_email: EmailStr
    pin: str = Field(pattern=r"^\d{4,6}$")


class CashierAuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int = 28800
    store_id: str
    store_name: str
    slug: str
    capture_mode: str = "qr_scan"


class CashierPinUpdateRequest(BaseModel):
    new_pin: str = Field(pattern=r"^\d{4,6}$")


class CashierStaffCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=10, max_length=16)
    email: Optional[EmailStr] = None
    role: str = Field(default="Cashier", max_length=60)


class CashierStaffUpdateRequest(BaseModel):
    is_active: Optional[bool] = None
    role: Optional[str] = Field(default=None, max_length=60)


class CashierStaffResponse(BaseModel):
    id: str
    store_id: str
    name: str
    phone_e164: str
    email: Optional[str] = None
    role: str
    is_active: bool
    created_at: datetime


class CashierInviteResponse(BaseModel):
    staff_name: str
    phone_e164: str
    cashier_url: str
    message_text: str
    whatsapp_url: str


class CashierManualCaptureRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=10, max_length=16)
    birth_month: int = Field(ge=1, le=12)
    birth_day: int = Field(ge=1, le=31)


class CashierManualCaptureResponse(BaseModel):
    customer_id: str
    customer_name: str
    phone: str
    masked_phone: str
    birth_month: Optional[int] = None
    birth_day: Optional[int] = None
    visit_count: int
    reward_issued: bool = False
    message: str
    created_at: datetime


class CouponVerifyRequest(BaseModel):
    query: str = Field(min_length=4, max_length=40, description="Coupon code or last 4-10 phone digits")


class CouponDetailsResponse(BaseModel):
    coupon_id: str
    code: str
    reward_type: RewardType = "percent_discount"
    discount_percent: Optional[int] = None
    flat_amount_inr: Optional[int] = None
    min_bill_inr: int = 0
    freebie_label: Optional[str] = None
    personal_note: Optional[str] = None
    reward_badge: str
    is_jackpot: bool = False
    trigger_type: str
    issued_by: str = "system_auto"
    status: Literal["valid", "redeemed", "expired", "upcoming"]
    is_redeemed: bool
    redeemed_at: Optional[datetime] = None
    valid_from: Optional[datetime] = None
    expires_at: datetime
    bill_amount_inr: Optional[float] = None
    discount_amount_inr: Optional[float] = None
    final_payable_inr: Optional[float] = None
    customer_name: str
    masked_phone: str
    visit_count: int


class CouponRedeemRequest(BaseModel):
    coupon_id: str
    bill_amount_inr: Optional[float] = Field(default=None, ge=0, le=1000000)


class CouponRedeemResponse(BaseModel):
    success: bool
    coupon_id: str
    code: str
    reward_type: RewardType
    reward_badge: str
    discount_percent: Optional[int] = None
    flat_amount_inr: Optional[int] = None
    min_bill_inr: int = 0
    freebie_label: Optional[str] = None
    personal_note: Optional[str] = None
    redeemed_at: datetime
    bill_amount_inr: Optional[float] = None
    discount_amount_inr: Optional[float] = None
    final_payable_inr: Optional[float] = None
    customer_name: str
    new_visit_count: int


class TodayRedemptionItem(BaseModel):
    coupon_id: str
    code: str
    reward_type: RewardType
    reward_badge: str
    customer_name: str
    masked_phone: str
    bill_amount_inr: Optional[float] = None
    discount_amount_inr: Optional[float] = None
    final_payable_inr: Optional[float] = None
    redeemed_at: datetime


class TodayRedemptionsResponse(BaseModel):
    count: int
    total_bill_inr: float
    total_discount_inr: float = 0.0
    items: List[TodayRedemptionItem]
