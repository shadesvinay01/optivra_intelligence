from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.entities import Business, BusinessContact, BusinessWebsite
from app.services.crawler import crawl_business_website
from app.services.dedup import is_valid_email, is_valid_phone


class WebsiteResearchAgent:
    """Agent 2: Inspects publicly accessible business pages using SSRF-safe crawling."""

    def run(
        self,
        db: Session,
        business: Business,
        url_override: Optional[str] = None,
        max_pages: int = 5,
    ) -> BusinessWebsite:
        target_url = (url_override or business.website_url or "").strip()
        if not target_url:
            site = BusinessWebsite(
                business_id=business.id,
                url="",
                crawl_status="skipped" if False else "partial",
                crawl_error="No official website URL is recorded for this business. Treated as unknown / not on file.",
                crawled_at=datetime.now(timezone.utc),
            )
            db.add(site)
            db.commit()
            db.refresh(site)
            return site

        crawl = crawl_business_website(target_url, max_pages=max_pages)
        site = BusinessWebsite(
            business_id=business.id,
            url=crawl["url"],
            http_status=crawl["http_status"],
            title=crawl["title"],
            meta_description=crawl["meta_description"],
            is_https=crawl["is_https"],
            has_viewport_meta=crawl["has_viewport_meta"],
            load_time_ms=crawl["load_time_ms"],
            page_count_crawled=crawl["page_count_crawled"],
            pages_snapshot=crawl["pages_snapshot"],
            tech_signals=crawl["tech_signals"],
            capabilities=crawl["capabilities"],
            crawl_status=crawl["crawl_status"],
            crawl_error=crawl["crawl_error"],
            crawled_at=datetime.now(timezone.utc),
        )
        db.add(site)

        # Save verified public contacts discovered on crawled pages without duplicating
        existing_pairs = {(c.contact_type, c.contact_value.lower()) for c in business.contacts}
        for email in crawl.get("discovered_emails", []):
            if is_valid_email(email) and ("email", email.lower()) not in existing_pairs:
                db.add(
                    BusinessContact(
                        business_id=business.id,
                        contact_type="email",
                        contact_value=email.lower(),
                        source_url=crawl["url"],
                        verification_status="verified",
                        verified_at=datetime.now(timezone.utc),
                    )
                )
                existing_pairs.add(("email", email.lower()))

        for phone in crawl.get("discovered_phones", []):
            if is_valid_phone(phone) and ("phone", phone.lower()) not in existing_pairs:
                db.add(
                    BusinessContact(
                        business_id=business.id,
                        contact_type="phone",
                        contact_value=phone,
                        source_url=crawl["url"],
                        verification_status="partially_verified",
                    )
                )
                existing_pairs.add(("phone", phone.lower()))

        db.commit()
        db.refresh(site)
        return site
