from __future__ import annotations

from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.optivra_catalog import OPTIVRA_SERVICE_MAP
from app.models.entities import Business, BusinessWebsite, ResearchReport, ServiceRecommendation


class ServiceRecommendationAgent:
    """
    Agent 4: Recommends ONLY genuinely relevant Optivra services (typically 2-4),
    ranked by verified business signals and industry context.
    """

    def _score_candidates(
        self,
        business: Business,
        site: Optional[BusinessWebsite],
        report: ResearchReport,
    ) -> List[Dict]:
        ind = f"{business.industry} {business.category} {business.description}".lower()
        caps = (site.capabilities or {}) if site else {}
        recs: List[Dict] = []

        def add(key: str, reason: str, benefit: str, approach: str, evidence: str, priority: int, confidence: int):
            svc = OPTIVRA_SERVICE_MAP.get(key)
            if not svc:
                return
            if any(r["service_key"] == key for r in recs):
                return
            recs.append(
                {
                    "service_key": key,
                    "service_name": svc["name"],
                    "relevance_reason": reason,
                    "expected_benefits": benefit,
                    "suggested_approach": approach,
                    "supporting_evidence": evidence,
                    "priority_score": max(10, min(98, priority)),
                    "confidence_score": max(20, min(95, confidence)),
                }
            )

        # Website signals
        if not business.website_url:
            add(
                "website_development",
                "No official website URL is on record; verify first and propose a focused website if they rely solely on directories or social media.",
                "Owned search presence, clear service positioning, and structured enquiry capture.",
                "Start by asking whether they currently maintain a website under another domain before pitching a build.",
                "website_url field empty in discovered profile (status: unknown).",
                78,
                55,
            )
        elif site and site.crawl_status in ("success", "partial"):
            if site.is_https is False or site.has_viewport_meta is False or (site.load_time_ms or 0) > 2800:
                issues = []
                if site.is_https is False:
                    issues.append("non-HTTPS HTTP scheme")
                if site.has_viewport_meta is False:
                    issues.append("missing viewport meta tag")
                if (site.load_time_ms or 0) > 2800:
                    issues.append(f"{site.load_time_ms} ms initial response")
                add(
                    "website_redesign",
                    f"Observed technical usability friction ({', '.join(issues)}).",
                    "Higher mobile usability, stronger trust signals, and faster enquiry conversion.",
                    "Share 2 specific observations rather than a generic redesign pitch.",
                    f"Verified on {site.url}",
                    86,
                    85,
                )

        # Industry-specific high-relevance recommendations (never blanket-pitching all 17)
        if any(k in ind for k in ["restaurant", "cafe", "bakery", "dining", "food"]):
            add(
                "whatsapp_automation",
                "Restaurants handle frequent table bookings, menu questions, and repeat direct orders via phone and chat.",
                "Faster response times and higher direct order/reservation share without manual replying.",
                "Ask how they currently handle weekend reservations and direct customer enquiries.",
                f"Industry classified as {business.industry or 'hospitality/dining'}; WhatsApp widget status: {caps.get('whatsapp_link', 'unknown')}.",
                80,
                72,
            )
            if caps.get("online_ordering") != "detected":
                add(
                    "web_applications",
                    "A direct digital menu/ordering or reservation web flow can reduce reliance on third-party commission channels.",
                    "Direct customer data ownership and improved repeat margins.",
                    "Validate share of aggregator vs. direct orders on discovery call.",
                    f"Online ordering signal on inspected pages: {caps.get('online_ordering', 'unknown')}.",
                    72,
                    60,
                )
        elif any(k in ind for k in ["dental", "clinic", "hospital", "doctor", "healthcare", "medical"]):
            if caps.get("online_booking") != "detected":
                add(
                    "web_applications",
                    "Clinics benefit from structured appointment scheduling and patient enquiry capture.",
                    "Lower front-desk call load and reduced scheduling drop-offs.",
                    "Ask how patients currently book and confirm appointments.",
                    f"Online booking status on inspected pages: {caps.get('online_booking', 'unknown')}.",
                    84,
                    68,
                )
            add(
                "whatsapp_automation",
                "Automated appointment reminders and FAQ replies fit high-trust local healthcare practices.",
                "Fewer no-shows and faster patient follow-up.",
                "Frame around reducing front-desk repetition rather than replacing staff.",
                f"Healthcare vertical ({business.industry}).",
                82,
                74,
            )
        elif any(k in ind for k in ["hotel", "resort", "lodge", "guest house", "homestay", "hospitality"]):
            if caps.get("online_booking") != "detected":
                add(
                    "web_applications",
                    "Direct room enquiry/booking capability lowers OTA commission leakage.",
                    "Higher direct booking margin and instant availability enquiries.",
                    "Ask what share of bookings come directly vs. through OTAs.",
                    f"Online booking status: {caps.get('online_booking', 'unknown')}.",
                    88,
                    70,
                )
            add(
                "ai_chatbots",
                "Hotels receive repetitive guest questions (check-in times, tariff, location, amenities) around the clock.",
                "Instant 24/7 guest enquiry response and lead capture.",
                "Propose a narrowly scoped FAQ & room-enquiry assistant tied to verified tariff details.",
                f"Live chat widget status: {caps.get('live_chat', 'unknown')}.",
                70,
                62,
            )
        elif any(k in ind for k in ["real estate", "property", "broker", "builder", "developer"]):
            add(
                "crm_development",
                "Real estate sales teams manage multi-week follow-ups across listings, site visits, and brokers.",
                "Zero dropped leads, clear agent ownership, and pipeline visibility.",
                "Ask how enquiries from portals and calls are tracked today.",
                f"High-ticket enquiry vertical ({business.industry}).",
                89,
                78,
            )
            add(
                "whatsapp_automation",
                "Instant brochure sharing and site-visit scheduling on WhatsApp match Indian property buyer behavior.",
                "Faster speed-to-lead after portal or ad enquiries.",
                "Offer a small pilot for one active project listing.",
                f"WhatsApp signal: {caps.get('whatsapp_link', 'unknown')}.",
                81,
                72,
            )
        elif any(k in ind for k in ["manufactur", "factory", "industrial", "logistics", "warehouse", "wholesale", "distributor"]):
            add(
                "erp_solutions",
                "Manufacturing and distribution firms often outgrow disconnected inventory, billing, and dispatch spreadsheets.",
                "Real-time stock, production, and order tracking across teams.",
                "Map their current quote-to-dispatch workflow before scoping any ERP modules.",
                f"Operations-heavy industry ({business.industry}).",
                85,
                66,
            )
            add(
                "business_analytics",
                "Consolidating production, distributor sales, and receivables gives leadership faster operational visibility.",
                "Earlier visibility into delays, stockouts, and margin leakage.",
                "Suggest starting with one executive dashboard before wider integration.",
                f"B2B operations vertical ({business.industry}).",
                76,
                64,
            )
        else:
            if caps.get("contact_form") == "detected":
                add(
                    "workflow_automation",
                    "Website already collects enquiries; automating routing, CRM entry, and follow-up avoids manual leakage.",
                    "Faster lead response times and consistent follow-through.",
                    "Ask where website enquiry form submissions land today and who follows up.",
                    "Contact form detected on inspected page(s).",
                    76,
                    75,
                )
            add(
                "whatsapp_automation",
                "Structured WhatsApp communication is commonly used across Indian SMBs for fast enquiry handling.",
                "Consistent replies and trackable follow-up history.",
                "Check if WhatsApp Business is already active before proposing automation.",
                f"WhatsApp widget status: {caps.get('whatsapp_link', 'unknown')}.",
                68,
                58,
            )

        recs.sort(key=lambda x: x["priority_score"], reverse=True)
        return recs[:4]

    def run(
        self,
        db: Session,
        business: Business,
        site: Optional[BusinessWebsite],
        report: ResearchReport,
    ) -> List[ServiceRecommendation]:
        # Replace previous recommendations for this business to keep rankings fresh
        db.query(ServiceRecommendation).filter(ServiceRecommendation.business_id == business.id).delete()
        candidates = self._score_candidates(business, site, report)
        saved: List[ServiceRecommendation] = []
        for idx, item in enumerate(candidates, start=1):
            rec = ServiceRecommendation(
                business_id=business.id,
                report_id=report.id,
                service_key=item["service_key"],
                service_name=item["service_name"],
                rank=idx,
                relevance_reason=item["relevance_reason"],
                expected_benefits=item["expected_benefits"],
                suggested_approach=item["suggested_approach"],
                supporting_evidence=item["supporting_evidence"],
                priority_score=item["priority_score"],
                confidence_score=item["confidence_score"],
            )
            db.add(rec)
            saved.append(rec)
        db.commit()
        for r in saved:
            db.refresh(r)
        return saved
