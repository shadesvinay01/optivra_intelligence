from __future__ import annotations

from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from app.models.entities import ActivityLog, User


def log_activity(
    db: Session,
    action: str,
    entity_type: str,
    summary: str,
    entity_id: str = "",
    business_id: Optional[str] = None,
    actor: Optional[User] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> ActivityLog:
    entry = ActivityLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else "system",
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        business_id=business_id,
        summary=summary,
        metadata_json=metadata or {},
    )
    db.add(entry)
    db.commit()
    return entry
