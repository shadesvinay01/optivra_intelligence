from __future__ import annotations

import re
import time
from typing import Any, Dict, List, Set, Tuple
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

from app.core.config import get_settings
from app.core.security import validate_safe_public_url

settings = get_settings()

PRIORITY_PAGE_KEYWORDS = [
    ("about", ["about", "who-we-are", "company", "story"]),
    ("services", ["service", "solutions", "treatment", "specialit", "what-we-do"]),
    ("products", ["product", "menu", "shop", "catalog", "store", "rooms"]),
    ("booking", ["book", "appointment", "reserv", "schedule", "consult"]),
    ("pricing", ["pricing", "price", "plans", "tariff", "rates"]),
    ("contact", ["contact", "reach", "location", "branch", "enquiry", "inquiry"]),
]

EMAIL_EXTRACT_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
PHONE_EXTRACT_RE = re.compile(r"(?:\+91[\s\-]?|0)?[6-9]\d{4}[\s\-]?\d{5}")


def _detect_tech_signals(html: str) -> List[str]:
    lower = html.lower()
    signals = []
    checks = [
        ("WordPress", ["wp-content", "wp-includes"]),
        ("Shopify", ["cdn.shopify.com", "shopify-section"]),
        ("Wix", ["static.wixstatic.com", "wix.com"]),
        ("Webflow", ["webflow.com", "w-nav"]),
        ("Next.js", ["__next_data__", "_next/static"]),
        ("React", ["react-dom", "data-reactroot"]),
        ("Google Analytics / Tag Manager", ["googletagmanager.com", "gtag(", "google-analytics.com"]),
        ("Meta Pixel", ["connect.facebook.net", "fbq("]),
        ("WhatsApp Widget", ["wa.me/", "api.whatsapp.com", "whatsapp"]),
        ("Razorpay / Payment Gateway", ["razorpay.com", "stripe.com", "payu"]),
        ("Live Chat Widget", ["tawk.to", "intercom", "crisp.chat", "zoho.com/salesiq", "hubspot"]),
    ]
    for label, markers in checks:
        if any(marker in lower for marker in markers):
            signals.append(label)
    return signals


def _classify_page_url(url: str, anchor_text: str) -> str:
    combined = f"{urlparse(url).path} {anchor_text}".lower()
    for page_type, keywords in PRIORITY_PAGE_KEYWORDS:
        if any(kw in combined for kw in keywords):
            return page_type
    return "other"


def _fetch_html_safely(client: httpx.Client, url: str) -> Tuple[str, int, int, str]:
    """Returns (html, status_code, load_time_ms, final_url)."""
    safe_url = validate_safe_public_url(url)
    start = time.monotonic()
    with client.stream("GET", safe_url, follow_redirects=True) as resp:
        # Validate final redirect target against SSRF
        validate_safe_public_url(str(resp.url))
        chunks: List[bytes] = []
        total = 0
        for chunk in resp.iter_bytes():
            total += len(chunk)
            if total > settings.crawler_max_bytes:
                break
            chunks.append(chunk)
        elapsed_ms = int((time.monotonic() - start) * 1000)
        content_type = (resp.headers.get("content-type") or "").lower()
        if "text/html" not in content_type and "application/xhtml" not in content_type:
            return "", resp.status_code, elapsed_ms, str(resp.url)
        html = b"".join(chunks).decode(resp.encoding or "utf-8", errors="ignore")
        return html, resp.status_code, elapsed_ms, str(resp.url)


