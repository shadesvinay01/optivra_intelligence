"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Plus } from "lucide-react";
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
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { formatShortDate, type Business } from "@/lib/types";

export default function FollowUpsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [bizId, setBizId] = useState("");
  const [channel, setChannel] = useState("email");
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const [fRes, bRes] = await Promise.all([
        apiFetch<{ follow_ups: any[] }>("/follow-ups"),
        apiFetch<{ businesses: Business[] }>("/businesses?include_demo=true"),
      ]);
      setItems(fRes.follow_ups);
      setBusinesses(bRes.businesses);
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<any>("/follow-ups", {
        method: "POST",
        body: JSON.stringify({
          business_id: bizId,
          channel,
          title,
          due_at: new Date(dueAt).toISOString(),
          requires_approval: true,
        }),
      });
      setTitle("");
      setDueAt("");
      setNotice(
        res.eligible
          ? "Follow-up scheduled (awaiting approval)."
          : `Follow-up blocked automatically: ${res.eligibility_reason}`
      );
      load();
    } catch (err: any) {
      setError(err.message || "Could not schedule follow-up.");
    }
  }

  async function setStatus(id: string, status: string) {
    try {
      await apiFetch(`/follow-ups/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      load();
    } catch (err: any) {
      setError(err.message || "Status update failed.");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Follow-up Manager"
        description="Automated eligibility checks prevent follow-ups after replies, unsubscribes, bounces, or explicit rejections."
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      <Card className="p-4 mb-5">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className={labelClass}>Business</label>
            <select required value={bizId} onChange={(e) => setBizId(e.target.value)} className={inputClass}>
              <option value="">Select…</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Channel</label>
            <select value={channel} onChange={(e) => setChannel(e.target.value)} className={inputClass}>
              <option value="email">Email</option>
              <option value="call">Call</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="linkedin">LinkedIn</option>
              <option value="meeting">Meeting</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Task Title</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} placeholder="Send follow-up #1" />
          </div>
          <div>
            <label className={labelClass}>Due Date</label>
            <input required type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className={inputClass} />
          </div>
          <Button type="submit" variant="primary">
            <Plus className="w-3.5 h-3.5" /> Schedule
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        {items.length > 0 ? (
          <div className="divide-y divide-[#EAECF0]">
            {items.map((f) => (
              <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-semibold text-[#101828]">{f.title}</span>
                    {f.is_demo && <DemoBadge />}
                    <Badge tone="slate">{f.channel}</Badge>
                    <Badge tone={f.eligible ? "emerald" : "red"}>
                      {f.eligible ? "Eligible" : "Blocked"}
                    </Badge>
                  </div>
                  <div className="text-[12px] text-[#667085] mt-0.5">
                    {f.business_name} · Due {formatShortDate(f.due_at)} · {f.eligibility_reason}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge>{f.status}</Badge>
                  {f.eligible && f.status === "pending" && (
                    <Button size="xs" variant="primary" onClick={() => setStatus(f.id, "approved")}>
                      Approve
                    </Button>
                  )}
                  {f.status !== "completed" && f.status !== "cancelled" && (
                    <Button size="xs" onClick={() => setStatus(f.id, "completed")}>
                      <CheckCircle2 className="w-3 h-3" /> Complete
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarClock className="w-5 h-5" />}
            title="No follow-ups scheduled"
            description="Schedule reminders manually above or automatically when logging calls."
          />
        )}
      </Card>
    </AppShell>
  );
}
