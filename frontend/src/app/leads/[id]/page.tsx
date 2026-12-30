"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ExternalLink, MessageSquareText, PhoneCall, ScanSearch } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DemoBadge,
  EmptyState,
  ErrorBanner,
  EvidenceBadge,
  PageHeader,
  PriorityBadge,
  inputClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { PIPELINE_STAGES, formatShortDate } from "@/lib/types";

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [lead, setLead] = useState<any>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [runningResearch, setRunningResearch] = useState(false);

  async function load() {
    if (!id) return;
    try {
      const data = await apiFetch<any>(`/businesses/${id}`);
      setLead(data);
    } catch (err: any) {
      setError(err.message || "Could not load business profile.");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function runResearch() {
    if (!id) return;
    setRunningResearch(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<any>("/research/run", {
        method: "POST",
        body: JSON.stringify({ business_id: id, max_pages: 5 }),
      });
      setNotice(
        `Research complete (provider: ${res.provider_used}). Generated ${res.recommendations_count} ranked Optivra service recommendation(s).`
      );
      load();
    } catch (err: any) {
      setError(err.message || "Research failed.");
    } finally {
      setRunningResearch(false);
    }
  }

  async function changeStage(stage: string) {
    try {
      await apiFetch(`/pipeline/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ stage }),
      });
      setNotice(`Pipeline stage updated to '${stage}'.`);
      load();
    } catch (err: any) {
      setError(err.message || "Failed to update stage.");
    }
  }

  if (!lead) {
    return (
      <AppShell>
        <Link href="/leads" className="inline-flex items-center gap-1 text-[12px] text-[#475467] mb-4 hover:text-[#101828]">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Lead Database
        </Link>
        {error ? <ErrorBanner message={error} /> : <Card className="p-8 text-[13px] text-[#667085]">Loading business profile…</Card>}
      </AppShell>
    );
  }

  const latestReport = lead.research_reports?.[0];
  const latestSite = lead.websites?.[0];

  return (
    <AppShell>
      <Link href="/leads" className="inline-flex items-center gap-1 text-[12px] text-[#475467] mb-3 hover:text-[#101828]">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Lead Database
      </Link>

      <PageHeader
        title={lead.name}
        description={`${lead.industry || "Business"} · ${lead.city || "—"}, ${lead.country} · Source: ${lead.source_provider}`}
        actions={
          <>
            {lead.is_demo && <DemoBadge />}
            <PriorityBadge priority={lead.priority} />
            <select
              value={lead.stage}
              onChange={(e) => changeStage(e.target.value)}
              className={`${inputClass} w-[160px] h-8`}
            >
              {PIPELINE_STAGES.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
            <Button variant="primary" loading={runningResearch} onClick={runResearch}>
              <ScanSearch className="w-3.5 h-3.5" /> Run AI Research
            </Button>
            <Link href={`/outreach?business=${lead.id}`}>
              <Button variant="secondary">
                <MessageSquareText className="w-3.5 h-3.5" /> Outreach Studio
              </Button>
            </Link>
            <Link href={`/calling?business=${lead.id}`}>
              <Button variant="secondary">
                <PhoneCall className="w-3.5 h-3.5" /> Call Assistant
              </Button>
            </Link>
          </>
        }
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left summary column */}
        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-[#101828] mb-3">Profile & Source</h2>
            <dl className="space-y-2 text-[12px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Website</dt>
                <dd className="text-right truncate">
                  {lead.website_url ? (
                    <a href={lead.website_url} target="_blank" rel="noreferrer" className="text-[#059669] hover:underline inline-flex items-center gap-1">
                      {lead.domain || lead.website_url} <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-[#98A2B3]">Not on file</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Lead Score</dt>
                <dd className="font-semibold tabular-nums text-[#101828]">{lead.lead_score} / 100</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Verification</dt>
                <dd><Badge>{lead.verification_status}</Badge></dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Discovered</dt>
                <dd className="text-[#344054]">{formatShortDate(lead.discovered_at)}</dd>
              </div>
              <div className="pt-2 border-t border-[#EAECF0]">
                <dt className="text-[#667085] mb-1">Address</dt>
                <dd className="text-[#344054]">{lead.address || "Not recorded"}</dd>
              </div>
              {lead.description && (
                <div className="pt-2 border-t border-[#EAECF0]">
                  <dt className="text-[#667085] mb-1">Description</dt>
                  <dd className="text-[#344054] leading-5">{lead.description}</dd>
                </div>
              )}
            </dl>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-[#101828] mb-3">
              Contacts ({lead.contacts?.length || 0})
            </h2>
            {lead.contacts?.length > 0 ? (
              <div className="space-y-2.5 text-[12px]">
                {lead.contacts.map((c: any) => (
                  <div key={c.id} className="p-2.5 rounded-md border border-[#EAECF0] bg-[#F9FAFB]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#101828] break-all">{c.contact_value}</span>
                      <Badge tone={c.verification_status === "verified" ? "emerald" : "neutral"}>
                        {c.contact_type}
                      </Badge>
                    </div>
                    <div className="text-[#667085] mt-1">
                      Status: {c.verification_status}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#667085]">
                No public email or phone verified yet. Never fabricated.
              </p>
            )}
          </Card>

          {latestSite && (
            <Card className="p-4">
              <h2 className="text-[13px] font-semibold text-[#101828] mb-3">Website Signals</h2>
              <div className="space-y-2 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-[#667085]">Crawl status</span>
                  <Badge tone={latestSite.crawl_status === "success" ? "emerald" : "amber"}>
                    {latestSite.crawl_status}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#667085]">HTTPS</span>
                  <span>{latestSite.is_https === true ? "Yes" : latestSite.is_https === false ? "No" : "Unknown"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#667085]">Viewport meta</span>
                  <span>{latestSite.has_viewport_meta === true ? "Present" : latestSite.has_viewport_meta === false ? "Missing" : "Unknown"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#667085]">Load time</span>
                  <span className="tabular-nums">{latestSite.load_time_ms ? `${latestSite.load_time_ms} ms` : "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#667085]">Pages inspected</span>
                  <span className="tabular-nums">{latestSite.page_count_crawled}</span>
                </div>
                {latestSite.tech_signals?.length > 0 && (
                  <div className="pt-2 border-t border-[#EAECF0] flex flex-wrap gap-1">
                    {latestSite.tech_signals.map((t: string) => (
                      <Badge key={t} tone="slate">{t}</Badge>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>

        {/* Right intelligence column */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-[14px] font-semibold text-[#101828]">AI Research Report</h2>
              {latestReport && (
                <div className="flex items-center gap-2">
                  <Badge tone="slate">Provider: {latestReport.provider_used}</Badge>
                  <Badge tone="emerald">Confidence {latestReport.confidence_score}%</Badge>
                </div>
              )}
            </div>

            {latestReport ? (
              <div className="space-y-4 text-[13px]">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#667085] font-semibold mb-1">
                    Consultant Summary
                  </div>
                  <p className="text-[#344054] leading-5">{latestReport.consultant_summary}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EAECF0]">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#667085] font-semibold mb-1">
                      Suggested Sales Approach
                    </div>
                    <p className="text-[#344054] leading-5">{latestReport.suggested_sales_approach}</p>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-[#667085] font-semibold mb-1">
                      Enquiry & UX Signals
                    </div>
                    <p className="text-[#344054] leading-5">{latestReport.enquiry_process}</p>
                    <p className="text-[#667085] text-[12px] mt-1">{latestReport.ux_summary}</p>
                  </div>
                </div>

                {latestReport.evidence?.length > 0 && (
                  <div className="pt-3 border-t border-[#EAECF0]">
                    <div className="text-[11px] uppercase tracking-wider text-[#667085] font-semibold mb-2">
                      Classified Evidence ({latestReport.evidence.length})
                    </div>
                    <div className="space-y-2">
                      {latestReport.evidence.map((ev: any) => (
                        <div key={ev.id} className="p-2.5 rounded-md border border-[#EAECF0] bg-[#F9FAFB]">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium text-[#101828] text-[12px]">{ev.claim}</span>
                            <EvidenceBadge classification={ev.classification} />
                          </div>
                          {ev.evidence_snippet && (
                            <p className="text-[11px] text-[#667085] mt-1">{ev.evidence_snippet}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                icon={<ScanSearch className="w-5 h-5" />}
                title="Research report not generated yet"
                description="Run AI Research to inspect public website pages, classify findings strictly, and rank relevant Optivra services."
                action={
                  <Button variant="primary" loading={runningResearch} onClick={runResearch}>
                    Run AI Research
                  </Button>
                }
              />
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-[14px] font-semibold text-[#101828] mb-3">
              Recommended Optivra Services ({lead.recommendations?.length || 0})
            </h2>
            {lead.recommendations?.length > 0 ? (
              <div className="space-y-3">
                {lead.recommendations.map((rec: any) => (
                  <div key={rec.id} className="p-3.5 rounded-lg border border-[#E4E7EC]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-[13px] text-[#101828]">
                        #{rec.rank} · {rec.service_name}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="emerald">Priority {rec.priority_score}</Badge>
                        <Badge tone="slate">Confidence {rec.confidence_score}%</Badge>
                      </div>
                    </div>
                    <p className="text-[12px] text-[#344054] mt-1.5 leading-5">{rec.relevance_reason}</p>
                    <div className="text-[12px] text-[#667085] mt-1">
                      <strong className="text-[#475467]">Benefit:</strong> {rec.expected_benefits}
                    </div>
                    <div className="text-[12px] text-[#667085] mt-0.5">
                      <strong className="text-[#475467]">Approach:</strong> {rec.suggested_approach}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#667085]">
                Only relevant Optivra services will be recommended after running research.
              </p>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
