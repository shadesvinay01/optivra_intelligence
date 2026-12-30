-- ==============================================================================
-- Optivra Intelligence — Initial PostgreSQL / Supabase Migration
-- Covers all 17 core tables plus search_history & suppression_list
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Teams
CREATE TABLE IF NOT EXISTS teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL UNIQUE,
    description TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users (RBAC: admin, bd_executive, sales_rep, intern)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(40) NOT NULL DEFAULT 'sales_rep'
        CHECK (role IN ('admin', 'bd_executive', 'sales_rep', 'intern')),
    team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_team_id ON users(team_id);

-- 3. Businesses (canonical lead record, strict deduplication & DEMO isolation)
CREATE TABLE IF NOT EXISTS businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    normalized_name VARCHAR(255) NOT NULL,
    domain VARCHAR(255),
    website_url VARCHAR(500),
    country VARCHAR(100) NOT NULL DEFAULT 'India',
    state VARCHAR(100) DEFAULT '',
    city VARCHAR(120) DEFAULT '',
    address TEXT DEFAULT '',
    industry VARCHAR(150) DEFAULT '',
    category VARCHAR(150) DEFAULT '',
    business_size VARCHAR(60) DEFAULT 'unknown',
    description TEXT DEFAULT '',
    source_provider VARCHAR(80) NOT NULL DEFAULT 'manual',
    source_url VARCHAR(1000) DEFAULT '',
    verification_status VARCHAR(40) NOT NULL DEFAULT 'unverified'
        CHECK (verification_status IN ('verified', 'partially_verified', 'unverified', 'invalid')),
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    lead_score INTEGER NOT NULL DEFAULT 0 CHECK (lead_score >= 0 AND lead_score <= 100),
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    is_suppressed BOOLEAN NOT NULL DEFAULT FALSE,
    discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_businesses_city_industry ON businesses(city, industry);
CREATE INDEX IF NOT EXISTS idx_businesses_is_demo ON businesses(is_demo);
CREATE INDEX IF NOT EXISTS idx_businesses_normalized ON businesses(normalized_name, city);
CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_domain_live
    ON businesses(domain) WHERE domain IS NOT NULL AND domain <> '' AND is_demo = FALSE;

-- 4. Business Contacts
CREATE TABLE IF NOT EXISTS business_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    contact_type VARCHAR(30) NOT NULL CHECK (contact_type IN ('email', 'phone', 'whatsapp', 'linkedin', 'person')),
    contact_value VARCHAR(320) NOT NULL,
    contact_name VARCHAR(150) DEFAULT '',
    role_title VARCHAR(150) DEFAULT '',
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    source_url VARCHAR(1000) DEFAULT '',
    verification_status VARCHAR(40) NOT NULL DEFAULT 'unverified'
        CHECK (verification_status IN ('verified', 'partially_verified', 'unverified', 'bounced', 'invalid')),
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (business_id, contact_type, contact_value)
);
CREATE INDEX IF NOT EXISTS idx_contacts_business_id ON business_contacts(business_id);
CREATE INDEX IF NOT EXISTS idx_contacts_type_value ON business_contacts(contact_type, contact_value);

-- 5. Business Websites
CREATE TABLE IF NOT EXISTS business_websites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    url VARCHAR(1000) NOT NULL,
    http_status INTEGER,
    title VARCHAR(500) DEFAULT '',
    meta_description TEXT DEFAULT '',
    is_https BOOLEAN,
    has_viewport_meta BOOLEAN,
    load_time_ms INTEGER,
    page_count_crawled INTEGER NOT NULL DEFAULT 0,
    pages_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
    tech_signals JSONB NOT NULL DEFAULT '[]'::jsonb,
    capabilities JSONB NOT NULL DEFAULT '{}'::jsonb,
    crawl_status VARCHAR(40) NOT NULL DEFAULT 'pending'
        CHECK (crawl_status IN ('pending', 'success', 'partial', 'blocked', 'failed')),
    crawl_error TEXT DEFAULT '',
    crawled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_websites_business_id ON business_websites(business_id);

