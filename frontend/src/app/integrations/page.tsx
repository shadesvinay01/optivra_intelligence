"use client";

import React, { useEffect, useState } from "react";
import { Plug, RefreshCw, Save } from "lucide-react";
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
} from "@/components/ui";
import { apiFetch } from "@/lib/api";

export default function IntegrationsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [aiStatus, setAiStatus] = useState<any>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // SMTP form
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpFromName, setSmtpFromName] = useState("Optivra");
  const [smtpFromEmail, setSmtpFromEmail] = useState("");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpLimit, setSmtpLimit] = useState(50);

  // Ollama & API keys
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [ollamaModel, setOllamaModel] = useState("llama3.1:8b");
  const [openaiKey, setOpenaiKey] = useState("");
  const [braveKey, setBraveKey] = useState("");
  const [serperKey, setSerperKey] = useState("");

  async function load() {
    try {
      const res = await apiFetch<{ integrations: any[]; ai_status: any }>("/integrations");
      setItems(res.integrations);
      setAiStatus(res.ai_status);
      const smtp = res.integrations.find((i) => i.provider_key === "smtp");
      if (smtp) {
        setSmtpHost(smtp.public_config?.host || "");
        setSmtpPort(smtp.public_config?.port || 587);
        setSmtpFromName(smtp.public_config?.from_name || "Optivra");
        setSmtpFromEmail(smtp.public_config?.from_email || "");
        setSmtpLimit(smtp.public_config?.daily_limit || 50);
      }
      const ol = res.integrations.find((i) => i.provider_key === "ollama");
      if (ol) {
        setOllamaUrl(ol.public_config?.base_url || "http://localhost:11434");
        setOllamaModel(ol.public_config?.model || "llama3.1:8b");
      }
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(key: string, public_config: Record<string, any>, secrets: Record<string, string>) {
    setError("");
    setNotice("");
    try {
      await apiFetch(`/integrations/${key}`, {
        method: "PUT",
        body: JSON.stringify({ is_enabled: true, public_config, secrets }),
      });
      setNotice(`Saved encrypted configuration for ${key}.`);
      setSmtpPass("");
      setOpenaiKey("");
      setBraveKey("");
      setSerperKey("");
      load();
    } catch (err: any) {
      setError(err.message || "Admin role required to update integrations.");
    }
  }

  async function test(key: string) {
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<any>(`/integrations/${key}/test`, { method: "POST" });
      if (res.ok) setNotice(`${key}: ${res.message}`);
      else setError(`${key}: ${res.message}`);
      load();
    } catch (err: any) {
      setError(err.message || "Test failed.");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Integrations"
        description="Server-side Fernet-encrypted credentials for SMTP, AI inference (Ollama / OpenAI), and permitted discovery providers. Secrets are never exposed to the browser."
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={<Plug className="w-5 h-5" />} title="Backend offline" description="Start FastAPI to configure encrypted SMTP, Ollama, OpenAI, and search provider credentials." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* SMTP */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[14px] font-semibold text-[#101828]">SMTP Email Server</h2>
                <p className="text-[12px] text-[#667085]">Encrypted server-side credentials with daily sending cap</p>
              </div>
              <Badge tone={items.find((i) => i.provider_key === "smtp")?.status === "connected" ? "emerald" : "slate"}>
                {items.find((i) => i.provider_key === "smtp")?.status || "not_configured"}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className={labelClass}>SMTP Host</label>
                <input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className={inputClass} placeholder="smtp.gmail.com" />
              </div>
              <div>
                <label className={labelClass}>Port</label>
                <input type="number" value={smtpPort} onChange={(e) => setSmtpPort(Number(e.target.value))} className={inputClass} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass}>Sender Name</label>
                <input value={smtpFromName} onChange={(e) => setSmtpFromName(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Sender Email</label>
                <input value={smtpFromEmail} onChange={(e) => setSmtpFromEmail(e.target.value)} className={inputClass} placeholder="sales@optivra.in" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass}>SMTP Username</label>
                <input value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} className={inputClass} placeholder="Leave blank to keep saved" />
              </div>
              <div>
                <label className={labelClass}>SMTP Password / App Password</label>
                <input type="password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} className={inputClass} placeholder="Stored encrypted" />
              </div>
            </div>
            <div>
              <label className={labelClass}>Daily Sending Limit</label>
              <input type="number" min={1} max={500} value={smtpLimit} onChange={(e) => setSmtpLimit(Number(e.target.value))} className={`${inputClass} w-[120px]`} />
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="primary" onClick={() => save("smtp", { host: smtpHost, port: smtpPort, from_name: smtpFromName, from_email: smtpFromEmail, use_tls: true, daily_limit: smtpLimit }, { username: smtpUser, password: smtpPass })}>
                <Save className="w-3.5 h-3.5" /> Save SMTP
              </Button>
              <Button variant="secondary" onClick={() => test("smtp")}>
                <RefreshCw className="w-3.5 h-3.5" /> Test Connection
              </Button>
            </div>
          </Card>

          {/* Ollama */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[14px] font-semibold text-[#101828]">Ollama (Local AI)</h2>
                <p className="text-[12px] text-[#667085]">Primary free local LLM adapter</p>
              </div>
              <Badge tone={aiStatus?.ollama?.available ? "emerald" : "amber"}>
                {aiStatus?.ollama?.available ? "Reachable" : "Offline"}
              </Badge>
            </div>
            <div>
              <label className={labelClass}>Base URL</label>
              <input value={ollamaUrl} onChange={(e) => setOllamaUrl(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Model</label>
              <input value={ollamaModel} onChange={(e) => setOllamaModel(e.target.value)} className={inputClass} placeholder="llama3.1:8b" />
            </div>
            {aiStatus?.ollama?.error && (
              <p className="text-[12px] text-[#B54708]">{aiStatus.ollama.error}</p>
            )}
            <div className="flex gap-2 pt-1">
              <Button variant="primary" onClick={() => save("ollama", { base_url: ollamaUrl, model: ollamaModel, is_default: true }, {})}>
                <Save className="w-3.5 h-3.5" /> Save Ollama
              </Button>
              <Button variant="secondary" onClick={() => test("ollama")}>
                <RefreshCw className="w-3.5 h-3.5" /> Test Ollama
              </Button>
            </div>
          </Card>

          {/* OpenAI optional */}
          <Card className="p-5 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#101828]">OpenAI API (Optional Adapter)</h2>
            <p className="text-[12px] text-[#667085]">Leave empty to stay strictly on local Ollama or deterministic fallbacks.</p>
            <div>
              <label className={labelClass}>API Key</label>
              <input type="password" value={openaiKey} onChange={(e) => setOpenaiKey(e.target.value)} className={inputClass} placeholder="sk-..." />
            </div>
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => save("openai", { model: "gpt-4o-mini" }, { api_key: openaiKey })}>Save Key</Button>
              <Button variant="secondary" onClick={() => test("openai")}>Check</Button>
            </div>
          </Card>

          {/* Search providers */}
          <Card className="p-5 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#101828]">Permitted Discovery Providers</h2>
            <div className="text-[12px] p-2.5 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]">
              OpenStreetMap Overpass is enabled by default (no API key required).
            </div>
            <div>
              <label className={labelClass}>Brave Search API Key</label>
              <div className="flex gap-2">
                <input type="password" value={braveKey} onChange={(e) => setBraveKey(e.target.value)} className={inputClass} placeholder="Optional" />
                <Button variant="secondary" onClick={() => save("brave_search", {}, { api_key: braveKey })}>Save</Button>
              </div>
            </div>
            <div>
              <label className={labelClass}>Serper API Key</label>
              <div className="flex gap-2">
                <input type="password" value={serperKey} onChange={(e) => setSerperKey(e.target.value)} className={inputClass} placeholder="Optional" />
                <Button variant="secondary" onClick={() => save("serper", {}, { api_key: serperKey })}>Save</Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
