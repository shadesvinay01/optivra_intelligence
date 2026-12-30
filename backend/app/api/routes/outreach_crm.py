from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.agents.sales_assistant import SalesAssistantAgent
from app.api.deps import get_current_user, require_min_role
from app.core.database import get_db
from app.core.security import decrypt_secrets, encrypt_secrets, mask_secret
from app.models.entities import (
    ActivityLog,
    Business,
    Call,
    CallNote,
    EmailCampaign,
    EmailEvent,
    FollowUp,
    Integration,
    OutreachMessage,
    SalesPipeline,
    SuppressionEntry,
    User,
)
from app.schemas.api import (
    CallCreateRequest,
    CampaignCreateRequest,
    FollowUpCreateRequest,
    FollowUpUpdateRequest,
    IntegrationConfigRequest,
    PipelineUpdateRequest,
    SendSingleEmailRequest,
    SuppressionCreateRequest,
)
from app.services.audit import log_activity
from app.services.llm_provider import check_ai_status
from app.services.mailer import count_sent_today, is_email_suppressed, load_smtp_config, send_smtp_email, test_smtp_connection

router = APIRouter(tags=["Campaigns, Calling, CRM, Follow-ups & Integrations"])

DEFAULT_INTEGRATIONS = [
    ("smtp", "SMTP Email Server", "Email Automation"),
    ("ollama", "Ollama (Local AI)", "AI Inference"),
    ("openai", "OpenAI API (Optional)", "AI Inference"),
    ("overpass", "OpenStreetMap Overpass", "Lead Discovery"),
    ("brave_search", "Brave Search API", "Lead Discovery"),
    ("serper", "Serper Search API", "Lead Discovery"),
]


def _ensure_integrations(db: Session) -> List[Integration]:
    existing = {i.provider_key: i for i in db.query(Integration).all()}
    changed = False
    for key, name, cat in DEFAULT_INTEGRATIONS:
        if key not in existing:
            row = Integration(
                provider_key=key,
                display_name=name,
                category=cat,
                is_enabled=(key == "overpass"),
                status="ready" if key == "overpass" else "not_configured",
                public_config={} if key != "smtp" else {"port": 587, "use_tls": True, "daily_limit": 50, "from_name": "Optivra"},
            )
            db.add(row)
            changed = True
    if changed:
        db.commit()
    return db.query(Integration).order_by(Integration.category.asc(), Integration.display_name.asc()).all()


def _check_followup_eligibility(db: Session, business: Business) -> tuple[bool, str]:
    if business.is_suppressed:
        return False, "Business is marked as suppressed."
    if business.pipeline_item and business.pipeline_item.stage in ("lost", "won"):
        return False, f"Pipeline stage is '{business.pipeline_item.stage}'."
    blocked_event = (
        db.query(EmailEvent)
        .filter(
            EmailEvent.business_id == business.id,
            EmailEvent.event_type.in_(["replied", "unsubscribed", "bounced"]),
        )
        .first()
    )
    if blocked_event:
        return False, f"Blocked due to prior email event: {blocked_event.event_type}."
    reject_call = (
        db.query(Call)
        .filter(Call.business_id == business.id, Call.outcome == "not_interested")
        .first()
    )
    if reject_call:
        return False, "Blocked due to explicit rejection recorded on call."
    return True, "Eligible for follow-up."


