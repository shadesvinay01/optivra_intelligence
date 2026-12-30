export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000/api/v1";

export type UserRole = "admin" | "bd_executive" | "sales_rep" | "intern";

export type PipelineStage =
  | "new"
  | "discovered"
  | "researched"
  | "qualified"
  | "contacted"
  | "follow_up"
  | "interested"
  | "meeting_scheduled"
  | "proposal_sent"
  | "negotiation"
  | "won"
  | "lost";

export const PIPELINE_STAGES: { key: PipelineStage; label: string }[] = [
  { key: "new", label: "New" },
  { key: "discovered", label: "Discovered" },
  { key: "researched", label: "Researched" },
  { key: "qualified", label: "Qualified" },
  { key: "contacted", label: "Contacted" },
  { key: "follow_up", label: "Follow-up" },
  { key: "interested", label: "Interested" },
  { key: "meeting_scheduled", label: "Meeting Scheduled" },
  { key: "proposal_sent", label: "Proposal Sent" },
  { key: "negotiation", label: "Negotiation" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" },
];

export const STAGE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  PIPELINE_STAGES.map((s) => [s.key, s.label])
);

export const OUTREACH_CHANNELS: { key: string; label: string }[] = [
  { key: "cold_email", label: "Cold Email" },
  { key: "email_followup_1", label: "Follow-up #1" },
  { key: "email_followup_2", label: "Follow-up #2" },
  { key: "email_followup_final", label: "Final Follow-up" },
  { key: "whatsapp_intro", label: "WhatsApp Intro" },
  { key: "linkedin_connect", label: "LinkedIn Connect" },
  { key: "linkedin_followup", label: "LinkedIn Follow-up" },
  { key: "call_script", label: "Call Script" },
  { key: "discovery_questions", label: "Discovery Questions" },
  { key: "objection_handling", label: "Objection Handling" },
];

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  team_id?: string | null;
  team_name?: string;
  is_active: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface Contact {
  id: string;
  contact_type: "email" | "phone" | "whatsapp" | "linkedin" | "person";
  contact_value: string;
  contact_name: string;
  role_title: string;
  is_primary: boolean;
  source_url: string;
  verification_status: string;
}

export interface Business {
  id: string;
  name: string;
  domain?: string | null;
  website_url?: string | null;
  country: string;
  state: string;
  city: string;
  address: string;
  industry: string;
  category: string;
  business_size: string;
  description: string;
  source_provider: string;
  source_url: string;
  verification_status: string;
  tags: string[];
  priority: "low" | "medium" | "high" | "critical";
  lead_score: number;
  is_demo: boolean;
  is_suppressed: boolean;
  discovered_at: string;
  primary_email?: string | null;
  primary_phone?: string | null;
  contacts: Contact[];
  stage: PipelineStage;
  deal_value: number;
  assigned_to?: string | null;
  next_follow_up_at?: string | null;
  has_research: boolean;
  latest_report_id?: string | null;
  recommendations_count: number;
  top_service?: string | null;
}

export interface DashboardMetrics {
  total_discovered: number;
  total_researched: number;
  qualified_leads: number;
  contactable_leads: number;
  emails_sent: number;
  emails_delivered: number;
  replies_received: number;
  interested_prospects: number;
  meetings_scheduled: number;
  proposals_sent: number;
  deals_won: number;
  pipeline_value: number;
}

export interface OverviewResponse {
  include_demo: boolean;
  demo_records_available: number;
  metrics: DashboardMetrics;
  funnel: { stage: string; count: number }[];
  acquisition_series: { month: string; count: number }[];
  recent_activity: { id: string; action: string; summary: string; actor_email: string; created_at: string }[];
  latest_researched: Business[];
  high_priority_opportunities: Business[];
  follow_ups_due: { id: string; business_id: string; business_name: string; channel: string; title: string; due_at: string; status: string }[];
  campaigns: { id: string; name: string; status: string; total_recipients: number; sent_count: number; replied_count: number }[];
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
