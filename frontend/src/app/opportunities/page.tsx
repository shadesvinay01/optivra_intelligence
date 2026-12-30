"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Lightbulb } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, DemoBadge, EmptyState, ErrorBanner, PageHeader, inputClass } from "@/components/ui";
import { apiFetch } from "@/lib/api";

export default function OpportunitiesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [serviceFilter, setServiceFilter] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ opportunities: any[] }>("/opportunities")
      .then((res) => setItems(res.opportunities))
      .catch((err) => setError(err.message || ""));
  }, []);

  const serviceOptions = Array.from(new Set(items.map((i) => i.service_name))).sort();
  const filtered = serviceFilter ? items.filter((i) => i.service_name === serviceFilter) : items;

  return (
    <AppShell>
      <PageHeader
        title="Opportunity Intelligence"
        description="Ranked Optivra service recommendations matched strictly to verified business signals and industry fit."
        actions={
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className={`${inputClass} w-[220px] h-8`}
          >
            <option value="">All recommended services</option>
            {serviceOptions.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        }
      />

      {error && <ErrorBanner message={error} />}

      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((op) => (
            <Card key={op.id} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link href={`/leads/${op.business_id}`} className="text-[14px] font-semibold text-[#101828] hover:text-[#059669]">
                      {op.business_name}
                    </Link>
                    <div className="flex items-center gap-2 mt-0.5 text-[12px] text-[#667085]">
                      <span>{op.city} · {op.industry}</span>
                      {op.is_demo && <DemoBadge />}
                    </div>
                  </div>
                  <Badge tone="emerald">Priority {op.priority_score}</Badge>
                </div>

                <div className="mt-3 p-2.5 rounded-md bg-[#F9FAFB] border border-[#EAECF0]">
                  <div className="text-[12px] font-semibold text-[#065F46]">
                    #{op.rank} Recommended: {op.service_name}
                  </div>
                  <p className="text-[12px] text-[#344054] mt-1 leading-5">{op.relevance_reason}</p>
                </div>

                <div className="mt-2.5 space-y-1 text-[12px] text-[#475467]">
                  <div><strong className="text-[#344054]">Benefits:</strong> {op.expected_benefits}</div>
                  <div><strong className="text-[#344054]">Approach:</strong> {op.suggested_approach}</div>
                  <div className="text-[#667085]"><strong>Evidence:</strong> {op.supporting_evidence}</div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#EAECF0] flex items-center justify-between text-[12px]">
                <span className="text-[#667085]">Confidence: {op.confidence_score}%</span>
                <Link href={`/outreach?business=${op.business_id}`} className="font-medium text-[#059669] hover:underline">
                  Draft outreach →
                </Link>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<Lightbulb className="w-5 h-5" />}
            title="No opportunities ranked yet"
            description="Run AI Business Research on leads to generate consultant-style recommendations from Optivra's 17-service catalogue."
          />
        </Card>
      )}
    </AppShell>
  );
}
