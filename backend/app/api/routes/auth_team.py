from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_min_role
from app.core.database import get_db
from app.core.optivra_catalog import OPTIVRA_SERVICES
from app.core.security import create_access_token, hash_password, verify_password
from app.models.entities import Team, User
from app.schemas.api import (
    BootstrapAdminRequest,
    LoginRequest,
    TeamCreateRequest,
    TokenResponse,
    UserCreateRequest,
    UserResponse,
    UserUpdateRequest,
)
from app.services.audit import log_activity

router = APIRouter(tags=["Auth & Team"])


@router.get("/auth/status")
def auth_status(db: Session = Depends(get_db)):
    user_count = db.query(User).count()
    return {"initialized": user_count > 0, "user_count": user_count}


@router.post("/auth/bootstrap", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def bootstrap_admin(body: BootstrapAdminRequest, db: Session = Depends(get_db)):
    if db.query(User).count() > 0:
        raise HTTPException(status_code=400, detail="Workspace is already initialized. Please sign in.")
    team = Team(name="Optivra Leadership", description="Founder and core business development team.")
    db.add(team)
    db.flush()
    user = User(
        email=body.email.lower(),
        full_name=body.full_name.strip(),
        password_hash=hash_password(body.password),
        role="admin",
        team_id=team.id,
        is_active=True,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log_activity(db, "auth.bootstrap", "user", f"Initialized admin account {user.email}", entity_id=user.id, actor=user)
    token = create_access_token(user.id, user.role, user.email)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/auth/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    log_activity(db, "auth.login", "user", f"User {user.email} signed in.", entity_id=user.id, actor=user)
    token = create_access_token(user.id, user.role, user.email)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/auth/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)


@router.get("/catalog/services")
def service_catalog():
    return {"services": OPTIVRA_SERVICES}


@router.get("/team/users")
def list_users(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    users = db.query(User).order_by(User.created_at.asc()).all()
    teams = {t.id: t.name for t in db.query(Team).all()}
    return {
        "users": [
            {
                **UserResponse.model_validate(u).model_dump(),
                "team_name": teams.get(u.team_id or "", "Unassigned"),
            }
            for u in users
        ]
    }


@router.post("/team/users", status_code=status.HTTP_201_CREATED)
def create_user(
    body: UserCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_min_role("admin")),
):
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(status_code=409, detail="Email is already registered.")
    user = User(
        email=body.email.lower(),
        full_name=body.full_name.strip(),
        password_hash=hash_password(body.password),
        role=body.role,
        team_id=body.team_id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log_activity(db, "team.user_created", "user", f"Created team member {user.email} ({user.role}).", entity_id=user.id, actor=admin)
    return UserResponse.model_validate(user)


@router.patch("/team/users/{user_id}")
def update_user(
    user_id: str,
    body: UserUpdateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_min_role("admin")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if body.role is not None:
        user.role = body.role
    if body.team_id is not None:
        user.team_id = body.team_id or None
    if body.is_active is not None:
        if user.id == admin.id and not body.is_active:
            raise HTTPException(status_code=400, detail="Admins cannot deactivate their own account.")
        user.is_active = body.is_active
    db.commit()
    db.refresh(user)
    log_activity(db, "team.user_updated", "user", f"Updated team member {user.email}.", entity_id=user.id, actor=admin)
    return UserResponse.model_validate(user)


@router.get("/team/groups")
def list_teams(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    teams = db.query(Team).order_by(Team.name.asc()).all()
    return {
        "teams": [
            {
                "id": t.id,
                "name": t.name,
                "description": t.description,
                "member_count": len(t.members),
                "created_at": t.created_at,
            }
            for t in teams
        ]
    }


@router.post("/team/groups", status_code=status.HTTP_201_CREATED)
def create_team(
    body: TeamCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_min_role("admin")),
):
    if db.query(Team).filter(Team.name == body.name.strip()).first():
        raise HTTPException(status_code=409, detail="Team name already exists.")
    team = Team(name=body.name.strip(), description=body.description.strip())
    db.add(team)
    db.commit()
    db.refresh(team)
    log_activity(db, "team.group_created", "team", f"Created team {team.name}.", entity_id=team.id, actor=admin)
    return {"id": team.id, "name": team.name, "description": team.description}
