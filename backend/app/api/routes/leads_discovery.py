from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.agents.lead_discovery import LeadDiscoveryAgent
from app.api.deps import get_current_user, require_min_role
from app.core.database import get_db
from app.models.entities import (
    ActivityLog,
    Business,
    BusinessContact,
    EmailCampaign,
    EmailEvent,
    FollowUp,
    ResearchReport,
    SalesPipeline,
    SearchHistory,
    User,
)
from app.schemas.api import (
    BulkActionRequest,
    BusinessCreateRequest,
    BusinessUpdateRequest,
    DiscoverySearchRequest,
)
from app.services.audit import log_activity
from app.services.dedup import (
    extract_domain,
    find_duplicate_business,
    is_valid_email,
    is_valid_phone,
    normalize_business_name,
    normalize_website_url,
)

router = APIRouter(tags=["Dashboard, Discovery & Leads"])


def _serialize_business(b: Business) -> Dict[str, Any]:
    latest_report = max(b.research_reports, key=lambda r: r.created_at) if b.research_reports else None
    emails = [c.contact_value for c in b.contacts if c.contact_type == "email"]
    phones = [c.contact_value for c in b.contacts if c.contact_type == "phone"]
    return {
        "id": b.id,
        "name": b.name,
        "domain": b.domain,
        "website_url": b.website_url,
        "country": b.country,
        "state": b.state,
        "city": b.city,
        "address": b.address,
        "industry": b.industry,
        "category": b.category,
        "business_size": b.business_size,
        "description": b.description,
        "source_provider": b.source_provider,
        "source_url": b.source_url,
        "verification_status": b.verification_status,
        "tags": b.tags or [],
        "priority": b.priority,
        "lead_score": b.lead_score,
        "is_demo": b.is_demo,
        "is_suppressed": b.is_suppressed,
        "discovered_at": b.discovered_at,
        "created_at": b.created_at,
        "primary_email": emails[0] if emails else None,
        "primary_phone": phones[0] if phones else None,
        "contacts": [
            {
                "id": c.id,
                "contact_type": c.contact_type,
                "contact_value": c.contact_value,
                "contact_name": c.contact_name,
                "role_title": c.role_title,
                "is_primary": c.is_primary,
                "source_url": c.source_url,
                "verification_status": c.verification_status,
            }
            for c in b.contacts
        ],
        "stage": b.pipeline_item.stage if b.pipeline_item else "new",
        "deal_value": b.pipeline_item.deal_value if b.pipeline_item else 0.0,
        "assigned_to": b.pipeline_item.assigned_to if b.pipeline_item else None,
        "next_follow_up_at": b.pipeline_item.next_follow_up_at if b.pipeline_item else None,
        "has_research": latest_report is not None,
        "latest_report_id": latest_report.id if latest_report else None,
        "recommendations_count": len(b.recommendations),
        "top_service": sorted(b.recommendations, key=lambda r: r.rank)[0].service_name if b.recommendations else None,
    }


