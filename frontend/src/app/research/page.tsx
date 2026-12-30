"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Play, ScanSearch } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DemoBadge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  inputClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { formatShortDate, type Business } from "@/lib/types";

export default function ResearchPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBiz, setSelectedBiz] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const [rRes, bRes] = await Promise.all([
        apiFetch<{ reports: any[] }>("/research/reports"),
        apiFetch<{ businesses: Business[] }>("/businesses?include_demo=true"),
      ]);
      setReports(rRes.reports);
      setBusinesses(bRes.businesses);
      if (!selectedBiz && bRes.businesses.length > 0) setSelectedBiz(bRes.businesses[0].id);
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRun() {
    if (!selectedBiz) return;
    setRunning(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<any>("/research/run", {
        method: "POST",
        body: JSON.stringify({ business_id: selectedBiz, max_pages: 5 }),
      });
      setNotice(`Research report created (provider: ${res.provider_used}).`);
      load();
    } catch (err: any) {
      setError(err.message || "Research failed.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="AI Business Research"
        description="SSRF-safe multi-page website analysis paired with evidence classification and Ollama/OpenAI synthesis."
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      <Card className="p-4 mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <select
          value={selectedBiz}
          onChange={(e) => setSelectedBiz(e.target.value)}
          className={`${inputClass} flex-1`}
        >
          <option value="">Select a business to research…</option>
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.city || "—"}){b.is_demo ? " [DEMO]" : ""}
            </option>
          ))}
        </select>
        <Button variant="primary" loading={running} disabled={!selectedBiz} onClick={handleRun}>
          <Play className="w-3.5 h-3.5" /> Run Website & AI Research
        </Button>
      </Card>

      <Card className="overflow-hidden">
        {reports.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-[11px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Business</th>
                  <th className="text-left px-4 py-2.5 font-medium">Summary</th>
                  <th className="text-left px-4 py-2.5 font-medium">Provider</th>
                  <th className="text-left px-4 py-2.5 font-medium">Quality</th>
                  <th className="text-left px-4 py-2.5 font-medium">Priority / Conf.</th>
                  <th className="text-left px-4 py-2.5 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {reports.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F9FAFB]">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link href={`/leads/${r.business_id}`} className="font-medium text-[#101828] hover:text-[#059669]">
                        {r.business_name}
                      </Link>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-[#667085]">{r.city}</span>
                        {r.is_demo && <DemoBadge />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#475467] max-w-[380px]">
                      <div className="line-clamp-2">{r.consultant_summary}</div>
                      <div className="text-[11px] text-[#98A2B3] mt-0.5">{r.evidence_count} evidence items</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="slate">{r.provider_used}</Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[12px]">
                      {r.website_quality_score !== null ? `${r.website_quality_score}/100` : "Unknown"}
                    </td>
                    <td className="px-4 py-3 text-[12px] tabular-nums">
                      <span className="font-semibold text-[#101828]">{r.priority_score}</span>
                      <span className="text-[#98A2B3]"> / {r.confidence_score}%</span>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#667085] whitespace-nowrap">
                      {formatShortDate(r.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<ScanSearch className="w-5 h-5" />}
            title="No research reports yet"
            description="Select any business from the Lead Database above and run the Website Intelligence & AI Business Analysis agents."
          />
        )}
      </Card>
    </AppShell>
  );
}
