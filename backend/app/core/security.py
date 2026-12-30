from __future__ import annotations

import base64
import hashlib
import ipaddress
import json
import socket
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from urllib.parse import urlparse

import bcrypt
from cryptography.fernet import Fernet, InvalidToken
from jose import JWTError, jwt

from app.core.config import get_settings

settings = get_settings()

ROLE_HIERARCHY: Dict[str, int] = {
    "intern": 1,
    "sales_rep": 2,
    "bd_executive": 3,
    "admin": 4,
}


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(subject: str, role: str, email: str, expires_minutes: Optional[int] = None) -> str:
    expire_delta = timedelta(minutes=expires_minutes or settings.jwt_expire_minutes)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": subject,
        "role": role,
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int((now + expire_delta).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        return jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except JWTError:
        return None


def _get_fernet() -> Fernet:
    raw = settings.credentials_encryption_key.strip()
    if raw:
        try:
            return Fernet(raw.encode("utf-8"))
        except Exception:
            pass
    # Deterministic dev key derived from jwt_secret_key so dev restarts decrypt cleanly.
    derived = base64.urlsafe_b64encode(hashlib.sha256(settings.jwt_secret_key.encode("utf-8")).digest())
    return Fernet(derived)


def encrypt_secrets(data: Dict[str, Any]) -> str:
    if not data:
        return ""
    payload = json.dumps(data).encode("utf-8")
    return _get_fernet().encrypt(payload).decode("utf-8")


def decrypt_secrets(token: str) -> Dict[str, Any]:
    if not token:
        return {}
    try:
        raw = _get_fernet().decrypt(token.encode("utf-8"))
        parsed = json.loads(raw.decode("utf-8"))
        return parsed if isinstance(parsed, dict) else {}
    except (InvalidToken, ValueError, TypeError):
        return {}


def mask_secret(value: str) -> str:
    if not value:
        return ""
    if len(value) <= 4:
        return "••••"
    return f"••••••••{value[-4:]}"


def validate_safe_public_url(url: str) -> str:
    """SSRF guard: allows only http/https URLs resolving to public routable IPs."""
    candidate = (url or "").strip()
    if not candidate:
        raise ValueError("URL is empty")
    if not candidate.startswith(("http://", "https://")):
        candidate = f"https://{candidate}"

    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only HTTP and HTTPS URLs are permitted")
    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise ValueError("URL hostname is missing")
    if hostname in ("localhost", "127.0.0.1", "::1", "0.0.0.0") or hostname.endswith((".local", ".internal")):
        raise ValueError("Local or internal hostnames are blocked for security")

    # Reject literal private/reserved IPs
    try:
        ip = ipaddress.ip_address(hostname)
        if not ip.is_global:
            raise ValueError(f"Non-public IP address blocked: {hostname}")
        return candidate
    except ValueError as exc:
        if "blocked" in str(exc):
            raise

    # Resolve DNS and ensure every address is globally routable
    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise ValueError(f"Hostname could not be resolved: {hostname}") from exc

    for info in infos:
        ip_str = info[4][0]
        ip = ipaddress.ip_address(ip_str)
        if (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
            or ip.is_unspecified
        ):
            raise ValueError(f"Target resolves to non-public IP range ({ip_str})")

    return candidate