@router.get("/dashboard/overview")
def dashboard_overview(
    include_demo: bool = Query(default=False),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    biz_q = db.query(Business).options(
        joinedload(Business.contacts),
        joinedload(Business.pipeline_item),
        joinedload(Business.research_reports),
        joinedload(Business.recommendations),
    )
    if not include_demo:
        biz_q = biz_q.filter(Business.is_demo == False)  # noqa: E712
    businesses = biz_q.all()
    biz_ids = {b.id for b in businesses}
    demo_count = db.query(Business).filter(Business.is_demo == True).count()  # noqa: E712

    stage_counts: Dict[str, int] = {
        "new": 0, "discovered": 0, "researched": 0, "qualified": 0,
        "contacted": 0, "follow_up": 0, "interested": 0, "meeting_scheduled": 0,
        "proposal_sent": 0, "negotiation": 0, "won": 0, "lost": 0,
    }
    pipeline_value = 0.0
    contactable = 0
    for b in businesses:
        st = b.pipeline_item.stage if b.pipeline_item else "new"
        stage_counts[st] = stage_counts.get(st, 0) + 1
        if b.pipeline_item and st not in ("lost",):
            pipeline_value += float(b.pipeline_item.deal_value or 0.0)
        if any(c.contact_type in ("email", "phone") for c in b.contacts):
            contactable += 1

    ev_q = db.query(EmailEvent).filter(EmailEvent.is_test_mode == False)  # noqa: E712
    if biz_ids:
        ev_q = ev_q.filter(EmailEvent.business_id.in_(biz_ids))
        events = ev_q.all()
    else:
        events = []

    emails_sent = sum(1 for e in events if e.event_type in ("sent", "delivered"))
    emails_delivered = sum(1 for e in events if e.event_type == "delivered")
    replies_received = sum(1 for e in events if e.event_type == "replied")

    researched_count = sum(1 for b in businesses if b.research_reports)
    qualified_count = sum(
        stage_counts.get(k, 0)
        for k in ("qualified", "contacted", "follow_up", "interested", "meeting_scheduled", "proposal_sent", "negotiation", "won")
    )

    # Monthly lead acquisition (from actual discovered_at timestamps)
    monthly: Dict[str, int] = {}
    for b in businesses:
        key = b.discovered_at.strftime("%Y-%m") if b.discovered_at else "unknown"
        monthly[key] = monthly.get(key, 0) + 1
    acquisition_series = [{"month": k, "count": monthly[k]} for k in sorted(monthly.keys())]

    recent_activity = (
        db.query(ActivityLog)
        .order_by(ActivityLog.created_at.desc())
        .limit(10)
        .all()
    )
    follow_ups_due = (
        db.query(FollowUp)
        .filter(FollowUp.status.in_(["pending", "approved"]))
        .order_by(FollowUp.due_at.asc())
        .limit(6)
        .all()
    )
    biz_name_map = {b.id: b.name for b in businesses}
    high_priority = sorted(
        [b for b in businesses if b.priority in ("high", "critical")],
        key=lambda x: x.lead_score,
        reverse=True,
    )[:5]
    latest_researched = sorted(
        [b for b in businesses if b.research_reports],
        key=lambda x: max(r.created_at for r in x.research_reports),
        reverse=True,
    )[:5]
    campaigns = db.query(EmailCampaign).order_by(EmailCampaign.created_at.desc()).limit(5).all()

    return {
        "include_demo": include_demo,
        "demo_records_available": demo_count,
        "metrics": {
            "total_discovered": len(businesses),
            "total_researched": researched_count,
            "qualified_leads": qualified_count,
            "contactable_leads": contactable,
            "emails_sent": emails_sent,
            "emails_delivered": emails_delivered,
            "replies_received": replies_received,
            "interested_prospects": stage_counts["interested"],
            "meetings_scheduled": stage_counts["meeting_scheduled"],
            "proposals_sent": stage_counts["proposal_sent"],
            "deals_won": stage_counts["won"],
            "pipeline_value": round(pipeline_value, 2),
        },
        "funnel": [{"stage": k, "count": v} for k, v in stage_counts.items()],
        "acquisition_series": acquisition_series,
        "recent_activity": [
            {
                "id": a.id,
                "action": a.action,
                "summary": a.summary,
                "actor_email": a.actor_email,
                "created_at": a.created_at,
            }
            for a in recent_activity
        ],
        "latest_researched": [_serialize_business(b) for b in latest_researched],
        "high_priority_opportunities": [_serialize_business(b) for b in high_priority],
        "follow_ups_due": [
            {
                "id": f.id,
                "business_id": f.business_id,
                "business_name": biz_name_map.get(f.business_id, "Business"),
                "channel": f.channel,
                "title": f.title,
                "due_at": f.due_at,
                "status": f.status,
            }
            for f in follow_ups_due
            if include_demo or f.business_id in biz_name_map
        ],
        "campaigns": [
            {
                "id": c.id,
                "name": c.name,
                "status": c.status,
                "total_recipients": c.total_recipients,
                "sent_count": c.sent_count,
                "replied_count": c.replied_count,
            }
            for c in campaigns
        ],
    }


@router.post("/discovery/search")
def discovery_search(
    body: DiscoverySearchRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    agent = LeadDiscoveryAgent()
    return agent.run(
        db=db,
        provider=body.provider,
        country=body.country,
        state=body.state,
        city=body.city,
        industry=body.industry,
        category=body.category,
        keywords=body.keywords,
        website_filter=body.website_filter,
        business_size=body.business_size,
        limit=body.limit,
        auto_import=body.auto_import,
        actor=user,
    )


@router.get("/discovery/history")
def discovery_history(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(SearchHistory).order_by(SearchHistory.created_at.desc()).limit(50).all()
    return {
        "history": [
            {
                "id": r.id,
                "provider": r.provider,
                "query_params": r.query_params,
                "total_found": r.total_found,
                "total_imported": r.total_imported,
                "total_duplicates": r.total_duplicates,
                "status": r.status,
                "error_message": r.error_message,
                "created_at": r.created_at,
            }
            for r in rows
        ]
    }


@router.get("/businesses")
def list_businesses(
    q: str = Query(default=""),
    city: str = Query(default=""),
    industry: str = Query(default=""),
    stage: str = Query(default=""),
    priority: str = Query(default=""),
    has_website: Optional[bool] = Query(default=None),
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    query = db.query(Business).options(
        joinedload(Business.contacts),
        joinedload(Business.pipeline_item),
        joinedload(Business.research_reports),
        joinedload(Business.recommendations),
    )
    if not include_demo:
        query = query.filter(Business.is_demo == False)  # noqa: E712
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Business.name.ilike(like),
                Business.city.ilike(like),
                Business.industry.ilike(like),
                Business.domain.ilike(like),
            )
        )
    if city.strip():
        query = query.filter(Business.city.ilike(f"%{city.strip()}%"))
    if industry.strip():
        query = query.filter(Business.industry.ilike(f"%{industry.strip()}%"))
    if priority.strip():
        query = query.filter(Business.priority == priority.strip())
    if has_website is True:
        query = query.filter(Business.website_url.isnot(None), Business.website_url != "")
    elif has_website is False:
        query = query.filter(or_(Business.website_url.is_(None), Business.website_url == ""))

    rows = query.order_by(Business.created_at.desc()).all()
    if stage.strip():
        rows = [r for r in rows if (r.pipeline_item.stage if r.pipeline_item else "new") == stage.strip()]
    return {"businesses": [_serialize_business(b) for b in rows], "total": len(rows)}


@router.get("/businesses/{business_id}")
def get_business_detail(
    business_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    b = (
        db.query(Business)
        .options(
            joinedload(Business.contacts),
            joinedload(Business.pipeline_item),
            joinedload(Business.websites),
            joinedload(Business.research_reports).joinedload(ResearchReport.evidence_items),
            joinedload(Business.recommendations),
            joinedload(Business.outreach_messages),
            joinedload(Business.calls),
            joinedload(Business.follow_ups),
        )
        .filter(Business.id == business_id)
        .first()
    )
    if not b:
        raise HTTPException(status_code=404, detail="Business not found.")
    data = _serialize_business(b)
    data["websites"] = [
        {
            "id": w.id,
            "url": w.url,
            "http_status": w.http_status,
            "title": w.title,
            "meta_description": w.meta_description,
            "is_https": w.is_https,
            "has_viewport_meta": w.has_viewport_meta,
            "load_time_ms": w.load_time_ms,
            "page_count_crawled": w.page_count_crawled,
            "tech_signals": w.tech_signals,
            "capabilities": w.capabilities,
            "crawl_status": w.crawl_status,
            "crawl_error": w.crawl_error,
            "crawled_at": w.crawled_at,
        }
        for w in sorted(b.websites, key=lambda x: x.created_at, reverse=True)
    ]
    data["research_reports"] = [
        {
            "id": r.id,
            "provider_used": r.provider_used,
            "model_used": r.model_used,
            "business_overview": r.business_overview,
            "products_services": r.products_services,
            "target_customers": r.target_customers,
            "digital_presence_summary": r.digital_presence_summary,
            "website_quality_score": r.website_quality_score,
            "mobile_usability_signal": r.mobile_usability_signal,
            "performance_signal": r.performance_signal,
            "ux_summary": r.ux_summary,
            "ordering_capability": r.ordering_capability,
            "booking_capability": r.booking_capability,
            "enquiry_process": r.enquiry_process,
            "automation_opportunities": r.automation_opportunities,
            "identified_challenges": r.identified_challenges,
            "improvement_areas": r.improvement_areas,
            "suggested_sales_approach": r.suggested_sales_approach,
            "priority_score": r.priority_score,
            "confidence_score": r.confidence_score,
            "consultant_summary": r.consultant_summary,
            "status": r.status,
            "created_at": r.created_at,
            "evidence": [
                {
                    "id": ev.id,
                    "category": ev.category,
                    "claim": ev.claim,
                    "classification": ev.classification,
                    "evidence_snippet": ev.evidence_snippet,
                    "source_url": ev.source_url,
                    "confidence": ev.confidence,
                }
                for ev in r.evidence_items
            ],
        }
        for r in sorted(b.research_reports, key=lambda x: x.created_at, reverse=True)
    ]
    data["recommendations"] = [
        {
            "id": rec.id,
            "service_key": rec.service_key,
            "service_name": rec.service_name,
            "rank": rec.rank,
            "relevance_reason": rec.relevance_reason,
            "expected_benefits": rec.expected_benefits,
            "suggested_approach": rec.suggested_approach,
            "supporting_evidence": rec.supporting_evidence,
            "priority_score": rec.priority_score,
            "confidence_score": rec.confidence_score,
        }
        for rec in sorted(b.recommendations, key=lambda x: x.rank)
    ]
    data["outreach_messages"] = [
        {
            "id": m.id,
            "channel_type": m.channel_type,
            "subject": m.subject,
            "body": m.body,
            "status": m.status,
            "provider_used": m.provider_used,
            "model_used": m.model_used,
            "updated_at": m.updated_at,
        }
        for m in sorted(b.outreach_messages, key=lambda x: x.updated_at, reverse=True)
    ]
    data["calls"] = [
        {
            "id": c.id,
            "phone_number": c.phone_number,
            "outcome": c.outcome,
            "duration_seconds": c.duration_seconds,
            "next_action": c.next_action,
            "next_follow_up_at": c.next_follow_up_at,
            "called_at": c.called_at,
        }
        for c in sorted(b.calls, key=lambda x: x.called_at, reverse=True)
    ]
    return data


@router.post("/businesses", status_code=status.HTTP_201_CREATED)
def create_business(
    body: BusinessCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    norm_url = normalize_website_url(body.website_url)
    dup = find_duplicate_business(db, body.name, body.city, norm_url, is_demo=body.is_demo)
    if dup:
        raise HTTPException(status_code=409, detail=f"Duplicate business detected: '{dup.name}' ({dup.city}).")

    biz = Business(
        name=body.name.strip(),
        normalized_name=normalize_business_name(body.name),
        domain=extract_domain(norm_url),
        website_url=norm_url,
        country=body.country,
        state=body.state,
        city=body.city,
        address=body.address,
        industry=body.industry,
        category=body.category,
        business_size=body.business_size,
        description=body.description,
        source_provider=body.source_provider,
        source_url=body.source_url,
        verification_status="unverified",
        tags=list(set((body.tags or []) + (["DEMO DATA"] if body.is_demo else []))),
        priority=body.priority,
        is_demo=body.is_demo,
        created_by=user.id,
    )
    db.add(biz)
    db.flush()

    for c in body.contacts:
        if c.contact_type == "email" and not is_valid_email(c.contact_value):
            continue
        if c.contact_type == "phone" and not is_valid_phone(c.contact_value):
            continue
        db.add(
            BusinessContact(
                business_id=biz.id,
                contact_type=c.contact_type,
                contact_value=c.contact_value.strip(),
                contact_name=c.contact_name,
                role_title=c.role_title,
                is_primary=c.is_primary,
                source_url=c.source_url or body.source_url,
                verification_status=c.verification_status,
            )
        )

    db.add(SalesPipeline(business_id=biz.id, stage="new", probability=10))
    db.commit()
    db.refresh(biz)
    log_activity(db, "business.created", "business", f"Added business '{biz.name}'.", entity_id=biz.id, business_id=biz.id, actor=user)
    return _serialize_business(biz)


@router.patch("/businesses/{business_id}")
def update_business(
    business_id: str,
    body: BusinessUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    biz = db.query(Business).filter(Business.id == business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found.")
    data = body.model_dump(exclude_unset=True)
    if "name" in data and data["name"]:
        biz.name = data["name"].strip()
        biz.normalized_name = normalize_business_name(biz.name)
    if "website_url" in data:
        biz.website_url = normalize_website_url(data["website_url"])
        biz.domain = extract_domain(biz.website_url)
    for field in ("state", "city", "address", "industry", "category", "business_size", "description", "tags", "priority", "verification_status", "is_suppressed"):
        if field in data:
            setattr(biz, field, data[field])
    db.commit()
    db.refresh(biz)
    log_activity(db, "business.updated", "business", f"Updated '{biz.name}'.", entity_id=biz.id, business_id=biz.id, actor=user)
    return _serialize_business(biz)


@router.delete("/businesses/{business_id}")
def delete_business(
    business_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_min_role("bd_executive")),
):
    biz = db.query(Business).filter(Business.id == business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found.")
    name = biz.name
    db.delete(biz)
    db.commit()
    log_activity(db, "business.deleted", "business", f"Deleted business '{name}'.", entity_id=business_id, actor=user)
    return {"deleted": True, "id": business_id}


@router.post("/businesses/bulk")
def bulk_action(
    body: BulkActionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = db.query(Business).filter(Business.id.in_(body.business_ids)).all()
    if not rows:
        raise HTTPException(status_code=404, detail="No matching businesses found.")
    affected = 0
    for b in rows:
        if body.action == "add_tag" and body.value.strip():
            tags = list(b.tags or [])
            if body.value.strip() not in tags:
                tags.append(body.value.strip())
                b.tags = tags
            affected += 1
        elif body.action == "set_priority" and body.value in ("low", "medium", "high", "critical"):
            b.priority = body.value
            affected += 1
        elif body.action == "set_stage" and b.pipeline_item:
            b.pipeline_item.stage = body.value
            affected += 1
        elif body.action == "suppress":
            b.is_suppressed = True
            affected += 1
        elif body.action == "delete":
            db.delete(b)
            affected += 1
    db.commit()
    log_activity(db, f"business.bulk_{body.action}", "business", f"Bulk action '{body.action}' applied to {affected} lead(s).", actor=user)
    return {"affected": affected, "action": body.action}


@router.post("/businesses/import-csv")
async def import_businesses_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")
    raw = (await file.read()).decode("utf-8-sig", errors="ignore")
    reader = csv.DictReader(io.StringIO(raw))
    imported = 0
    duplicates = 0
    skipped = 0

    for row in reader:
        name = (row.get("name") or row.get("business_name") or "").strip()
        if not name:
            skipped += 1
            continue
        city = (row.get("city") or "").strip()
        website = normalize_website_url(row.get("website") or row.get("website_url") or "")
        if find_duplicate_business(db, name, city, website, is_demo=False):
            duplicates += 1
            continue
        biz = Business(
            name=name[:255],
            normalized_name=normalize_business_name(name),
            domain=extract_domain(website),
            website_url=website,
            country=(row.get("country") or "India").strip(),
            state=(row.get("state") or "").strip(),
            city=city,
            address=(row.get("address") or "").strip(),
            industry=(row.get("industry") or "").strip(),
            category=(row.get("category") or "").strip(),
            description=(row.get("description") or "").strip(),
            source_provider="csv_import",
            source_url=(row.get("source_url") or "").strip(),
            verification_status="unverified",
            created_by=user.id,
        )
        db.add(biz)
        db.flush()
        email = (row.get("email") or "").strip().lower()
        phone = (row.get("phone") or "").strip()
        if email and is_valid_email(email):
            db.add(BusinessContact(business_id=biz.id, contact_type="email", contact_value=email, is_primary=True, source_url=biz.source_url, verification_status="unverified"))
        if phone and is_valid_phone(phone):
            db.add(BusinessContact(business_id=biz.id, contact_type="phone", contact_value=phone, is_primary=True, source_url=biz.source_url, verification_status="unverified"))
        db.add(SalesPipeline(business_id=biz.id, stage="discovered", probability=10))
        imported += 1

    db.commit()
    log_activity(db, "business.csv_imported", "business", f"CSV import: {imported} added, {duplicates} duplicates skipped, {skipped} invalid.", actor=user)
    return {"imported": imported, "duplicates": duplicates, "skipped": skipped}


@router.get("/businesses/export/csv")
def export_businesses_csv(
    include_demo: bool = Query(default=False),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    query = db.query(Business).options(joinedload(Business.contacts), joinedload(Business.pipeline_item))
    if not include_demo:
        query = query.filter(Business.is_demo == False)  # noqa: E712
    rows = query.order_by(Business.created_at.desc()).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["name", "industry", "city", "state", "country", "website_url", "email", "phone", "stage", "priority", "lead_score", "source_provider", "source_url", "is_demo"])
    for b in rows:
        email = next((c.contact_value for c in b.contacts if c.contact_type == "email"), "")
        phone = next((c.contact_value for c in b.contacts if c.contact_type == "phone"), "")
        stage = b.pipeline_item.stage if b.pipeline_item else "new"
        writer.writerow([b.name, b.industry, b.city, b.state, b.country, b.website_url or "", email, phone, stage, b.priority, b.lead_score, b.source_provider, b.source_url, b.is_demo])

    output.seek(0)
    filename = f"optivra_leads_{datetime.now(timezone.utc).strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
