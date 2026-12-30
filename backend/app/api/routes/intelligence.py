from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.agents.business_intelligence import BusinessIntelligenceAgent
from app.agents.outreach_writing import OutreachWritingAgent
from app.agents.service_recommendation import ServiceRecommendationAgent
from app.agents.website_research import WebsiteResearchAgent
from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.entities import (
    Business,
    OutreachMessage,
    ResearchReport,
    ServiceRecommendation,
    User,
)
from app.schemas.api import GenerateOutreachRequest, OutreachUpdateRequest, RunResearchRequest
from app.services.audit import log_activity

router = APIRouter(tags=["Research, Opportunities & Outreach"])


@router.post("/research/run")
def run_research_pipeline(
    body: RunResearchRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    business = (
        db.query(Business)
        .options(joinedload(Business.contacts), joinedload(Business.pipeline_item))
        .filter(Business.id == body.business_id)
        .first()
    )
    if not business:
        raise HTTPException(status_code=404, detail="Business not found.")

    site_agent = WebsiteResearchAgent()
    site = site_agent.run(db, business, url_override=body.url_override, max_pages=body.max_pages)

    bi_agent = BusinessIntelligenceAgent()
    report = bi_agent.run(db, business, site, actor=user, force_provider=body.force_provider)

    rec_agent = ServiceRecommendationAgent()
    recs = rec_agent.run(db, business, site, report)

    log_activity(
        db,
        action="research.completed",
        entity_type="research_report",
        entity_id=report.id,
        business_id=business.id,
        summary=f"Completed website & opportunity research for '{business.name}' ({len(recs)} service recommendations).",
        actor=user,
    )

    return {
        "report_id": report.id,
        "business_id": business.id,
        "crawl_status": site.crawl_status,
        "crawl_error": site.crawl_error,
        "provider_used": report.provider_used,
        "priority_score": report.priority_score,
        "confidence_score": report.confidence_score,
        "recommendations_count": len(recs),
    }


@router.get("/research/reports")
def list_research_reports(
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    rows = (
        db.query(ResearchReport)
        .options(joinedload(ResearchReport.business), joinedload(ResearchReport.evidence_items))
        .order_by(ResearchReport.created_at.desc())
        .limit(100)
        .all()
    )
    if not include_demo:
        rows = [r for r in rows if r.business and not r.business.is_demo]
    return {
        "reports": [
            {
                "id": r.id,
                "business_id": r.business_id,
                "business_name": r.business.name if r.business else "Unknown",
                "city": r.business.city if r.business else "",
                "industry": r.business.industry if r.business else "",
                "is_demo": r.business.is_demo if r.business else False,
                "provider_used": r.provider_used,
                "model_used": r.model_used,
                "website_quality_score": r.website_quality_score,
                "priority_score": r.priority_score,
                "confidence_score": r.confidence_score,
                "consultant_summary": r.consultant_summary,
                "status": r.status,
                "evidence_count": len(r.evidence_items),
                "created_at": r.created_at,
            }
            for r in rows
        ]
    }


@router.get("/opportunities")
def list_opportunities(
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    rows = (
        db.query(ServiceRecommendation)
        .options(joinedload(ServiceRecommendation.business))
        .order_by(ServiceRecommendation.priority_score.desc())
        .limit(200)
        .all()
    )
    if not include_demo:
        rows = [r for r in rows if r.business and not r.business.is_demo]
    return {
        "opportunities": [
            {
                "id": r.id,
                "business_id": r.business_id,
                "business_name": r.business.name if r.business else "Unknown",
                "city": r.business.city if r.business else "",
                "industry": r.business.industry if r.business else "",
                "is_demo": r.business.is_demo if r.business else False,
                "service_key": r.service_key,
                "service_name": r.service_name,
                "rank": r.rank,
                "relevance_reason": r.relevance_reason,
                "expected_benefits": r.expected_benefits,
                "suggested_approach": r.suggested_approach,
                "supporting_evidence": r.supporting_evidence,
                "priority_score": r.priority_score,
                "confidence_score": r.confidence_score,
                "created_at": r.created_at,
            }
            for r in rows
        ]
    }


@router.post("/outreach/generate")
def generate_outreach(
    body: GenerateOutreachRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    business = db.query(Business).filter(Business.id == body.business_id).first()
    if not business:
        raise HTTPException(status_code=404, detail="Business not found.")
    report = (
        db.query(ResearchReport)
        .filter(ResearchReport.business_id == business.id)
        .order_by(ResearchReport.created_at.desc())
        .first()
    )
    recs = (
        db.query(ServiceRecommendation)
        .filter(ServiceRecommendation.business_id == business.id)
        .order_by(ServiceRecommendation.rank.asc())
        .all()
    )
    agent = OutreachWritingAgent()
    messages = agent.run(
        db=db,
        business=business,
        report=report,
        recs=recs,
        channels=body.channels,
        sender_name=body.sender_name or user.full_name,
        actor=user,
        force_provider=body.force_provider,
    )
    log_activity(
        db,
        action="outreach.generated",
        entity_type="outreach_message",
        business_id=business.id,
        summary=f"Generated {len(messages)} outreach draft(s) for '{business.name}'.",
        actor=user,
    )
    return {
        "messages": [
            {
                "id": m.id,
                "business_id": m.business_id,
                "channel_type": m.channel_type,
                "subject": m.subject,
                "body": m.body,
                "status": m.status,
                "provider_used": m.provider_used,
                "model_used": m.model_used,
                "updated_at": m.updated_at,
            }
            for m in messages
        ]
    }


@router.get("/outreach/messages")
def list_outreach_messages(
    business_id: str = Query(default=""),
    status_filter: str = Query(default=""),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    q = db.query(OutreachMessage).options(joinedload(OutreachMessage.business))
    if business_id:
        q = q.filter(OutreachMessage.business_id == business_id)
    if status_filter:
        q = q.filter(OutreachMessage.status == status_filter)
    rows = q.order_by(OutreachMessage.updated_at.desc()).limit(200).all()
    return {
        "messages": [
            {
                "id": m.id,
                "business_id": m.business_id,
                "business_name": m.business.name if m.business else "Unknown",
                "is_demo": m.business.is_demo if m.business else False,
                "channel_type": m.channel_type,
                "subject": m.subject,
                "body": m.body,
                "status": m.status,
                "provider_used": m.provider_used,
                "model_used": m.model_used,
                "approved_at": m.approved_at,
                "updated_at": m.updated_at,
            }
            for m in rows
        ]
    }


@router.patch("/outreach/messages/{message_id}")
def update_outreach_message(
    message_id: str,
    body: OutreachUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    msg = db.query(OutreachMessage).filter(OutreachMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found.")
    if body.subject is not None:
        msg.subject = body.subject
    if body.body is not None:
        msg.body = body.body
    if body.status is not None:
        msg.status = body.status
        if body.status == "approved":
            msg.approved_by = user.id
            msg.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(msg)
    return {
        "id": msg.id,
        "subject": msg.subject,
        "body": msg.body,
        "status": msg.status,
        "approved_at": msg.approved_at,
    }
