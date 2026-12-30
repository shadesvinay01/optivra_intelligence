from __future__ import annotations

import re
from typing import Optional
from urllib.parse import urlparse

from sqlalchemy.orm import Session

from app.models.entities import Business

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
PHONE_RE = re.compile(r"^\+?[0-9][0-9\s\-()]{6,20}$")


def normalize_business_name(name: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (name or "").lower())
    cleaned = re.sub(r"\b(pvt|private|ltd|limited|llp|inc|co|company|the)\b", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_domain(url: Optional[str]) -> Optional[str]:
    if not url:
        return None
    candidate = url.strip()
    if not candidate:
        return None
    if not candidate.startswith(("http://", "https://")):
        candidate = f"https://{candidate}"
    try:
        parsed = urlparse(candidate)
        host = (parsed.hostname or "").lower().strip()
        if host.startswith("www."):
            host = host[4:]
        return host or None
    except Exception:
        return None


def normalize_website_url(url: Optional[str]) -> Optional[str]:
    if not url:
        return None
    candidate = url.strip()
    if not candidate:
        return None
    if not candidate.startswith(("http://", "https://")):
        candidate = f"https://{candidate}"
    parsed = urlparse(candidate)
    if not parsed.hostname:
        return None
    return f"{parsed.scheme}://{parsed.netloc}{parsed.path}".rstrip("/")


def is_valid_email(value: str) -> bool:
    return bool(EMAIL_RE.match((value or "").strip()))


def is_valid_phone(value: str) -> bool:
    return bool(PHONE_RE.match((value or "").strip()))


def find_duplicate_business(
    db: Session,
    name: str,
    city: str = "",
    website_url: Optional[str] = None,
    is_demo: bool = False,
) -> Optional[Business]:
    domain = extract_domain(website_url)
    if domain:
        by_domain = (
            db.query(Business)
            .filter(Business.domain == domain, Business.is_demo == is_demo)
            .first()
        )
        if by_domain:
            return by_domain

    norm = normalize_business_name(name)
    if not norm:
        return None
    query = db.query(Business).filter(
        Business.normalized_name == norm,
        Business.is_demo == is_demo,
    )
    if city.strip():
        query = query.filter(Business.city.ilike(city.strip()))
    return query.first()