# --- Email Campaigns & Sending ---
@router.get("/campaigns")
def list_campaigns(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(EmailCampaign).order_by(EmailCampaign.created_at.desc()).all()
    smtp_cfg = load_smtp_config(db)
    sent_today = count_sent_today(db)
    return {
        "campaigns": [
            {
                "id": c.id,
                "name": c.name,
                "description": c.description,
                "status": c.status,
                "approval_mode": c.approval_mode,
                "daily_limit": c.daily_limit,
                "total_recipients": c.total_recipients,
                "sent_count": c.sent_count,
                "delivered_count": c.delivered_count,
                "bounced_count": c.bounced_count,
                "replied_count": c.replied_count,
                "approved_at": c.approved_at,
                "created_at": c.created_at,
            }
            for c in rows
        ],
        "smtp_ready": bool(smtp_cfg["is_enabled"] and smtp_cfg["host"] and smtp_cfg["from_email"]),
        "daily_limit": smtp_cfg["daily_limit"],
        "sent_today": sent_today,
    }


@router.post("/campaigns", status_code=status.HTTP_201_CREATED)
def create_campaign(
    body: CampaignCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    camp = EmailCampaign(
        name=body.name.strip(),
        description=body.description.strip(),
        status="draft",
        approval_mode="human_approval",
        daily_limit=body.daily_limit,
        total_recipients=len(body.business_ids),
        created_by=user.id,
    )
    db.add(camp)
    db.commit()
    db.refresh(camp)
    log_activity(db, "campaign.created", "email_campaign", f"Created email campaign '{camp.name}'.", entity_id=camp.id, actor=user)
    return {"id": camp.id, "name": camp.name, "status": camp.status, "total_recipients": camp.total_recipients}


@router.post("/campaigns/{campaign_id}/approve")
def approve_campaign(
    campaign_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_min_role("bd_executive")),
):
    camp = db.query(EmailCampaign).filter(EmailCampaign.id == campaign_id).first()
    if not camp:
        raise HTTPException(status_code=404, detail="Campaign not found.")
    camp.status = "approved"
    camp.approved_by = user.id
    camp.approved_at = datetime.now(timezone.utc)
    db.commit()
    log_activity(db, "campaign.approved", "email_campaign", f"Approved campaign '{camp.name}'.", entity_id=camp.id, actor=user)
    return {"id": camp.id, "status": camp.status}


@router.post("/emails/send")
def send_email(
    body: SendSingleEmailRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    biz = db.query(Business).filter(Business.id == body.business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found.")
    if biz.is_suppressed:
        raise HTTPException(status_code=400, detail="Cannot email a suppressed business.")

    ok, detail, is_test = send_smtp_email(
        db=db,
        recipient_email=body.recipient_email,
        subject=body.subject,
        body=body.body,
        dry_run=body.dry_run,
    )
    event = EmailEvent(
        campaign_id=body.campaign_id,
        business_id=biz.id,
        outreach_message_id=body.outreach_message_id,
        recipient_email=body.recipient_email.lower(),
        subject=body.subject,
        body_snapshot=body.body,
        event_type="sent" if ok else "failed",
        provider_message_id=detail if ok else "",
        error_detail="" if ok else detail,
        is_test_mode=is_test,
        created_by=user.id,
    )
    db.add(event)
    if ok and body.outreach_message_id:
        msg = db.query(OutreachMessage).filter(OutreachMessage.id == body.outreach_message_id).first()
        if msg:
            msg.status = "sent"
    if ok and not is_test and biz.pipeline_item and biz.pipeline_item.stage in ("new", "discovered", "researched", "qualified"):
        biz.pipeline_item.stage = "contacted"
    db.commit()
    log_activity(
        db,
        "email.sent" if ok else "email.failed",
        "email_event",
        f"{'[TEST] ' if is_test else ''}{'Sent' if ok else 'Failed'} email to {body.recipient_email} for '{biz.name}'.",
        entity_id=event.id,
        business_id=biz.id,
        actor=user,
    )
    if not ok:
        raise HTTPException(status_code=400, detail=detail)
    return {"sent": True, "event_id": event.id, "is_test_mode": is_test, "detail": detail}


@router.get("/emails/events")
def list_email_events(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(EmailEvent).order_by(EmailEvent.occurred_at.desc()).limit(100).all()
    return {
        "events": [
            {
                "id": e.id,
                "business_id": e.business_id,
                "recipient_email": e.recipient_email,
                "subject": e.subject,
                "event_type": e.event_type,
                "is_test_mode": e.is_test_mode,
                "error_detail": e.error_detail,
                "occurred_at": e.occurred_at,
            }
            for e in rows
        ]
    }


@router.get("/emails/suppression")
def list_suppression(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(SuppressionEntry).order_by(SuppressionEntry.created_at.desc()).all()
    return {
        "entries": [
            {"id": r.id, "email": r.email, "reason": r.reason, "source": r.source, "created_at": r.created_at}
            for r in rows
        ]
    }


@router.post("/emails/suppression", status_code=status.HTTP_201_CREATED)
def add_suppression(
    body: SuppressionCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    em = body.email.lower()
    if db.query(SuppressionEntry).filter(SuppressionEntry.email == em).first():
        raise HTTPException(status_code=409, detail="Email is already suppressed.")
    entry = SuppressionEntry(email=em, reason=body.reason, source="manual")
    db.add(entry)
    db.commit()
    log_activity(db, "suppression.added", "suppression", f"Added {em} to suppression list ({body.reason}).", actor=user)
    return {"id": entry.id, "email": entry.email, "reason": entry.reason}


@router.delete("/emails/suppression/{entry_id}")
def remove_suppression(
    entry_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_min_role("admin")),
):
    entry = db.query(SuppressionEntry).filter(SuppressionEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Suppression entry not found.")
    db.delete(entry)
    db.commit()
    log_activity(db, "suppression.removed", "suppression", f"Removed {entry.email} from suppression list.", actor=user)
    return {"deleted": True}


# --- Calling Assistant ---
@router.get("/calls/brief/{business_id}")
def get_call_brief(
    business_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    biz = db.query(Business).options(joinedload(Business.contacts)).filter(Business.id == business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found.")
    return SalesAssistantAgent().build_call_brief(db, biz)


@router.get("/calls")
def list_calls(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(Call).options(joinedload(Call.business), joinedload(Call.notes)).order_by(Call.called_at.desc()).limit(100).all()
    return {
        "calls": [
            {
                "id": c.id,
                "business_id": c.business_id,
                "business_name": c.business.name if c.business else "Unknown",
                "phone_number": c.phone_number,
                "outcome": c.outcome,
                "duration_seconds": c.duration_seconds,
                "next_action": c.next_action,
                "next_follow_up_at": c.next_follow_up_at,
                "called_at": c.called_at,
                "notes": [n.content for n in c.notes],
            }
            for c in rows
        ]
    }


@router.post("/calls", status_code=status.HTTP_201_CREATED)
def log_call(
    body: CallCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    biz = db.query(Business).options(joinedload(Business.pipeline_item)).filter(Business.id == body.business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found.")
    call = Call(
        business_id=biz.id,
        phone_number=body.phone_number,
        outcome=body.outcome,
        duration_seconds=body.duration_seconds,
        next_action=body.next_action,
        next_follow_up_at=body.next_follow_up_at,
        called_by=user.id,
    )
    db.add(call)
    db.flush()
    if body.notes.strip():
        db.add(CallNote(call_id=call.id, business_id=biz.id, content=body.notes.strip(), author_id=user.id))
    if biz.pipeline_item:
        if body.outcome == "interested":
            biz.pipeline_item.stage = "interested"
        elif body.outcome == "meeting_scheduled":
            biz.pipeline_item.stage = "meeting_scheduled"
        elif body.outcome == "not_interested":
            biz.pipeline_item.stage = "lost"
        elif biz.pipeline_item.stage in ("new", "discovered", "researched", "qualified"):
            biz.pipeline_item.stage = "contacted"
        if body.next_follow_up_at:
            biz.pipeline_item.next_follow_up_at = body.next_follow_up_at
    if body.next_follow_up_at and body.outcome not in ("not_interested", "wrong_number"):
        db.add(
            FollowUp(
                business_id=biz.id,
                channel="call",
                title=f"Follow-up call: {biz.name}",
                message_draft=body.next_action or f"Previous call outcome: {body.outcome}.",
                due_at=body.next_follow_up_at,
                assigned_to=user.id,
            )
        )
    db.commit()
    log_activity(db, "call.logged", "call", f"Logged call ({body.outcome}) for '{biz.name}'.", entity_id=call.id, business_id=biz.id, actor=user)
    return {"id": call.id, "outcome": call.outcome}


# --- Sales Pipeline CRM ---
@router.get("/pipeline")
def get_pipeline(
    include_demo: bool = Query(default=True),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    rows = (
        db.query(SalesPipeline)
        .options(joinedload(SalesPipeline.business).joinedload(Business.contacts))
        .all()
    )
    if not include_demo:
        rows = [r for r in rows if r.business and not r.business.is_demo]
    users = {u.id: u.full_name for u in db.query(User).all()}
    return {
        "items": [
            {
                "id": r.id,
                "business_id": r.business_id,
                "business_name": r.business.name if r.business else "Unknown",
                "city": r.business.city if r.business else "",
                "industry": r.business.industry if r.business else "",
                "priority": r.business.priority if r.business else "medium",
                "lead_score": r.business.lead_score if r.business else 0,
                "is_demo": r.business.is_demo if r.business else False,
                "stage": r.stage,
                "deal_value": r.deal_value,
                "currency": r.currency,
                "probability": r.probability,
                "assigned_to": r.assigned_to,
                "assigned_name": users.get(r.assigned_to or "", "Unassigned"),
                "next_follow_up_at": r.next_follow_up_at,
                "notes": r.notes,
                "lost_reason": r.lost_reason,
                "updated_at": r.updated_at,
            }
            for r in rows
        ]
    }


@router.patch("/pipeline/{business_id}")
def update_pipeline_item(
    business_id: str,
    body: PipelineUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = db.query(SalesPipeline).filter(SalesPipeline.business_id == business_id).first()
    if not item:
        item = SalesPipeline(business_id=business_id, stage="new")
        db.add(item)
    data = body.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    log_activity(db, "pipeline.updated", "sales_pipeline", f"Updated pipeline stage to '{item.stage}'.", entity_id=item.id, business_id=business_id, actor=user)
    return {"business_id": business_id, "stage": item.stage, "deal_value": item.deal_value}


# --- Follow-up Manager ---
@router.get("/follow-ups")
def list_follow_ups(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(FollowUp).options(joinedload(FollowUp.business)).order_by(FollowUp.due_at.asc()).all()
    items = []
    for f in rows:
        eligible, reason = _check_followup_eligibility(db, f.business) if f.business else (False, "Business missing")
        items.append(
            {
                "id": f.id,
                "business_id": f.business_id,
                "business_name": f.business.name if f.business else "Unknown",
                "is_demo": f.business.is_demo if f.business else False,
                "channel": f.channel,
                "title": f.title,
                "message_draft": f.message_draft,
                "due_at": f.due_at,
                "status": f.status,
                "requires_approval": f.requires_approval,
                "eligible": eligible,
                "eligibility_reason": reason,
                "completed_at": f.completed_at,
            }
        )
    return {"follow_ups": items}


@router.post("/follow-ups", status_code=status.HTTP_201_CREATED)
def create_follow_up(
    body: FollowUpCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    biz = db.query(Business).options(joinedload(Business.pipeline_item)).filter(Business.id == body.business_id).first()
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found.")
    eligible, reason = _check_followup_eligibility(db, biz)
    f = FollowUp(
        business_id=biz.id,
        channel=body.channel,
        title=body.title.strip(),
        message_draft=body.message_draft,
        due_at=body.due_at,
        status="pending" if eligible else "blocked_ineligible",
        eligibility_reason=reason,
        requires_approval=body.requires_approval,
        assigned_to=body.assigned_to or user.id,
    )
    db.add(f)
    db.commit()
    db.refresh(f)
    log_activity(db, "followup.created", "follow_up", f"Scheduled follow-up '{f.title}' for '{biz.name}'.", entity_id=f.id, business_id=biz.id, actor=user)
    return {"id": f.id, "status": f.status, "eligible": eligible, "eligibility_reason": reason}


@router.patch("/follow-ups/{followup_id}")
def update_follow_up(
    followup_id: str,
    body: FollowUpUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    f = db.query(FollowUp).filter(FollowUp.id == followup_id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Follow-up not found.")
    data = body.model_dump(exclude_unset=True)
    for field, val in data.items():
        setattr(f, field, val)
    if body.status == "approved":
        f.approved_by = user.id
    if body.status == "completed":
        f.completed_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": f.id, "status": f.status}


# --- Integrations ---
@router.get("/integrations")
def list_integrations(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = _ensure_integrations(db)
    out = []
    for r in rows:
        sec = decrypt_secrets(r.encrypted_secrets)
        masked = {k: mask_secret(str(v)) for k, v in sec.items() if v}
        out.append(
            {
                "id": r.id,
                "provider_key": r.provider_key,
                "display_name": r.display_name,
                "category": r.category,
                "is_enabled": r.is_enabled,
                "status": r.status,
                "public_config": r.public_config or {},
                "configured_secrets": masked,
                "last_tested_at": r.last_tested_at,
                "last_test_message": r.last_test_message,
                "updated_at": r.updated_at,
            }
        )
    return {"integrations": out, "ai_status": check_ai_status(db)}


@router.put("/integrations/{provider_key}")
def save_integration(
    provider_key: str,
    body: IntegrationConfigRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_min_role("admin")),
):
    _ensure_integrations(db)
    row = db.query(Integration).filter(Integration.provider_key == provider_key).first()
    if not row:
        raise HTTPException(status_code=404, detail="Unknown integration provider.")
    if body.display_name:
        row.display_name = body.display_name
    row.is_enabled = body.is_enabled
    merged_pub = dict(row.public_config or {})
    merged_pub.update(body.public_config or {})
    row.public_config = merged_pub

    existing_sec = decrypt_secrets(row.encrypted_secrets)
    for k, v in (body.secrets or {}).items():
        if v and not v.startswith("••••"):
            existing_sec[k] = v
    row.encrypted_secrets = encrypt_secrets(existing_sec)
    row.status = "configured" if body.is_enabled else "disabled"
    row.updated_by = admin.id
    db.commit()
    log_activity(db, "integration.updated", "integration", f"Updated integration settings for {row.display_name}.", entity_id=row.id, actor=admin)
    return {"provider_key": row.provider_key, "status": row.status, "is_enabled": row.is_enabled}


@router.post("/integrations/{provider_key}/test")
def test_integration(
    provider_key: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_min_role("admin")),
):
    _ensure_integrations(db)
    row = db.query(Integration).filter(Integration.provider_key == provider_key).first()
    if not row:
        raise HTTPException(status_code=404, detail="Integration not found.")
    ok = False
    msg = ""
    if provider_key == "smtp":
        ok, msg = test_smtp_connection(db)
    elif provider_key == "ollama":
        st = check_ai_status(db)["ollama"]
        ok = bool(st["available"])
        msg = f"Connected. Models: {', '.join(st['models']) or 'none pulled yet'}." if ok else (st["error"] or "Ollama not reachable.")
    elif provider_key == "openai":
        sec = decrypt_secrets(row.encrypted_secrets)
        ok = bool(sec.get("api_key"))
        msg = "API key saved (live call not executed during test)." if ok else "No OpenAI API key configured."
    elif provider_key == "overpass":
        ok = True
        msg = "Public OpenStreetMap Overpass provider enabled (no API key required)."
    else:
        sec = decrypt_secrets(row.encrypted_secrets)
        ok = bool(sec.get("api_key"))
        msg = "API key stored securely." if ok else "API key not configured."
    row.last_tested_at = datetime.now(timezone.utc)
    row.last_test_message = msg
    row.status = "connected" if ok else "error"
    db.commit()
    return {"ok": ok, "message": msg, "status": row.status}


@router.get("/activity-logs")
def list_activity_logs(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    rows = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(100).all()
    return {
        "logs": [
            {
                "id": a.id,
                "actor_email": a.actor_email,
                "action": a.action,
                "entity_type": a.entity_type,
                "summary": a.summary,
                "created_at": a.created_at,
            }
            for a in rows
        ]
    }
