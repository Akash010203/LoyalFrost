import re
from fastapi import HTTPException, status

INDIAN_MOBILE_REGEX = re.compile(r"^[6-9]\d{9}$")


def normalize_indian_phone(raw: str) -> str:
    """
    Normalize Indian mobile numbers into strict E.164 format (+91XXXXXXXXXX).
    Accepts formats like '9876543210', '+91 98765-43210', '09876543210', '919876543210'.
    Raises HTTP 422 on invalid input.
    """
    if not raw or not isinstance(raw, str):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a valid 10-digit Indian WhatsApp mobile number.",
        )

    digits = re.sub(r"\D", "", raw)

    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]

    if not INDIAN_MOBILE_REGEX.match(digits):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid Indian mobile number. Must be 10 digits starting with 6, 7, 8, or 9.",
        )

    return f"+91{digits}"


def mask_phone(phone: str) -> str:
    """Mask phone for cashier counter privacy: '+91 XXXXX-3210'."""
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) >= 4:
        return f"+91 XXXXX-{digits[-4:]}"
    return "+91 XXXXX-XXXX"