-- 6. Research Reports
CREATE TABLE IF NOT EXISTS research_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    website_id UUID REFERENCES business_websites(id) ON DELETE SET NULL,
    provider_used VARCHAR(80) NOT NULL DEFAULT 'rule_engine',
    model_used VARCHAR(120) DEFAULT '',
    business_overview TEXT DEFAULT '',
    products_services JSONB NOT NULL DEFAULT '[]'::jsonb,
    target_customers TEXT DEFAULT '',
    digital_presence_summary TEXT DEFAULT '',
    website_quality_score INTEGER CHECK (website_quality_score IS NULL OR (website_quality_score >= 0 AND website_quality_score <= 100)),
    mobile_usability_signal VARCHAR(40) DEFAULT 'unknown',
    performance_signal VARCHAR(40) DEFAULT 'unknown',
    ux_summary TEXT DEFAULT '',
    ordering_capability VARCHAR(40) DEFAULT 'unknown',
    booking_capability VARCHAR(40) DEFAULT 'unknown',
    enquiry_process TEXT DEFAULT '',
    automation_opportunities JSONB NOT NULL DEFAULT '[]'::jsonb,
    identified_challenges JSONB NOT NULL DEFAULT '[]'::jsonb,
    improvement_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
    suggested_sales_approach TEXT DEFAULT '',
    priority_score INTEGER NOT NULL DEFAULT 0 CHECK (priority_score >= 0 AND priority_score <= 100),
    confidence_score INTEGER NOT NULL DEFAULT 0 CHECK (confidence_score >= 0 AND confidence_score <= 100),
    consultant_summary TEXT DEFAULT '',
    status VARCHAR(40) NOT NULL DEFAULT 'completed'
        CHECK (status IN ('pending', 'completed', 'partial', 'failed')),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_research_reports_business_id ON research_reports(business_id);

-- 7. Research Evidence (strict classification per spec)
CREATE TABLE IF NOT EXISTS research_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES research_reports(id) ON DELETE CASCADE,
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    category VARCHAR(80) NOT NULL,
    claim TEXT NOT NULL,
    classification VARCHAR(40) NOT NULL
        CHECK (classification IN ('verified_observation', 'ai_inference', 'opportunity_hypothesis', 'unknown')),
    evidence_snippet TEXT DEFAULT '',
    source_url VARCHAR(1000) DEFAULT '',
    confidence INTEGER NOT NULL DEFAULT 50 CHECK (confidence >= 0 AND confidence <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evidence_report_id ON research_evidence(report_id);

-- 8. Service Recommendations
CREATE TABLE IF NOT EXISTS service_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    report_id UUID REFERENCES research_reports(id) ON DELETE SET NULL,
    service_key VARCHAR(80) NOT NULL,
    service_name VARCHAR(150) NOT NULL,
    rank INTEGER NOT NULL DEFAULT 1,
    relevance_reason TEXT NOT NULL,
    expected_benefits TEXT DEFAULT '',
    suggested_approach TEXT DEFAULT '',
    supporting_evidence TEXT DEFAULT '',
    priority_score INTEGER NOT NULL DEFAULT 50 CHECK (priority_score >= 0 AND priority_score <= 100),
    confidence_score INTEGER NOT NULL DEFAULT 50 CHECK (confidence_score >= 0 AND confidence_score <= 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_service_recs_business_id ON service_recommendations(business_id);

-- 9. Outreach Messages
CREATE TABLE IF NOT EXISTS outreach_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    report_id UUID REFERENCES research_reports(id) ON DELETE SET NULL,
    channel_type VARCHAR(50) NOT NULL CHECK (channel_type IN (
        'cold_email', 'email_followup_1', 'email_followup_2', 'email_followup_final',
        'call_script', 'whatsapp_intro', 'linkedin_connect', 'linkedin_followup',
        'discovery_questions', 'objection_handling'
    )),
    subject VARCHAR(300) DEFAULT '',
    body TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'approved', 'sent', 'archived')),
    provider_used VARCHAR(80) NOT NULL DEFAULT 'template_engine',
    model_used VARCHAR(120) DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_outreach_business_id ON outreach_messages(business_id);
CREATE INDEX IF NOT EXISTS idx_outreach_status ON outreach_messages(status);

-- 10. Email Campaigns
CREATE TABLE IF NOT EXISTS email_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    description TEXT DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'pending_approval', 'approved', 'sending', 'paused', 'completed')),
    approval_mode VARCHAR(30) NOT NULL DEFAULT 'human_approval',
    daily_limit INTEGER NOT NULL DEFAULT 50,
    total_recipients INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    bounced_count INTEGER NOT NULL DEFAULT 0,
    replied_count INTEGER NOT NULL DEFAULT 0,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    scheduled_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Email Events
