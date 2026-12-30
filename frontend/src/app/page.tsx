"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Database, Mail, ScanSearch } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DemoBadge,
  EmptyState,
  PageHeader,
  PriorityBadge,
  StatCard,
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import {
  formatINR,
  formatShortDate,
  STAGE_LABEL_MAP,
  type OverviewResponse,
} from "@/lib/types";

export default function DashboardPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load(withDemo: boolean) {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<OverviewResponse>(
        `/dashboard/overview?include_demo=${withDemo}`
      );
      setData(res);
    } catch (err: any) {
      setError(err.message || "");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(includeDemo);
  }, [includeDemo]);

  const m = data?.metrics;
  const maxFunnel = Math.max(1, ...(data?.funnel || []).map((f) => f.count));
  const maxAcq = Math.max(1, ...(data?.acquisition_series || []).map((s) => s.count));
  const hasAnyData = (m?.total_discovered || 0) > 0;

  return (
    <AppShell>
      <PageHeader
        title="Overview Dashboard"
        description="Live metrics computed strictly from database records. Zero fabricated analytics."
        actions={
          <>
            <label className="inline-flex items-center gap-2 text-[12px] text-[#475467] px-2.5 h-8 rounded-md border border-[#D0D5DD] bg-white cursor-pointer">
              <input
                type="checkbox"
                checked={includeDemo}
                onChange={(e) => setIncludeDemo(e.target.checked)}
                className="accent-[#059669]"
              />
              Include DEMO DATA ({data?.demo_records_available ?? 0})
            </label>
            <Link href="/discovery">
              <Button variant="primary">
                <Compass className="w-3.5 h-3.5" />
                Discover Leads
              </Button>
            </Link>
          </>
        }
      />

      {!loading && error && (
        <Card className="p-6 mb-5">
          <EmptyState
            icon={<Database className="w-5 h-5" />}
            title="Waiting for backend connection"
            description="No analytics are displayed while the FastAPI API is offline. Start the backend server to load real database metrics."
            action={
              <Button onClick={() => load(includeDemo)} variant="secondary">
                Retry connection
              </Button>
            }
          />
        </Card>
      )}

      {/* Primary KPI Grid — all 12 metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-5">
        <StatCard label="Discovered businesses" value={m?.total_discovered ?? 0} />
        <StatCard label="Researched businesses" value={m?.total_researched ?? 0} />
        <StatCard label="Qualified leads" value={m?.qualified_leads ?? 0} />
        <StatCard label="Contactable leads" value={m?.contactable_leads ?? 0} />
        <StatCard label="Emails sent" value={m?.emails_sent ?? 0} />
        <StatCard label="Emails delivered" value={m?.emails_delivered ?? 0} />
        <StatCard label="Replies received" value={m?.replies_received ?? 0} />
        <StatCard label="Interested prospects" value={m?.interested_prospects ?? 0} />
        <StatCard label="Meetings scheduled" value={m?.meetings_scheduled ?? 0} />
        <StatCard label="Proposals sent" value={m?.proposals_sent ?? 0} />
        <StatCard label="Deals won" value={m?.deals_won ?? 0} />
        <StatCard label="Pipeline value" value={formatINR(m?.pipeline_value ?? 0)} />
      </div>

      {data && !hasAnyData && (
        <Card className="p-6 mb-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#101828]">
                Workspace is empty — start building your pipeline
              </h2>
              <p className="text-[13px] text-[#667085] mt-1">
                Follow these 3 steps to populate Optivra Intelligence with real opportunities:
                1) Run permitted discovery or import a CSV, 2) Execute Website & AI Research,
                3) Generate grounded outreach and approve sends.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Link href="/discovery">
                <Button variant="primary">Run Discovery</Button>
              </Link>
              <Link href="/leads">
                <Button variant="secondary">Import CSV</Button>
              </Link>
              <Link href="/integrations">
                <Button variant="secondary">Configure Integrations</Button>
              </Link>
            </div>
          </div>
        </Card>
      )}

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-5">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[14px] font-semibold text-[#101828]">Lead Acquisition</h2>
              <p className="text-[12px] text-[#667085]">Monthly discovered businesses</p>
            </div>
          </div>
          {data && data.acquisition_series.length > 0 ? (
            <div className="h-[190px] flex items-end gap-3 pt-4 px-1">
              {data.acquisition_series.map((item) => (
                <div key={item.month} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-medium text-[#344054] tabular-nums">
                    {item.count}
                  </span>
                  <div
                    className="w-full max-w-[44px] bg-[#059669] rounded-t"
                    style={{ height: `${Math.max(8, (item.count / maxAcq) * 130)}px` }}
                  />
                  <span className="text-[10px] text-[#667085] truncate">{item.month}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No acquisition history yet"
              description="Monthly bars appear automatically as businesses are discovered or imported."
            />
          )}
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[14px] font-semibold text-[#101828]">Sales Funnel</h2>
              <p className="text-[12px] text-[#667085]">Distribution across pipeline stages</p>
            </div>
            <Link href="/crm" className="text-[12px] font-medium text-[#059669] hover:underline">
              Open CRM
            </Link>
          </div>
          {hasAnyData && data ? (
            <div className="space-y-2">
              {data.funnel
                .filter((f) => f.count > 0 || ["discovered", "researched", "qualified", "contacted", "interested", "won"].includes(f.stage))
                .map((f) => (
                  <div key={f.stage} className="flex items-center gap-3 text-[12px]">
                    <div className="w-[125px] text-[#475467] truncate">
                      {STAGE_LABEL_MAP[f.stage] || f.stage}
                    </div>
                    <div className="flex-1 h-2 bg-[#F2F4F7] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#059669] rounded-full transition-all"
                        style={{ width: `${(f.count / maxFunnel) * 100}%` }}
                      />
                    </div>
                    <div className="w-8 text-right font-medium text-[#101828] tabular-nums">
                      {f.count}
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <EmptyState
              title="Pipeline has no active leads"
              description="Stages populate automatically as businesses move from discovery to won."
            />
          )}
        </Card>
      </div>

      {/* Bottom 2x2 operational panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-semibold text-[#101828]">High-Priority Opportunities</h2>
            <Link href="/opportunities" className="text-[12px] text-[#059669] font-medium hover:underline">
              View all
            </Link>
          </div>
          {data && data.high_priority_opportunities.length > 0 ? (
            <div className="divide-y divide-[#EAECF0]">
              {data.high_priority_opportunities.map((b) => (
                <Link
                  key={b.id}
                  href={`/leads/${b.id}`}
                  className="py-2.5 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] -mx-2 px-2 rounded"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-[#101828] truncate">
                        {b.name}
                      </span>
                      {b.is_demo && <DemoBadge />}
                    </div>
                    <div className="text-[12px] text-[#667085] truncate">
                      {b.city} · {b.top_service || b.industry || "Unassigned"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[12px] font-semibold tabular-nums text-[#344054]">
                      {b.lead_score}
                    </span>
                    <PriorityBadge priority={b.priority} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<ScanSearch className="w-4 h-4" />}
              title="No high-priority opportunities yet"
              description="Run research on discovered businesses to calculate priority and service fit."
            />
          )}
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-semibold text-[#101828]">Latest Researched Businesses</h2>
            <Link href="/research" className="text-[12px] text-[#059669] font-medium hover:underline">
              Research queue
            </Link>
          </div>
          {data && data.latest_researched.length > 0 ? (
            <div className="divide-y divide-[#EAECF0]">
              {data.latest_researched.map((b) => (
                <Link
                  key={b.id}
                  href={`/leads/${b.id}`}
                  className="py-2.5 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] -mx-2 px-2 rounded"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#101828] truncate">{b.name}</div>
                    <div className="text-[12px] text-[#667085] truncate">
                      {b.recommendations_count} recommendation(s) · {b.city}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No research reports generated"
              description="Reports combine SSRF-safe crawl signals with AI analysis."
            />
          )}
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-semibold text-[#101828]">Follow-ups Due</h2>
            <Link href="/follow-ups" className="text-[12px] text-[#059669] font-medium hover:underline">
              Manage
            </Link>
          </div>
          {data && data.follow_ups_due.length > 0 ? (
            <div className="divide-y divide-[#EAECF0]">
              {data.follow_ups_due.map((f) => (
                <div key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#101828] truncate">{f.title}</div>
                    <div className="text-[12px] text-[#667085]">
                      {f.business_name} · {f.channel} · Due {formatShortDate(f.due_at)}
                    </div>
                  </div>
                  <Badge tone="slate">{f.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No pending follow-ups"
              description="Follow-ups scheduled from calls or outreach appear here with eligibility checks."
            />
          )}
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-semibold text-[#101828]">Campaign Performance & Activity</h2>
            <Link href="/campaigns" className="text-[12px] text-[#059669] font-medium hover:underline">
              Campaigns
            </Link>
          </div>
          {data && (data.campaigns.length > 0 || data.recent_activity.length > 0) ? (
            <div className="space-y-3">
              {data.campaigns.map((c) => (
                <div key={c.id} className="p-2.5 rounded-md border border-[#EAECF0] bg-[#F9FAFB] flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[#101828] truncate">{c.name}</span>
                  <span className="text-[#475467] tabular-nums shrink-0">
                    {c.sent_count}/{c.total_recipients} sent · {c.replied_count} replies
                  </span>
                </div>
              ))}
              <div className="divide-y divide-[#EAECF0]">
                {data.recent_activity.slice(0, 5).map((a) => (
                  <div key={a.id} className="py-2 text-[12px]">
                    <div className="text-[#344054]">{a.summary}</div>
                    <div className="text-[#98A2B3] mt-0.5">
                      {a.actor_email} · {formatShortDate(a.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<Mail className="w-4 h-4" />}
              title="No recent activity"
              description="Campaign sends and team audit logs will appear here."
            />
          )}
        </Card>
      </div>
    </AppShell>
  );
}
