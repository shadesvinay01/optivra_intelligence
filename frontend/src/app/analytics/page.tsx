"use client";

import React, { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Card, EmptyState, ErrorBanner, PageHeader, StatCard } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { STAGE_LABEL_MAP, formatINR, type OverviewResponse } from "@/lib/types";

export default function AnalyticsPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [opps, setOpps] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch<OverviewResponse>("/dashboard/overview?include_demo=false"),
      apiFetch<{ opportunities: any[] }>("/opportunities?include_demo=false"),
    ])
      .then(([ov, op]) => {
        setData(ov);
        setOpps(op.opportunities);
      })
      .catch((err) => setError(err.message || ""));
  }, []);

  const m = data?.metrics;
  const researchedRate =
    m && m.total_discovered > 0
      ? `${Math.round((m.total_researched / m.total_discovered) * 100)}%`
      : "0%";
  const replyRate =
    m && m.emails_sent > 0
      ? `${Math.round((m.replies_received / m.emails_sent) * 100)}%`
      : "0%";

  const serviceCounts: Record<string, number> = {};
  for (const o of opps) {
    serviceCounts[o.service_name] = (serviceCounts[o.service_name] || 0) + 1;
  }
  const rankedServices = Object.entries(serviceCounts).sort((a, b) => b[1] - a[1]);
  const maxSvc = Math.max(1, ...rankedServices.map((x) => x[1]));

  return (
    <AppShell>
      <PageHeader
        title="Analytics"
        description="Live conversion and service-demand metrics calculated exclusively from non-DEMO production records."
      />

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatCard label="Research coverage" value={researchedRate} hint={`${m?.total_researched ?? 0} / ${m?.total_discovered ?? 0}`} />
        <StatCard label="Email reply rate" value={replyRate} hint={`${m?.replies_received ?? 0} / ${m?.emails_sent ?? 0}`} />
        <StatCard label="Deals won" value={m?.deals_won ?? 0} />
        <StatCard label="Active pipeline value" value={formatINR(m?.pipeline_value ?? 0)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Recommended Service Demand</h2>
          {rankedServices.length > 0 ? (
            <div className="space-y-2.5">
              {rankedServices.map(([name, count]) => (
                <div key={name} className="flex items-center gap-3 text-[12px]">
                  <div className="w-[180px] text-[#344054] truncate">{name}</div>
                  <div className="flex-1 h-2 bg-[#F2F4F7] rounded-full overflow-hidden">
                    <div className="h-full bg-[#059669] rounded-full" style={{ width: `${(count / maxSvc) * 100}%` }} />
                  </div>
                  <div className="w-8 text-right font-medium tabular-nums text-[#101828]">{count}</div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No service recommendations yet"
              description="Run research on live leads to see which Optivra services match your market best."
            />
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Stage Breakdown (Live Only)</h2>
          {data && m && m.total_discovered > 0 ? (
            <div className="grid grid-cols-2 gap-2 text-[12px]">
              {data.funnel.map((f) => (
                <div key={f.stage} className="px-3 py-2 rounded-md border border-[#EAECF0] bg-[#F9FAFB] flex items-center justify-between">
                  <span className="text-[#475467]">{STAGE_LABEL_MAP[f.stage] || f.stage}</span>
                  <span className="font-semibold tabular-nums text-[#101828]">{f.count}</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No live pipeline data"
              description="Real funnel breakdown populates once live businesses enter the CRM."
            />
          )}
        </Card>
      </div>
    </AppShell>
  );
}
