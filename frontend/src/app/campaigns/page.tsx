"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, Plus, Send, ShieldBan, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  inputClass,
  labelClass,
  textareaClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { formatShortDate, type Business } from "@/lib/types";

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [smtpReady, setSmtpReady] = useState(false);
  const [dailyLimit, setDailyLimit] = useState(50);
  const [sentToday, setSentToday] = useState(0);
  const [events, setEvents] = useState<any[]>([]);
  const [suppression, setSuppression] = useState<any[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);

  const [campName, setCampName] = useState("");
  const [sendBiz, setSendBiz] = useState("");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [supEmail, setSupEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const [cRes, eRes, sRes, bRes] = await Promise.all([
        apiFetch<any>("/campaigns"),
        apiFetch<{ events: any[] }>("/emails/events"),
        apiFetch<{ entries: any[] }>("/emails/suppression"),
        apiFetch<{ businesses: Business[] }>("/businesses?include_demo=true"),
      ]);
      setCampaigns(cRes.campaigns);
      setSmtpReady(cRes.smtp_ready);
      setDailyLimit(cRes.daily_limit);
      setSentToday(cRes.sent_today);
      setEvents(eRes.events);
      setSuppression(sRes.entries);
      setBusinesses(bRes.businesses);
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/campaigns", {
        method: "POST",
        body: JSON.stringify({ name: campName, daily_limit: dailyLimit, business_ids: [] }),
      });
      setCampName("");
      setNotice("Draft campaign created in human-approval mode.");
      load();
    } catch (err: any) {
      setError(err.message || "Could not create campaign.");
    }
  }

  async function handleApproveCampaign(id: string) {
    try {
      await apiFetch(`/campaigns/${id}/approve`, { method: "POST" });
      setNotice("Campaign approved.");
      load();
    } catch (err: any) {
      setError(err.message || "Approval failed.");
    }
  }

  async function handleSendSingle(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<any>("/emails/send", {
        method: "POST",
        body: JSON.stringify({
          business_id: sendBiz,
          recipient_email: recipient,
          subject,
          body,
          dry_run: dryRun,
        }),
      });
      setNotice(res.is_test_mode ? `TEST MODE: ${res.detail}` : `Sent successfully (${res.detail}).`);
      setSubject("");
      setBody("");
      load();
    } catch (err: any) {
      setError(err.message || "Send blocked or failed.");
    }
  }

  async function handleAddSuppression(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/emails/suppression", {
        method: "POST",
        body: JSON.stringify({ email: supEmail, reason: "unsubscribed" }),
      });
      setSupEmail("");
      setNotice("Added address to suppression list.");
      load();
    } catch (err: any) {
      setError(err.message || "Failed to suppress email.");
    }
  }

  async function handleRemoveSuppression(id: string) {
    try {
      await apiFetch(`/emails/suppression/${id}`, { method: "DELETE" });
      load();
    } catch (err: any) {
      setError(err.message || "Failed to remove entry.");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Email Campaigns & SMTP"
        description="Human-approval-by-default email automation with encrypted server-side SMTP, daily limits, and suppression enforcement."
        actions={
          <>
            <Badge tone={smtpReady ? "emerald" : "amber"}>
              {smtpReady ? "SMTP Configured" : "SMTP Not Configured"}
            </Badge>
            <Badge tone="slate">Daily Usage: {sentToday}/{dailyLimit}</Badge>
            <Link href="/integrations">
              <Button variant="secondary">Configure SMTP</Button>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        {/* Individual send / preview */}
        <Card className="p-5">
          <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Preview & Send Email</h2>
          <form onSubmit={handleSendSingle} className="space-y-3">
            <div>
              <label className={labelClass}>Business</label>
              <select
                required
                value={sendBiz}
                onChange={(e) => {
                  const id = e.target.value;
                  setSendBiz(id);
                  const found = businesses.find((b) => b.id === id);
                  if (found?.primary_email) setRecipient(found.primary_email);
                }}
                className={inputClass}
              >
                <option value="">Select business…</option>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Recipient Email</label>
              <input required type="email" value={recipient} onChange={(e) => setRecipient(e.target.value)} className={inputClass} placeholder="contact@business.com" />
            </div>
            <div>
              <label className={labelClass}>Subject</label>
              <input required value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Body</label>
              <textarea required rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={textareaClass} />
            </div>
            <label className="flex items-center gap-2 text-[12px] text-[#475467] cursor-pointer">
              <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} className="accent-[#059669]" />
              Local test mode (dry run — validates & logs without external SMTP send)
            </label>
            <Button type="submit" variant="primary" size="md">
              <Send className="w-3.5 h-3.5" /> {dryRun ? "Run Preview Test" : "Send via SMTP"}
            </Button>
          </form>
        </Card>

        {/* Campaigns + Suppression */}
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Campaign Queue</h2>
            <form onSubmit={handleCreateCampaign} className="flex gap-2 mb-4">
              <input
                required
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="New campaign name…"
                className={inputClass}
              />
              <Button type="submit" variant="secondary">
                <Plus className="w-3.5 h-3.5" /> Create
              </Button>
            </form>
            {campaigns.length > 0 ? (
              <div className="divide-y divide-[#EAECF0] text-[13px]">
                {campaigns.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-[#101828] truncate">{c.name}</div>
                      <div className="text-[11px] text-[#667085]">
                        Limit {c.daily_limit}/day · {c.sent_count} sent · {c.replied_count} replies
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={c.status === "approved" ? "emerald" : "slate"}>{c.status}</Badge>
                      {c.status === "draft" && (
                        <Button size="xs" variant="primary" onClick={() => handleApproveCampaign(c.id)}>
                          Approve
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={<Mail className="w-4 h-4" />} title="No campaigns yet" description="Create a campaign in human-approval mode before queuing approved outreach." />
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-[14px] font-semibold text-[#101828] mb-3 flex items-center gap-2">
              <ShieldBan className="w-4 h-4 text-[#667085]" /> Suppression / Unsubscribe List
            </h2>
            <form onSubmit={handleAddSuppression} className="flex gap-2 mb-3">
              <input required type="email" value={supEmail} onChange={(e) => setSupEmail(e.target.value)} placeholder="Add opt-out email…" className={inputClass} />
              <Button type="submit" variant="secondary">Add</Button>
            </form>
            {suppression.length > 0 ? (
              <div className="divide-y divide-[#EAECF0] text-[12px]">
                {suppression.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-medium text-[#101828]">{s.email}</span>
                      <span className="text-[#667085]"> · {s.reason}</span>
                    </div>
                    <button onClick={() => handleRemoveSuppression(s.id)} className="text-[#98A2B3] hover:text-[#B42318] cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#667085]">No suppressed addresses.</p>
            )}
          </Card>
        </div>
      </div>

      {/* Events log */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E4E7EC]">
          <h2 className="text-[14px] font-semibold text-[#101828]">Email Event Log ({events.length})</h2>
        </div>
        {events.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-[11px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">Recipient</th>
                  <th className="text-left px-4 py-2 font-medium">Subject</th>
                  <th className="text-left px-4 py-2 font-medium">Event</th>
                  <th className="text-left px-4 py-2 font-medium">Mode</th>
                  <th className="text-left px-4 py-2 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-4 py-2 text-[#101828]">{ev.recipient_email}</td>
                    <td className="px-4 py-2 text-[#475467]">{ev.subject}</td>
                    <td className="px-4 py-2">
                      <Badge tone={ev.event_type === "sent" || ev.event_type === "delivered" ? "emerald" : "red"}>
                        {ev.event_type}
                      </Badge>
                    </td>
                    <td className="px-4 py-2">{ev.is_test_mode ? <Badge tone="amber">TEST</Badge> : "Live"}</td>
                    <td className="px-4 py-2 text-[#667085]">{formatShortDate(ev.occurred_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No email events recorded" description="Sent emails, dry-run validations, bounces, and failures appear here." />
        )}
      </Card>
    </AppShell>
  );
}
