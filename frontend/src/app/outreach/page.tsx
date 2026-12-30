"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, MessageSquareText, Save, Sparkles } from "lucide-react";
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
import { OUTREACH_CHANNELS, type Business } from "@/lib/types";

function OutreachInner() {
  const searchParams = useSearchParams();
  const initialBiz = searchParams.get("business") || "";

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [bizId, setBizId] = useState(initialBiz);
  const [senderName, setSenderName] = useState("Optivra Team");
  const [messages, setMessages] = useState<any[]>([]);
  const [activeChannel, setActiveChannel] = useState("cold_email");
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    apiFetch<{ businesses: Business[] }>("/businesses?include_demo=true")
      .then((res) => {
        setBusinesses(res.businesses);
        if (!bizId && res.businesses.length > 0) setBizId(res.businesses[0].id);
      })
      .catch((err) => setError(err.message || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadMessages(id: string) {
    if (!id) return;
    try {
      const res = await apiFetch<{ messages: any[] }>(`/outreach/messages?business_id=${id}`);
      setMessages(res.messages);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadMessages(bizId);
  }, [bizId]);

  const activeMsg = messages.find((m) => m.channel_type === activeChannel);

  useEffect(() => {
    setEditSubject(activeMsg?.subject || "");
    setEditBody(activeMsg?.body || "");
  }, [activeMsg?.id, activeChannel]);

  async function handleGenerateAll() {
    if (!bizId) return;
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      await apiFetch("/outreach/generate", {
        method: "POST",
        body: JSON.stringify({
          business_id: bizId,
          sender_name: senderName,
          channels: OUTREACH_CHANNELS.map((c) => c.key),
        }),
      });
      setNotice("Generated full 10-channel B2B outreach kit grounded in business research.");
      loadMessages(bizId);
    } catch (err: any) {
      setError(err.message || "Outreach generation failed.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave(status?: "draft" | "approved") {
    if (!activeMsg) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/outreach/messages/${activeMsg.id}`, {
        method: "PATCH",
        body: JSON.stringify({ subject: editSubject, body: editBody, status: status || activeMsg.status }),
      });
      setNotice(status === "approved" ? "Message approved for sending." : "Draft saved.");
      loadMessages(bizId);
    } catch (err: any) {
      setError(err.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  function handleCopy() {
    const full = editSubject ? `Subject: ${editSubject}\n\n${editBody}` : editBody;
    navigator.clipboard.writeText(full);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <AppShell>
      <PageHeader
        title="Outreach Studio"
        description="Human, research-grounded B2B communication drafts across email, WhatsApp, LinkedIn, and phone. Requires approval before sending."
        actions={
          <Button variant="primary" loading={generating} disabled={!bizId} onClick={handleGenerateAll}>
            <Sparkles className="w-3.5 h-3.5" /> Generate Full Kit
          </Button>
        }
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      <Card className="p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div className="sm:col-span-2">
          <label className={labelClass}>Target Business</label>
          <select value={bizId} onChange={(e) => setBizId(e.target.value)} className={inputClass}>
            <option value="">Select a business…</option>
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.city || "—"}){b.is_demo ? " [DEMO]" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Sender Name</label>
          <input value={senderName} onChange={(e) => setSenderName(e.target.value)} className={inputClass} />
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Channel list */}
        <Card className="p-2 lg:col-span-1 h-fit">
          {OUTREACH_CHANNELS.map((ch) => {
            const found = messages.find((m) => m.channel_type === ch.key);
            const active = activeChannel === ch.key;
            return (
              <button
                key={ch.key}
                onClick={() => setActiveChannel(ch.key)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-[13px] font-medium text-left cursor-pointer transition-colors ${
                  active ? "bg-[#ECFDF5] text-[#065F46]" : "text-[#475467] hover:bg-[#F2F4F7]"
                }`}
              >
                <span className="truncate">{ch.label}</span>
                {found && (
                  <Badge tone={found.status === "approved" ? "emerald" : "neutral"}>
                    {found.status}
                  </Badge>
                )}
              </button>
            );
          })}
        </Card>

        {/* Editor */}
        <Card className="p-5 lg:col-span-3">
          {activeMsg ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-[14px] font-semibold text-[#101828]">
                    {OUTREACH_CHANNELS.find((c) => c.key === activeChannel)?.label}
                  </h2>
                  <Badge tone="slate">{activeMsg.provider_used}</Badge>
                  <Badge tone={activeMsg.status === "approved" ? "emerald" : "neutral"}>
                    {activeMsg.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="xs" onClick={handleCopy}>
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                  <Button size="xs" loading={saving} onClick={() => handleSave()}>
                    <Save className="w-3.5 h-3.5" /> Save Draft
                  </Button>
                  <Button size="xs" variant="primary" loading={saving} onClick={() => handleSave("approved")}>
                    Approve
                  </Button>
                </div>
              </div>

              {activeChannel.includes("email") && (
                <div>
                  <label className={labelClass}>Subject Line</label>
                  <input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className={inputClass} />
                </div>
              )}

              <div>
                <label className={labelClass}>Message Body</label>
                <textarea
                  rows={14}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className={`${textareaClass} font-normal leading-6`}
                />
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<MessageSquareText className="w-5 h-5" />}
              title="No draft for this channel yet"
              description="Click 'Generate Full Kit' to create grounded drafts across all 10 communication channels based on this business's research report."
              action={
                <Button variant="primary" disabled={!bizId} loading={generating} onClick={handleGenerateAll}>
                  Generate Full Kit
                </Button>
              }
            />
          )}
        </Card>
      </div>
    </AppShell>
  );
}

export default function OutreachPage() {
  return (
    <Suspense fallback={<AppShell><Card className="p-6 text-[13px] text-[#667085]">Loading Outreach Studio…</Card></AppShell>}>
      <OutreachInner />
    </Suspense>
  );
}
