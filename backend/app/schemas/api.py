from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

UserRole = Literal["admin", "bd_executive", "sales_rep", "intern"]
Priority = Literal["low", "medium", "high", "critical"]
PipelineStage = Literal[
    "new",
    "discovered",
    "researched",
    "qualified",
    "contacted",
    "follow_up",
    "interested",
    "meeting_scheduled",
    "proposal_sent",
    "negotiation",
    "won",
    "lost",
]
EvidenceClass = Literal["verified_observation", "ai_inference", "opportunity_hypothesis", "unknown"]
OutreachChannel = Literal[
    "cold_email",
    "email_followup_1",
    "email_followup_2",
    "email_followup_final",
    "call_script",
    "whatsapp_intro",
    "linkedin_connect",
    "linkedin_followup",
    "discovery_questions",
    "objection_handling",
]
CallOutcome = Literal[
    "completed",
    "no_answer",
    "callback_requested",
    "interested",
    "not_interested",
    "wrong_number",
    "meeting_scheduled",
]


# --- Auth & Users ---
class BootstrapAdminRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserCreateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = "sales_rep"
    team_id: Optional[str] = None


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    role: Optional[UserRole] = None
    team_id: Optional[str] = None
    is_active: Optional[bool] = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: str
    full_name: str
    role: str
    team_id: Optional[str] = None
    is_active: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TeamCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = ""


# --- Contacts & Businesses ---
class ContactIn(BaseModel):
    contact_type: Literal["email", "phone", "whatsapp", "linkedin", "person"]
    contact_value: str = Field(min_length=2, max_length=320)
    contact_name: str = ""
    role_title: str = ""
    is_primary: bool = False
    source_url: str = ""
    verification_status: Literal["verified", "partially_verified", "unverified", "bounced", "invalid"] = "unverified"


class BusinessCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    website_url: Optional[str] = None
    country: str = "India"
    state: str = ""
    city: str = ""
    address: str = ""
    industry: str = ""
    category: str = ""
    business_size: str = "unknown"
    description: str = ""
    source_provider: str = "manual"
    source_url: str = ""
    tags: List[str] = Field(default_factory=list)
    priority: Priority = "medium"
    contacts: List[ContactIn] = Field(default_factory=list)
    is_demo: bool = False


class BusinessUpdateRequest(BaseModel):
    name: Optional[str] = None
    website_url: Optional[str] = None
    state: Optional[str] = None
    city: Optional[str] = None
    address: Optional[str] = None
    industry: Optional[str] = None
    category: Optional[str] = None
    business_size: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    priority: Optional[Priority] = None
    verification_status: Optional[Literal["verified", "partially_verified", "unverified", "invalid"]] = None
    is_suppressed: Optional[bool] = None


class BulkActionRequest(BaseModel):
    business_ids: List[str] = Field(min_length=1)
    action: Literal["add_tag", "set_priority", "set_stage", "delete", "suppress"]
    value: str = ""


# --- Discovery ---
class DiscoverySearchRequest(BaseModel):
    provider: Literal["overpass", "brave", "serper", "demo_fixtures"] = "overpass"
    country: str = "India"
    state: str = ""
    city: str = Field(min_length=1, max_length=120)
    industry: str = Field(min_length=1, max_length=150)
    category: str = ""
    keywords: str = ""
    website_filter: Literal["any", "with_website", "without_website"] = "any"
    business_size: str = "any"
    limit: int = Field(default=15, ge=1, le=50)
    auto_import: bool = True


# --- Research ---
class RunResearchRequest(BaseModel):
    business_id: str
    url_override: Optional[str] = None
    max_pages: int = Field(default=5, ge=1, le=8)
    force_provider: Optional[Literal["ollama", "openai", "rule_engine"]] = None


# --- Outreach ---
class GenerateOutreachRequest(BaseModel):
    business_id: str
    channels: List[OutreachChannel] = Field(
        default_factory=lambda: [
            "cold_email",
            "email_followup_1",
            "email_followup_2",
            "email_followup_final",
            "call_script",
            "whatsapp_intro",
            "linkedin_connect",
            "linkedin_followup",
            "discovery_questions",
            "objection_handling",
        ]
    )
    sender_name: str = "Optivra Team"
    force_provider: Optional[Literal["ollama", "openai", "template_engine"]] = None


class OutreachUpdateRequest(BaseModel):
    subject: Optional[str] = None
    body: Optional[str] = None
    status: Optional[Literal["draft", "approved", "sent", "archived"]] = None


# --- Email Campaigns & Sending ---
class CampaignCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str = ""
    business_ids: List[str] = Field(default_factory=list)
    daily_limit: int = Field(default=50, ge=1, le=500)
    approval_mode: Literal["human_approval"] = "human_approval"


class SendSingleEmailRequest(BaseModel):
    business_id: str
    recipient_email: EmailStr
    subject: str = Field(min_length=1, max_length=300)
    body: str = Field(min_length=1)
    outreach_message_id: Optional[str] = None
    campaign_id: Optional[str] = None
    dry_run: bool = False


class SuppressionCreateRequest(BaseModel):
    email: EmailStr
    reason: str = "unsubscribed"


# --- Calls ---
class CallCreateRequest(BaseModel):
    business_id: str
    phone_number: str = ""
    outcome: CallOutcome
    duration_seconds: Optional[int] = Field(default=None, ge=0, le=36000)
    notes: str = ""
    next_action: str = ""
    next_follow_up_at: Optional[datetime] = None


# --- Pipeline ---
class PipelineUpdateRequest(BaseModel):
    stage: Optional[PipelineStage] = None
    deal_value: Optional[float] = Field(default=None, ge=0)
    currency: Optional[str] = None
    probability: Optional[int] = Field(default=None, ge=0, le=100)
    assigned_to: Optional[str] = None
    next_follow_up_at: Optional[datetime] = None
    notes: Optional[str] = None
    lost_reason: Optional[str] = None


# --- Follow-ups ---
class FollowUpCreateRequest(BaseModel):
    business_id: str
    channel: Literal["email", "call", "whatsapp", "linkedin", "meeting"] = "email"
    title: str = Field(min_length=2, max_length=255)
    message_draft: str = ""
    due_at: datetime
    requires_approval: bool = True
    assigned_to: Optional[str] = None


class FollowUpUpdateRequest(BaseModel):
    title: Optional[str] = None
    message_draft: Optional[str] = None
    due_at: Optional[datetime] = None
    status: Optional[Literal["pending", "approved", "sent", "completed", "cancelled", "blocked_ineligible"]] = None


# --- Integrations ---
class IntegrationConfigRequest(BaseModel):
    display_name: Optional[str] = None
    is_enabled: bool = True
    public_config: Dict[str, Any] = Field(default_factory=dict)
    secrets: Dict[str, str] = Field(default_factory=dict)
