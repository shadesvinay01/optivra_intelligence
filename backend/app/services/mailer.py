from __future__ import annotations

import smtplib
import ssl
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any, Dict, Tuple

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decrypt_secrets
from app.models.entities import EmailEvent, Integration, SuppressionEntry

settings = get_settings()


def load_smtp_config(db: Session) -> Dict[str, Any]:
    row = db.query(Integration).filter(Integration.provider_key == "smtp").first()
    cfg = {
        "host": settings.smtp_host,
        "port": settings.smtp_port,
        "username": settings.smtp_username,
        "password": settings.smtp_password,
        "from_name": settings.smtp_from_name,
        "from_email": settings.smtp_from_email,
        "use_tls": settings.smtp_use_tls,
        "daily_limit": settings.smtp_daily_limit,
        "is_enabled": bool(settings.smtp_host and settings.smtp_from_email),
    }
    if row:
        pub = row.public_config or {}
        sec = decrypt_secrets(row.encrypted_secrets)
        cfg["host"] = str(pub.get("host") or cfg["host"])
        cfg["port"] = int(pub.get("port") or cfg["port"] or 587)
        cfg["from_name"] = str(pub.get("from_name") or cfg["from_name"])
        cfg["from_email"] = str(pub.get("from_email") or cfg["from_email"])
        cfg["use_tls"] = bool(pub.get("use_tls", cfg["use_tls"]))
        cfg["daily_limit"] = int(pub.get("daily_limit") or cfg["daily_limit"] or 50)
        cfg["username"] = str(sec.get("username") or cfg["username"])
        cfg["password"] = str(sec.get("password") or cfg["password"])
        cfg["is_enabled"] = bool(row.is_enabled)
    return cfg


def count_sent_today(db: Session) -> int:
    start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return (
        db.query(EmailEvent)
        .filter(
            EmailEvent.event_type.in_(["sent", "delivered"]),
            EmailEvent.is_test_mode == False,  # noqa: E712
            EmailEvent.occurred_at >= start_of_day,
        )
        .count()
    )


def is_email_suppressed(db: Session, email: str) -> Tuple[bool, str]:
    normalized = (email or "").strip().lower()
    if not normalized:
        return True, "Missing recipient email address."
    entry = db.query(SuppressionEntry).filter(SuppressionEntry.email == normalized).first()
    if entry:
        return True, f"Suppressed ({entry.reason})."
    recent_block = (
        db.query(EmailEvent)
        .filter(
            EmailEvent.recipient_email == normalized,
            EmailEvent.event_type.in_(["unsubscribed", "bounced"]),
        )
        .first()
    )
    if recent_block:
        return True, f"Previously {recent_block.event_type}."
    return False, ""


def send_smtp_email(
    db: Session,
    recipient_email: str,
    subject: str,
    body: str,
    dry_run: bool = False,
) -> Tuple[bool, str, bool]:
    """
    Returns (success, detail_or_message_id, is_test_mode).
    Always enforces suppression list and daily sending limits.
    """
    suppressed, reason = is_email_suppressed(db, recipient_email)
    if suppressed:
        return False, f"Blocked by suppression guard: {reason}", False

    cfg = load_smtp_config(db)
    sent_today = count_sent_today(db)
    if not dry_run and sent_today >= cfg["daily_limit"]:
        return False, f"Daily sending limit reached ({sent_today}/{cfg['daily_limit']}).", False

    if dry_run:
        return True, "Local test mode (dry run): message validated and logged without sending externally.", True

    if not cfg["is_enabled"] or not cfg["host"] or not cfg["from_email"]:
        return False, "SMTP is not configured. Configure host, credentials, and sender email in Integrations.", False

    msg = EmailMessage()
    msg["From"] = f"{cfg['from_name']} <{cfg['from_email']}>"
    msg["To"] = recipient_email
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        context = ssl.create_default_context()
        if cfg["port"] == 465:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], context=context, timeout=15) as server:
                if cfg["username"] and cfg["password"]:
                    server.login(cfg["username"], cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as server:
                server.ehlo()
                if cfg["use_tls"]:
                    server.starttls(context=context)
                    server.ehlo()
                if cfg["username"] and cfg["password"]:
                    server.login(cfg["username"], cfg["password"])
                server.send_message(msg)
        return True, f"smtp-{int(datetime.now(timezone.utc).timestamp())}", False
    except Exception as exc:
        return False, f"SMTP send failed: {exc}", False


def test_smtp_connection(db: Session) -> Tuple[bool, str]:
    cfg = load_smtp_config(db)
    if not cfg["host"] or not cfg["from_email"]:
        return False, "SMTP host and sender email are required."
    try:
        context = ssl.create_default_context()
        if cfg["port"] == 465:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], context=context, timeout=10) as server:
                if cfg["username"] and cfg["password"]:
                    server.login(cfg["username"], cfg["password"])
                server.noop()
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=10) as server:
                server.ehlo()
                if cfg["use_tls"]:
                    server.starttls(context=context)
                    server.ehlo()
                if cfg["username"] and cfg["password"]:
                    server.login(cfg["username"], cfg["password"])
                server.noop()
        return True, f"Connected and authenticated with {cfg['host']}:{cfg['port']}."
    except Exception as exc:
        return False, f"Connection test failed: {exc}"
