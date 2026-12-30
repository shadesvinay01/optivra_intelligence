from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.agents.outreach_writing import OutreachWritingAgent
from app.models.entities import Business, ResearchReport, ServiceRecommendation


class SalesAssistantAgent:
    """Agent 6: Prepares live call briefs and checks follow-up eligibility."""

    def build_call_brief(
        self,
        db: Session,
        business: Business,
    ) -> Dict[str, Any]:
        report: Optional[ResearchReport] = (
            db.query(ResearchReport)
            .filter(ResearchReport.business_id == business.id)
            .order_by(ResearchReport.created_at.desc())
            .first()
        )
        recs: List[ServiceRecommendation] = (
            db.query(ServiceRecommendation)
            .filter(ServiceRecommendation.business_id == business.id)
            .order_by(ServiceRecommendation.rank.asc())
            .all()
        )
        phones = [c.contact_value for c in business.contacts if c.contact_type == "phone"]
        writer = OutreachWritingAgent()
        ctx = writer._context(business, report, recs)
        _, script = writer._deterministic_draft("call_script", ctx, "Optivra Team")
        _, questions = writer._deterministic_draft("discovery_questions", ctx, "Optivra Team")
        _, objections = writer._deterministic_draft("objection_handling", ctx, "Optivra Team")

        return {
            "business_id": business.id,
            "business_name": business.name,
            "phone_numbers": phones,
            "website_url": business.website_url,
            "city": business.city,
            "industry": business.industry,
            "overview": report.business_overview if report else (business.description or f"{business.name} in {business.city}"),
            "research_summary": report.consultant_summary if report else "Research report not yet generated for this business.",
            "recommended_services": [
                {
                    "service_name": r.service_name,
                    "relevance_reason": r.relevance_reason,
                    "priority_score": r.priority_score,
                }
                for r in recs
            ],
            "opening_statement": f"Hi, this is [Your Name] calling from Optivra. Do you have two minutes to see if this is relevant for {business.name}?",
            "personalized_pitch": script,
            "discovery_questions": questions,
            "objection_handling": objections,
            "closing_statement": f"If useful, we can schedule a brief 15-minute call to map what makes sense for {business.name}. Does later this week work?",
            "next_action": "Log call outcome and schedule a follow-up date only if appropriate.",
            "is_demo": business.is_demo,
        }
