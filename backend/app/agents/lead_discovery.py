from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.entities import Business, BusinessContact, SalesPipeline, SearchHistory, User
from app.services.audit import log_activity
from app.services.dedup import (
    extract_domain,
    find_duplicate_business,
    is_valid_email,
    is_valid_phone,
    normalize_business_name,
    normalize_website_url,
)
from app.services.search_providers import (
    discover_demo_fixtures,
    discover_via_brave,
    discover_via_overpass,
    discover_via_serper,
)


class LeadDiscoveryAgent:
    """Agent 1: Permitted public business discovery, validation, and deduplication."""

    def run(
        self,
        db: Session,
        provider: str,
        country: str,
        state: str,
        city: str,
        industry: str,
        category: str = "",
        keywords: str = "",
        website_filter: str = "any",
        business_size: str = "any",
        limit: int = 15,
        auto_import: bool = True,
        actor: Optional[User] = None,
    ) -> Dict[str, Any]:
        error_msg = ""
        raw_results: List[Dict[str, Any]] = []

        try:
            if provider == "overpass":
                raw_results = discover_via_overpass(city, country, industry, category, limit)
            elif provider == "brave":
                raw_results = discover_via_brave(db, city, country, industry, keywords, limit)
            elif provider == "serper":
                raw_results = discover_via_serper(db, city, country, industry, keywords, limit)
            elif provider == "demo_fixtures":
                raw_results = discover_demo_fixtures(city, country, industry, limit)
            else:
                raise ValueError(f"Unsupported discovery provider: {provider}")
        except Exception as exc:
            error_msg = str(exc)

        filtered: List[Dict[str, Any]] = []
        for item in raw_results:
            has_web = bool(item.get("website_url"))
            if website_filter == "with_website" and not has_web:
                continue
            if website_filter == "without_website" and has_web:
                continue
            filtered.append(item)

        imported = 0
        duplicates = 0
        created_ids: List[str] = []

        if auto_import and filtered:
            for item in filtered:
                norm_url = normalize_website_url(item.get("website_url"))
                existing = find_duplicate_business(
                    db,
                    name=item["name"],
                    city=item.get("city") or city,
                    website_url=norm_url,
                    is_demo=bool(item.get("is_demo", False)),
                )
                if existing:
                    duplicates += 1
                    continue

                biz = Business(
                    name=item["name"][:255],
                    normalized_name=normalize_business_name(item["name"]),
                    domain=extract_domain(norm_url),
                    website_url=norm_url,
                    country=country,
                    state=state,
                    city=item.get("city") or city,
                    address=item.get("address") or "",
                    industry=item.get("industry") or industry,
                    category=item.get("category") or category,
                    business_size=business_size if business_size != "any" else "unknown",
                    description=item.get("description") or "",
                    source_provider=item.get("source_provider") or provider,
                    source_url=item.get("source_url") or "",
                    verification_status=item.get("verification_status") or "unverified",
                    tags=["DEMO DATA"] if item.get("is_demo") else [],
                    is_demo=bool(item.get("is_demo", False)),
                    created_by=actor.id if actor else None,
                )
                db.add(biz)
                db.flush()

                if item.get("phone") and is_valid_phone(item["phone"]):
                    db.add(
                        BusinessContact(
                            business_id=biz.id,
                            contact_type="phone",
                            contact_value=item["phone"].strip(),
                            is_primary=True,
                            source_url=biz.source_url,
                            verification_status="partially_verified",
                        )
                    )
                if item.get("email") and is_valid_email(item["email"]):
                    db.add(
                        BusinessContact(
                            business_id=biz.id,
                            contact_type="email",
                            contact_value=item["email"].strip().lower(),
                            is_primary=True,
                            source_url=biz.source_url,
                            verification_status="partially_verified",
                        )
                    )

                db.add(SalesPipeline(business_id=biz.id, stage="discovered", probability=10))
                created_ids.append(biz.id)
                imported += 1

            db.commit()

        history = SearchHistory(
            provider=provider,
            query_params={
                "country": country,
                "state": state,
                "city": city,
                "industry": industry,
                "category": category,
                "keywords": keywords,
                "website_filter": website_filter,
                "limit": limit,
            },
            total_found=len(filtered),
            total_imported=imported,
            total_duplicates=duplicates,
            status="failed" if error_msg else "completed",
            error_message=error_msg,
            created_by=actor.id if actor else None,
        )
        db.add(history)
        db.commit()

        if imported > 0:
            log_activity(
                db,
                action="discovery.imported",
                entity_type="search_history",
                entity_id=history.id,
                summary=f"Discovered {len(filtered)} businesses via {provider} ({imported} imported, {duplicates} duplicates skipped).",
                actor=actor,
            )

        return {
            "history_id": history.id,
            "provider": provider,
            "status": history.status,
            "error_message": error_msg,
            "total_found": len(filtered),
            "total_imported": imported,
            "total_duplicates": duplicates,
            "created_business_ids": created_ids,
            "results": filtered,
        }