CREATE TABLE IF NOT EXISTS email_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID REFERENCES email_campaigns(id) ON DELETE SET NULL,
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    outreach_message_id UUID REFERENCES outreach_messages(id) ON DELETE SET NULL,
    recipient_email VARCHAR(320) NOT NULL,
    subject VARCHAR(300) NOT NULL,
    body_snapshot TEXT NOT NULL,
    event_type VARCHAR(40) NOT NULL
        CHECK (event_type IN ('queued', 'sent', 'delivered', 'bounced', 'replied', 'unsubscribed', 'failed', 'suppressed')),
    provider_message_id VARCHAR(255) DEFAULT '',
    error_detail TEXT DEFAULT '',
    is_test_mode BOOLEAN NOT NULL DEFAULT FALSE,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_email_events_business_id ON email_events(business_id);
CREATE INDEX IF NOT EXISTS idx_email_events_campaign_id ON email_events(campaign_id);
CREATE INDEX IF NOT EXISTS idx_email_events_type ON email_events(event_type);

-- 12. Calls
CREATE TABLE IF NOT EXISTS calls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    phone_number VARCHAR(60) DEFAULT '',
    outcome VARCHAR(40) NOT NULL
        CHECK (outcome IN ('completed', 'no_answer', 'callback_requested', 'interested', 'not_interested', 'wrong_number', 'meeting_scheduled')),
    duration_seconds INTEGER,
    next_action TEXT DEFAULT '',
    next_follow_up_at TIMESTAMPTZ,
    called_by UUID REFERENCES users(id) ON DELETE SET NULL,
    called_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_calls_business_id ON calls(business_id);

-- 13. Call Notes
CREATE TABLE IF NOT EXISTS call_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id UUID NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    author_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Sales Pipeline
CREATE TABLE IF NOT EXISTS sales_pipeline (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
    stage VARCHAR(40) NOT NULL DEFAULT 'new'
        CHECK (stage IN (
            'new', 'discovered', 'researched', 'qualified', 'contacted', 'follow_up',
            'interested', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'won', 'lost'
        )),
    deal_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    probability INTEGER NOT NULL DEFAULT 10 CHECK (probability >= 0 AND probability <= 100),
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    next_follow_up_at TIMESTAMPTZ,
    notes TEXT DEFAULT '',
    lost_reason TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage ON sales_pipeline(stage);
CREATE INDEX IF NOT EXISTS idx_pipeline_assigned ON sales_pipeline(assigned_to);

-- 15. Follow-ups
CREATE TABLE IF NOT EXISTS follow_ups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    campaign_id UUID REFERENCES email_campaigns(id) ON DELETE SET NULL,
    channel VARCHAR(30) NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'call', 'whatsapp', 'linkedin', 'meeting')),
    title VARCHAR(255) NOT NULL,
    message_draft TEXT DEFAULT '',
    due_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'sent', 'completed', 'cancelled', 'blocked_ineligible')),
    eligibility_reason TEXT DEFAULT '',
    requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_follow_ups_due ON follow_ups(due_at, status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_business_id ON follow_ups(business_id);

-- 16. Integrations (credentials stored Fernet-encrypted server-side)
CREATE TABLE IF NOT EXISTS integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_key VARCHAR(80) NOT NULL UNIQUE,
    display_name VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(40) NOT NULL DEFAULT 'not_configured',
    public_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    encrypted_secrets TEXT DEFAULT '',
    last_tested_at TIMESTAMPTZ,
    last_test_message TEXT DEFAULT '',
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Activity & Audit Logs
CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_email VARCHAR(255) DEFAULT 'system',
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id VARCHAR(120) DEFAULT '',
    business_id UUID REFERENCES businesses(id) ON DELETE SET NULL,
    summary TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_business ON activity_logs(business_id);

-- Supporting Table: Discovery Search History
CREATE TABLE IF NOT EXISTS search_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(80) NOT NULL,
    query_params JSONB NOT NULL DEFAULT '{}'::jsonb,
    total_found INTEGER NOT NULL DEFAULT 0,
    total_imported INTEGER NOT NULL DEFAULT 0,
    total_duplicates INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'completed',
    error_message TEXT DEFAULT '',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Supporting Table: Email Suppression & Unsubscribe List
CREATE TABLE IF NOT EXISTS suppression_list (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(320) NOT NULL UNIQUE,
    reason VARCHAR(120) NOT NULL DEFAULT 'unsubscribed',
    source VARCHAR(80) NOT NULL DEFAULT 'manual',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security (Supabase starter note):
-- Enable RLS on all tables when exposing via Supabase PostgREST directly.
-- When accessed solely through the FastAPI backend using a service role, enforce RBAC in FastAPI dependencies.
