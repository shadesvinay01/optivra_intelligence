"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { KanbanSquare, Table as TableIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  DemoBadge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  PriorityBadge,
  inputClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { PIPELINE_STAGES, STAGE_LABEL_MAP, formatINR } from "@/lib/types";

export default function CrmPage() {
  const [items, setItems] = useState<any[]>([]);
  const [view, setView] = useState<"kanban" | "table">("kanban");
  const [includeDemo, setIncludeDemo] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    try {
      const res = await apiFetch<{ items: any[] }>(`/pipeline?include_demo=${includeDemo}`);
      setItems(res.items);
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [includeDemo]);

  async function updateStage(businessId: string, stage: string) {
    try {
      await apiFetch(`/pipeline/${businessId}`, {
        method: "PATCH",
        body: JSON.stringify({ stage }),
      });
      load();
    } catch (err: any) {
      setError(err.message || "Failed to update stage.");
    }
  }

  async function updateValue(businessId: string, deal_value: number) {
    try {
      await apiFetch(`/pipeline/${businessId}`, {
        method: "PATCH",
        body: JSON.stringify({ deal_value }),
      });
      load();
    } catch {
      // ignore
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Sales CRM"
        description="12-stage lead-to-client pipeline with Kanban board and structured table view."
        actions={
          <>
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#475467] px-2.5 h-8 rounded-md border border-[#D0D5DD] bg-white cursor-pointer">
              <input type="checkbox" checked={includeDemo} onChange={(e) => setIncludeDemo(e.target.checked)} className="accent-[#059669]" />
              Show DEMO
            </label>
            <div className="inline-flex rounded-md border border-[#D0D5DD] bg-white overflow-hidden">
              <button
                onClick={() => setView("kanban")}
                className={`px-3 h-8 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${view === "kanban" ? "bg-[#ECFDF5] text-[#065F46]" : "text-[#475467]"}`}
              >
                <KanbanSquare className="w-3.5 h-3.5" /> Kanban
              </button>
              <button
                onClick={() => setView("table")}
                className={`px-3 h-8 text-[12px] font-medium inline-flex items-center gap-1.5 border-l border-[#D0D5DD] cursor-pointer ${view === "table" ? "bg-[#ECFDF5] text-[#065F46]" : "text-[#475467]"}`}
              >
                <TableIcon className="w-3.5 h-3.5" /> Table
              </button>
            </div>
          </>
        }
      />

      {error && <ErrorBanner message={error} />}

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<KanbanSquare className="w-5 h-5" />}
            title="Pipeline is empty"
            description="Every discovered or manually added business automatically enters the CRM pipeline."
            action={<Link href="/discovery"><Button variant="primary">Discover Businesses</Button></Link>}
          />
        </Card>
      ) : view === "kanban" ? (
        <div className="overflow-x-auto pb-4">
          <div className="flex gap-3 min-w-max">
            {PIPELINE_STAGES.map((stage) => {
              const stageItems = items.filter((i) => i.stage === stage.key);
              const stageTotal = stageItems.reduce((acc, x) => acc + Number(x.deal_value || 0), 0);
              return (
                <div key={stage.key} className="w-[260px] shrink-0 flex flex-col gap-2">
                  <div className="px-2.5 py-2 rounded-md bg-white border border-[#E4E7EC] flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[12px] font-semibold text-[#101828] truncate">{stage.label}</span>
                      <span className="text-[11px] font-medium px-1.5 py-0.2 rounded bg-[#F2F4F7] text-[#475467] tabular-nums">
                        {stageItems.length}
                      </span>
                    </div>
                    {stageTotal > 0 && (
                      <span className="text-[10px] font-medium text-[#059669] tabular-nums">
                        {formatINR(stageTotal)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 min-h-[120px]">
                    {stageItems.map((it) => (
                      <Card key={it.id} className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-1.5">
                          <Link href={`/leads/${it.business_id}`} className="text-[13px] font-medium text-[#101828] hover:text-[#059669] leading-4">
                            {it.business_name}
                          </Link>
                          {it.is_demo && <DemoBadge />}
                        </div>
                        <div className="text-[11px] text-[#667085]">{it.city} · {it.industry}</div>
                        <div className="flex items-center justify-between gap-2">
                          <PriorityBadge priority={it.priority} />
                          <span className="text-[11px] font-semibold tabular-nums text-[#344054]">
                            {formatINR(it.deal_value)}
                          </span>
                        </div>
                        <select
                          value={it.stage}
                          onChange={(e) => updateStage(it.business_id, e.target.value)}
                          className={`${inputClass} h-7 text-[11px]`}
                        >
                          {PIPELINE_STAGES.map((s) => (
                            <option key={s.key} value={s.key}>{s.label}</option>
                          ))}
                        </select>
                      </Card>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-[11px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Business</th>
                  <th className="text-left px-4 py-2.5 font-medium">Stage</th>
                  <th className="text-left px-4 py-2.5 font-medium">Priority</th>
                  <th className="text-left px-4 py-2.5 font-medium">Deal Value (INR)</th>
                  <th className="text-left px-4 py-2.5 font-medium">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {items.map((it) => (
                  <tr key={it.id} className="hover:bg-[#F9FAFB]">
                    <td className="px-4 py-2.5">
                      <Link href={`/leads/${it.business_id}`} className="font-medium text-[#101828] hover:text-[#059669]">
                        {it.business_name}
                      </Link>
                      <div className="text-[11px] text-[#667085]">{it.city} · {it.industry}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select value={it.stage} onChange={(e) => updateStage(it.business_id, e.target.value)} className={`${inputClass} h-8 w-[160px]`}>
                        {PIPELINE_STAGES.map((s) => (
                          <option key={s.key} value={s.key}>{STAGE_LABEL_MAP[s.key]}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2.5"><PriorityBadge priority={it.priority} /></td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        defaultValue={it.deal_value}
                        onBlur={(e) => updateValue(it.business_id, Number(e.target.value) || 0)}
                        className={`${inputClass} h-8 w-[120px] tabular-nums`}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[#475467]">
                      <Badge>{it.assigned_name}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </AppShell>
  );
}
