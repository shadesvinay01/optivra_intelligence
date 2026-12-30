"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Building2, Download, Plus, Search, Trash2, Upload } from "lucide-react";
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
  labelClass,
} from "@/components/ui";
import { apiFetch, getToken } from "@/lib/api";
import { API_BASE, PIPELINE_STAGES, STAGE_LABEL_MAP, type Business } from "@/lib/types";

export default function LeadsDatabasePage() {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [stage, setStage] = useState("");
  const [priority, setPriority] = useState("");
  const [includeDemo, setIncludeDemo] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [showAdd, setShowAdd] = useState(false);

  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newIndustry, setNewIndustry] = useState("");
  const [newWebsite, setNewWebsite] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (city) params.set("city", city);
      if (stage) params.set("stage", stage);
      if (priority) params.set("priority", priority);
      params.set("include_demo", String(includeDemo));
      const res = await apiFetch<{ businesses: Business[] }>(`/businesses?${params.toString()}`);
      setBusinesses(res.businesses);
    } catch (err: any) {
      setError(err.message || "Failed to load leads.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, priority, includeDemo]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const contacts = [];
      if (newEmail.trim()) contacts.push({ contact_type: "email", contact_value: newEmail.trim(), is_primary: true });
      if (newPhone.trim()) contacts.push({ contact_type: "phone", contact_value: newPhone.trim(), is_primary: true });
      await apiFetch("/businesses", {
        method: "POST",
        body: JSON.stringify({
          name: newName,
          city: newCity,
          industry: newIndustry,
          website_url: newWebsite || null,
          contacts,
        }),
      });
      setShowAdd(false);
      setNewName(""); setNewCity(""); setNewIndustry(""); setNewWebsite(""); setNewEmail(""); setNewPhone("");
      setNotice("Business added to Lead Database.");
      load();
    } catch (err: any) {
      setError(err.message || "Could not create business.");
    }
  }

  async function handleBulk(action: string, value = "") {
    if (selected.length === 0) return;
    try {
      const res = await apiFetch<{ affected: number }>("/businesses/bulk", {
        method: "POST",
        body: JSON.stringify({ business_ids: selected, action, value }),
      });
      setNotice(`Applied '${action}' to ${res.affected} lead(s).`);
      setSelected([]);
      load();
    } catch (err: any) {
      setError(err.message || "Bulk action failed.");
    }
  }

  async function handleCsvImport(file?: File) {
    if (!file) return;
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await apiFetch<any>("/businesses/import-csv", { method: "POST", body: fd });
      setNotice(`CSV imported: ${res.imported} added, ${res.duplicates} duplicates skipped, ${res.skipped} invalid.`);
      load();
    } catch (err: any) {
      setError(err.message || "CSV import failed.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleCsvExport() {
    const token = getToken();
    const res = await fetch(`${API_BASE}/businesses/export/csv?include_demo=${includeDemo}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setError("CSV export failed.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "optivra_leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleAll() {
    setSelected(selected.length === businesses.length ? [] : businesses.map((b) => b.id));
  }

  return (
    <AppShell>
      <PageHeader
        title="Lead Database"
        description={`${businesses.length} business record(s) matching current filters.`}
        actions={
          <>
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => handleCsvImport(e.target.files?.[0])} />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" /> Import CSV
            </Button>
            <Button variant="secondary" onClick={handleCsvExport}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
            <Button variant="primary" onClick={() => setShowAdd((v) => !v)}>
              <Plus className="w-3.5 h-3.5" /> Add Business
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      {showAdd && (
        <Card className="p-4 mb-4">
          <h3 className="text-[13px] font-semibold text-[#101828] mb-3">Add Business Manually</h3>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className={labelClass}>Business Name *</label>
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} className={inputClass} placeholder="Acme Dental Clinic" />
            </div>
            <div>
              <label className={labelClass}>City</label>
              <input value={newCity} onChange={(e) => setNewCity(e.target.value)} className={inputClass} placeholder="Guwahati" />
            </div>
            <div>
              <label className={labelClass}>Industry</label>
              <input value={newIndustry} onChange={(e) => setNewIndustry(e.target.value)} className={inputClass} placeholder="Dental Clinics" />
            </div>
            <div>
              <label className={labelClass}>Website</label>
              <input value={newWebsite} onChange={(e) => setNewWebsite(e.target.value)} className={inputClass} placeholder="https://..." />
            </div>
            <div>
              <label className={labelClass}>Public Email</label>
              <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={inputClass} placeholder="info@..." />
            </div>
            <div className="lg:col-span-2">
              <label className={labelClass}>Public Phone</label>
              <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} className={inputClass} placeholder="+91 ..." />
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="primary">Save</Button>
              <Button type="button" variant="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filters */}
      <Card className="p-3 mb-4 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-2.5" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search name, domain, city, industry…"
            className={`${inputClass} pl-8 h-8`}
          />
        </div>
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && load()}
          placeholder="City filter"
          className={`${inputClass} w-[130px] h-8`}
        />
        <select value={stage} onChange={(e) => setStage(e.target.value)} className={`${inputClass} w-[150px] h-8`}>
          <option value="">All stages</option>
          {PIPELINE_STAGES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className={`${inputClass} w-[130px] h-8`}>
          <option value="">All priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-[12px] text-[#475467] cursor-pointer px-2">
          <input type="checkbox" checked={includeDemo} onChange={(e) => setIncludeDemo(e.target.checked)} className="accent-[#059669]" />
          Show DEMO
        </label>
        <Button size="sm" variant="secondary" onClick={load}>Apply</Button>
      </Card>

      {/* Bulk action bar */}
      {selected.length > 0 && (
        <div className="mb-3 p-2.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className="font-medium text-[#065F46]">{selected.length} selected</span>
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="xs" onClick={() => handleBulk("set_priority", "high")}>Mark High Priority</Button>
            <Button size="xs" onClick={() => handleBulk("add_tag", "follow-up")}>Tag: follow-up</Button>
            <Button size="xs" onClick={() => handleBulk("suppress")}>Suppress</Button>
            <Button size="xs" variant="danger" onClick={() => handleBulk("delete")}>
              <Trash2 className="w-3 h-3" /> Delete
            </Button>
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        {businesses.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-[11px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="w-10 px-3 py-2.5 text-left">
                    <input
                      type="checkbox"
                      checked={selected.length === businesses.length && businesses.length > 0}
                      onChange={toggleAll}
                      className="accent-[#059669]"
                    />
                  </th>
                  <th className="text-left px-3 py-2.5 font-medium">Business</th>
                  <th className="text-left px-3 py-2.5 font-medium">Location</th>
                  <th className="text-left px-3 py-2.5 font-medium">Contacts</th>
                  <th className="text-left px-3 py-2.5 font-medium">Stage</th>
                  <th className="text-left px-3 py-2.5 font-medium">Priority / Score</th>
                  <th className="text-left px-3 py-2.5 font-medium">Research</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {businesses.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F9FAFB]">
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selected.includes(b.id)}
                        onChange={() =>
                          setSelected((prev) =>
                            prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                          )
                        }
                        className="accent-[#059669]"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`/leads/${b.id}`} className="font-medium text-[#101828] hover:text-[#059669]">
                        {b.name}
                      </Link>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[11px] text-[#667085]">{b.industry || "Uncategorized"}</span>
                        {b.is_demo && <DemoBadge />}
                        {b.is_suppressed && <Badge tone="red">Suppressed</Badge>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-[#475467]">
                      {b.city || "—"}, {b.country}
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-[#475467]">
                      <div>{b.primary_email || <span className="text-[#98A2B3]">No email</span>}</div>
                      <div className="text-[#667085]">{b.primary_phone || <span className="text-[#98A2B3]">No phone</span>}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone="slate">{STAGE_LABEL_MAP[b.stage] || b.stage}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <PriorityBadge priority={b.priority} />
                        <span className="text-[12px] font-medium tabular-nums text-[#344054]">{b.lead_score}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[12px]">
                      {b.has_research ? (
                        <Badge tone="emerald">Researched ({b.recommendations_count})</Badge>
                      ) : (
                        <Link href={`/leads/${b.id}`} className="text-[#059669] hover:underline">
                          Run research →
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Building2 className="w-5 h-5" />}
            title={loading ? "Loading businesses…" : "No businesses found"}
            description="Run Lead Discovery, import a CSV, or add a business manually to start building Optivra's database."
            action={
              <Link href="/discovery">
                <Button variant="primary">Open Lead Discovery</Button>
              </Link>
            }
          />
        )}
      </Card>
    </AppShell>
  );
}