def crawl_business_website(url: str, max_pages: int = 5) -> Dict[str, Any]:
    """
    SSRF-protected multi-page crawler.
    Distinguishes verified HTML observations from unknown/unobserved features.
    """
    max_pages = max(1, min(max_pages, settings.crawler_max_pages))
    result: Dict[str, Any] = {
        "url": url,
        "crawl_status": "failed",
        "crawl_error": "",
        "http_status": None,
        "title": "",
        "meta_description": "",
        "is_https": None,
        "has_viewport_meta": None,
        "load_time_ms": None,
        "page_count_crawled": 0,
        "pages_snapshot": [],
        "tech_signals": [],
        "capabilities": {
            "online_ordering": "unknown",
            "online_booking": "unknown",
            "contact_form": "unknown",
            "whatsapp_link": "unknown",
            "live_chat": "unknown",
            "pricing_page": "unknown",
        },
        "discovered_emails": [],
        "discovered_phones": [],
    }

    try:
        start_url = validate_safe_public_url(url)
    except ValueError as exc:
        result["crawl_status"] = "blocked"
        result["crawl_error"] = str(exc)
        return result

    parsed_root = urlparse(start_url)
    root_host = (parsed_root.hostname or "").lower()
    result["is_https"] = parsed_root.scheme == "https"

    headers = {
        "User-Agent": "OptivraIntelligenceBot/1.0 (+https://optivra.in; public-business-research)",
        "Accept": "text/html,application/xhtml+xml",
    }

    tech_set: Set[str] = set()
    emails_found: Set[str] = set()
    phones_found: Set[str] = set()
    visited: Set[str] = set()

    try:
        with httpx.Client(timeout=settings.crawler_timeout_seconds, headers=headers, max_redirects=4) as client:
            home_html, status, elapsed_ms, final_url = _fetch_html_safely(client, start_url)
            result["http_status"] = status
            result["load_time_ms"] = elapsed_ms
            result["url"] = final_url
            result["is_https"] = urlparse(final_url).scheme == "https"

            if not home_html:
                result["crawl_status"] = "partial"
                result["crawl_error"] = f"Homepage returned HTTP {status} with non-HTML or empty content."
                return result

            visited.add(final_url.rstrip("/"))
            soup = BeautifulSoup(home_html, "html.parser")
            result["title"] = (soup.title.string or "").strip()[:480] if soup.title and soup.title.string else ""
            meta_desc = soup.find("meta", attrs={"name": re.compile("^description$", re.I)})
            if meta_desc and meta_desc.get("content"):
                result["meta_description"] = str(meta_desc.get("content")).strip()[:600]
            result["has_viewport_meta"] = bool(soup.find("meta", attrs={"name": re.compile("^viewport$", re.I)}))

            # Collect candidate internal pages (about/services/products/booking/pricing/contact)
            candidates: List[Tuple[str, str]] = []
            seen_cand: Set[str] = set()
            for a_tag in soup.find_all("a", href=True):
                href = urljoin(final_url, a_tag["href"].strip())
                p = urlparse(href)
                if p.scheme not in ("http", "https"):
                    continue
                if (p.hostname or "").lower() != root_host:
                    continue
                normalized = f"{p.scheme}://{p.netloc}{p.path}".rstrip("/")
                if normalized in visited or normalized in seen_cand:
                    continue
                page_type = _classify_page_url(normalized, a_tag.get_text(" ", strip=True))
                if page_type != "other":
                    seen_cand.add(normalized)
                    candidates.append((page_type, normalized))

            # Process homepage first, then prioritized internal pages
            to_inspect: List[Tuple[str, str, str, int, int]] = [("homepage", final_url, home_html, status, elapsed_ms)]
            for page_type, cand_url in candidates:
                if len(to_inspect) >= max_pages:
                    break
                try:
                    p_html, p_status, p_ms, p_final = _fetch_html_safely(client, cand_url)
                    if p_html and p_status < 400:
                        visited.add(p_final.rstrip("/"))
                        to_inspect.append((page_type, p_final, p_html, p_status, p_ms))
                except Exception:
                    continue

            all_text_lower_parts: List[str] = []
            for page_type, page_url, p_html, p_status, p_ms in to_inspect:
                p_soup = BeautifulSoup(p_html, "html.parser")
                for tag in p_soup(["script", "style", "noscript"]):
                    tag.decompose()
                visible_text = re.sub(r"\s+", " ", p_soup.get_text(" ", strip=True))
                excerpt = visible_text[:1400]
                all_text_lower_parts.append(visible_text.lower())

                headings = [h.get_text(" ", strip=True)[:120] for h in p_soup.find_all(["h1", "h2"])[:8]]
                has_form = bool(p_soup.find("form"))
                if has_form:
                    result["capabilities"]["contact_form"] = "detected"
                if page_type == "pricing":
                    result["capabilities"]["pricing_page"] = "detected"

                for sig in _detect_tech_signals(p_html):
                    tech_set.add(sig)
                for e in EMAIL_EXTRACT_RE.findall(p_html):
                    if not e.lower().endswith((".png", ".jpg", ".jpeg", ".svg", ".webp", ".gif")):
                        emails_found.add(e.lower())
                for ph in PHONE_EXTRACT_RE.findall(visible_text):
                    phones_found.add(ph.strip())

                result["pages_snapshot"].append(
                    {
                        "page_type": page_type,
                        "url": page_url,
                        "status": p_status,
                        "load_time_ms": p_ms,
                        "title": (p_soup.title.string or "").strip()[:200] if p_soup.title and p_soup.title.string else "",
                        "headings": headings,
                        "has_form": has_form,
                        "excerpt": excerpt,
                    }
                )

            combined_lower = " ".join(all_text_lower_parts)
            if any(k in combined_lower for k in ["add to cart", "order online", "checkout", "shop now", "buy now"]):
                result["capabilities"]["online_ordering"] = "detected"
            if any(k in combined_lower for k in ["book appointment", "book now", "reserve a table", "book online", "schedule a call", "calendly"]):
                result["capabilities"]["online_booking"] = "detected"
            if "WhatsApp Widget" in tech_set:
                result["capabilities"]["whatsapp_link"] = "detected"
            if "Live Chat Widget" in tech_set:
                result["capabilities"]["live_chat"] = "detected"

            result["tech_signals"] = sorted(tech_set)
            result["discovered_emails"] = sorted(emails_found)[:10]
            result["discovered_phones"] = sorted(phones_found)[:10]
            result["page_count_crawled"] = len(result["pages_snapshot"])
            result["crawl_status"] = "success" if len(to_inspect) >= 1 else "partial"
            return result

    except Exception as exc:
        result["crawl_status"] = "failed"
        result["crawl_error"] = f"{type(exc).__name__}: {exc}"
        return result
