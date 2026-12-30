"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PhoneCall } from "lucide-react";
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
  labelClass,
  textareaClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { formatShortDate, type Business } from "@/lib/types";

function CallingInner() {
  const sp = useSearchParams();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [bizId, setBizId] = useState(sp.get("business") || "");
  const [brief, setBrief] = useState<any>(null);
  const [calls, setCalls] = useState<any[]>([]);

  const [phone, setPhone] = useState("");
  const [outcome, setOutcome] = useState("completed");
  const [notes, setNotes] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextDate, setNextDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    try {
      const [bRes, cRes] = await Promise.all([
        apiFetch<{ businesses: Business[] }>("/businesses?include_demo=true"),
        apiFetch<{ calls: any[] }>("/calls"),
      ]);
      setBusinesses(bRes.businesses);
      setCalls(cRes.calls);
      if (!bizId && bRes.businesses.length > 0) setBizId(bRes.businesses[0].id);
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!bizId) return;
    apiFetch<any>(`/calls/brief/${bizId}`)
      .then((res) => {
        setBrief(res);
        setPhone(res.phone_numbers?.[0] || "");
      })
      .catch(() => setBrief(null));
  }, [bizId]);

  async function handleLogCall(e: React.FormEvent) {
    e.preventDefault();
    if (!bizId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiFetch("/calls", {
        method: "POST",
        body: JSON.stringify({
          business_id: bizId,
          phone_number: phone,
          outcome,
          notes,
          next_action: nextAction,
          next_follow_up_at: nextDate ? new Date(nextDate).toISOString() : null,
        }),
      });
      setNotes("");
      setNextAction("");
      setNextDate("");
      setNotice("Call outcome logged and pipeline updated.");
      loadAll();
    } catch (err: any) {
      setError(err.message || "Failed to log call.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Calling Assistant"
        description="Structured research briefs and call outcome logging for human sales calls (no automated voice calls)."
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      <Card className="p-4 mb-5">
        <label className={labelClass}>Active Call Lead</label>
        <select value={bizId} onChange={(e) => setBizId(e.target.value)} className={inputClass}>
          <option value="">Select a business…</option>
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.city || "—"}){b.is_demo ? " [DEMO]" : ""}
            </option>
          ))}
        </select>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Call brief */}
        <div className="lg:col-span-2 space-y-4">
          {brief ? (
            <Card className="p-5 space-y-4 text-[13px]">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EAECF0]">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[16px] font-semibold text-[#101828]">{brief.business_name}</h2>
                    {brief.is_demo && <DemoBadge />}
                  </div>
                  <div className="text-[12px] text-[#667085] mt-0.5">
                    {brief.industry} · {brief.city} · Phone: {brief.phone_numbers?.join(", ") || "Not on file"}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-[#667085] mb-1">Overview & Research Summary</div>
                <p className="text-[#344054] leading-5">{brief.research_summary}</p>
              </div>

              {brief.recommended_services?.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-[#667085] mb-1.5">Recommended Services</div>
                  <div className="flex flex-wrap gap-1.5">
                    {brief.recommended_services.map((s: any, i: number) => (
                      <Badge key={i} tone="emerald">{s.service_name} ({s.priority_score})</Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-md bg-[#F9FAFB] border border-[#EAECF0] whitespace-pre-line leading-5 text-[#344054]">
                <div className="text-[11px] uppercase tracking-wider font-semibold text-[#667085] mb-1">Personalized Pitch & Opening</div>
                {brief.personalized_pitch}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-md border border-[#EAECF0] whitespace-pre-line text-[12px] leading-5 text-[#344054]">
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-[#667085] mb-1">Discovery Questions</div>
                  {brief.discovery_questions}
                </div>
                <div className="p-3 rounded-md border border-[#EAECF0] whitespace-pre-line text-[12px] leading-5 text-[#344054]">
                  <div className="text-[11px] uppercase tracking-wider font-semibold text-[#667085] mb-1">Objection Handling</div>
                  {brief.objection_handling}
                </div>
              </div>
            </Card>
          ) : (
            <Card>
              <EmptyState icon={<PhoneCall className="w-5 h-5" />} title="Select a lead for call briefing" description="Opening statement, discovery questions, and objection handling load automatically from lead research." />
            </Card>
          )}
        </div>

        {/* Log form + history */}
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Log Call Outcome</h2>
            <form onSubmit={handleLogCall} className="space-y-3">
              <div>
                <label className={labelClass}>Phone Number</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} placeholder="+91 ..." />
              </div>
              <div>
                <label className={labelClass}>Outcome</label>
                <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className={inputClass}>
                  <option value="completed">Call completed</option>
                  <option value="no_answer">No answer</option>
                  <option value="callback_requested">Call back requested</option>
                  <option value="interested">Interested</option>
                  <option value="not_interested">Not interested</option>
                  <option value="wrong_number">Wrong number</option>
                  <option value="meeting_scheduled">Meeting scheduled</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Call Notes</label>
                <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={textareaClass} placeholder="Key takeaways…" />
              </div>
              <div>
                <label className={labelClass}>Next Action</label>
                <input value={nextAction} onChange={(e) => setNextAction(e.target.value)} className={inputClass} placeholder="e.g. Send proposal deck" />
              </div>
              <div>
                <label className={labelClass}>Next Follow-up Date</label>
                <input type="datetime-local" value={nextDate} onChange={(e) => setNextDate(e.target.value)} className={inputClass} />
              </div>
              <Button type="submit" variant="primary" loading={saving} disabled={!bizId} className="w-full">
                Save Call Log
              </Button>
            </form>
          </Card>

          <Card className="p-4">
            <h2 className="text-[13px] font-semibold text-[#101828] mb-2">Recent Calls ({calls.length})</h2>
            {calls.length > 0 ? (
              <div className="divide-y divide-[#EAECF0] text-[12px]">
                {calls.slice(0, 8).map((c) => (
                  <div key={c.id} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#101828] truncate">{c.business_name}</span>
                      <Badge tone={c.outcome === "interested" || c.outcome === "meeting_scheduled" ? "emerald" : c.outcome === "not_interested" ? "red" : "neutral"}>
                        {c.outcome.replace("_", " ")}
                      </Badge>
                    </div>
                    <div className="text-[#667085] mt-0.5">{formatShortDate(c.called_at)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#667085]">No calls logged yet.</p>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

export default function CallingPage() {
  return (
    <Suspense fallback={<AppShell><Card className="p-6 text-[13px] text-[#667085]">Loading Calling Assistant…</Card></AppShell>}>
      <CallingInner />
    </Suspense>
  );
}
