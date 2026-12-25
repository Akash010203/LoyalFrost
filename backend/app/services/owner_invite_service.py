import asyncio
import smtplib
from email.message import EmailMessage
from typing import Dict

import httpx

from app.core.config import get_settings


def _send_smtp_sync(
    to_email: str,
    subject: str,
    body_text: str,
) -> None:
    settings = get_settings()
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.smtp_from_email.strip() or settings.smtp_user.strip()
    msg["To"] = to_email
    msg.set_content(body_text)

    with smtplib.SMTP(settings.smtp_host.strip(), settings.smtp_port, timeout=10) as server:
        server.starttls()
        server.login(settings.smtp_user.strip(), settings.smtp_password)
        server.send_message(msg)


async def lookup_clerk_user_id_by_email(owner_email: str) -> str | None:
    """Look up an existing Clerk user ID by email via Clerk Backend API, if present."""
    settings = get_settings()
    if not settings.clerk_secret_key.strip() or settings.clerk_secret_key.startswith("sk_test_replace"):
        return None
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://api.clerk.com/v1/users",
                headers={"Authorization": f"Bearer {settings.clerk_secret_key.strip()}"},
                params={"email_address": owner_email.strip().lower(), "limit": 1},
            )
        if resp.status_code == 200:
            users = resp.json()
            if isinstance(users, list) and users:
                return users[0].get("id")
    except Exception:
        return None
    return None


async def send_owner_onboarding_email(
    owner_email: str,
    store_name: str,
    cashier_pin: str,
) -> Dict[str, str]:
    """
    Notify a newly onboarded shop owner by email:
    1. Sends an SMTP welcome email (with Owner Portal & Cashier Email+PIN login instructions) if SMTP is configured.
    2. Sends a Clerk Invitation email via Clerk Backend API when CLERK_SECRET_KEY is configured.
    """
    settings = get_settings()
    clean_email = owner_email.strip().lower()
    origin = settings.frontend_origin.rstrip("/")
    owner_login_url = f"{origin}/dashboard/login"
    cashier_login_url = f"{origin}/redeem"

    subject = f"Welcome to LoyalFrost — Your {store_name} Owner & Cashier Access"
    body_text = (
        f"Hi,\n\n"
        f"Your LoyalFrost portal for {store_name} is ready!\n\n"
        f"1. Owner Portal Login:\n"
        f"   Open: {owner_login_url}\n"
        f"   Sign in with this email ({clean_email}) using Google, Apple, or Email.\n"
        f"   You can only access your own shop ({store_name}).\n\n"
        f"2. Cashier Counter Login (for your staff):\n"
        f"   Open: {cashier_login_url}\n"
        f"   Your cashier simply types your owner email ({clean_email}) and enters the Cashier PIN ({cashier_pin}).\n"
        f"   (They do NOT log into your Gmail — you can change this PIN anytime in Owner Portal -> Cashier Staff.)\n\n"
        f"— LoyalFrost Team"
    )

    sent_channels = []
    errors = []

    if settings.smtp_host.strip() and settings.smtp_user.strip() and settings.smtp_password:
        try:
            await asyncio.to_thread(_send_smtp_sync, clean_email, subject, body_text)
            sent_channels.append("smtp")
        except Exception as exc:
            errors.append(f"SMTP: {exc}")

    if settings.clerk_secret_key.strip() and not settings.clerk_secret_key.startswith("sk_test_replace"):
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    "https://api.clerk.com/v1/invitations",
                    headers={
                        "Authorization": f"Bearer {settings.clerk_secret_key.strip()}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "email_address": clean_email,
                        "redirect_url": owner_login_url,
                        "notify": True,
                        "ignore_existing": True,
                    },
                )
            if resp.status_code in (200, 201):
                sent_channels.append("clerk_invitation")
            else:
                errors.append(f"Clerk invite ({resp.status_code})")
        except Exception as exc:
            errors.append(f"Clerk invite: {exc}")

    if "smtp" in sent_channels and "clerk_invitation" in sent_channels:
        status_label = "sent_via_smtp_and_clerk"
        detail = f"Welcome email and Clerk invitation sent to {clean_email}."
    elif "smtp" in sent_channels:
        status_label = "sent_via_smtp"
        detail = f"Welcome email sent to {clean_email}."
    elif "clerk_invitation" in sent_channels:
        status_label = "sent_via_clerk"
        detail = f"Clerk invitation email sent to {clean_email}."
    else:
        status_label = "manual_share_needed"
        detail = f"Shop bound to {clean_email}. Share {owner_login_url} (Owner) & {cashier_login_url} (Cashier)."
        if errors:
            detail += f" ({'; '.join(errors)})"

    return {
        "status": status_label,
        "detail": detail,
        "owner_login_url": owner_login_url,
        "cashier_login_url": cashier_login_url,
    }
