"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Compass, ExternalLink, History, Play } from "lucide-react";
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
import { formatShortDate } from "@/lib/types";

interface SearchResult {
  name: string;
  website_url?: string | null;
  phone?: string | null;
  email?: string | null;
  address: string;
  city: string;
  industry: string;
  source_provider: string;
  source_url: string;
  verification_status: string;
  is_demo: boolean;
}

const EXAMPLES = [
  { label: "Restaurants in Guwahati", city: "Guwahati", state: "Assam", industry: "Restaurants" },
  { label: "Hotels in Shillong", city: "Shillong", state: "Meghalaya", industry: "Hotels" },
  { label: "Dental clinics in Agartala", city: "Agartala", state: "Tripura", industry: "Dental Clinics" },
  { label: "Real estate in Kolkata", city: "Kolkata", state: "West Bengal", industry: "Real Estate" },
];

export default function DiscoveryPage() {
  const [provider, setProvider] = useState("overpass");
  const [country, setCountry] = useState("India");
  const [state, setState] = useState("Assam");
  const [city, setCity] = useState("Guwahati");
  const [industry, setIndustry] = useState("Restaurants");
  const [category, setCategory] = useState("");
  const [keywords, setKeywords] = useState("");
  const [websiteFilter, setWebsiteFilter] = useState("any");
  const [businessSize, setBusinessSize] = useState("any");
  const [limit, setLimit] = useState(15);
  const [autoImport, setAutoImport] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<string>("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [history, setHistory] = useState<any[]>([]);

  async function loadHistory() {
    try {
      const res = await apiFetch<{ history: any[] }>("/discovery/history");
      setHistory(res.history);
    } catch {
      // ignore if offline
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSummary("");
    try {
      const res = await apiFetch<any>("/discovery/search", {
        method: "POST",
        body: JSON.stringify({
          provider,
          country,
          state,
          city,
          industry,
          category,
          keywords,
          website_filter: websiteFilter,
          business_size: businessSize,
          limit: Number(limit),
          auto_import: autoImport,
        }),
      });
      if (res.status === "failed") {
        setError(res.error_message || "Discovery provider returned an error.");
      } else {
        setSummary(
          `Found ${res.total_found} business(es) via ${res.provider}. Imported ${res.total_imported} new lead(s), skipped ${res.total_duplicates} duplicate(s).`
        );
      }
      setResults(res.results || []);
      loadHistory();
    } catch (err: any) {
      setError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Lead Discovery Engine"
        description="Discover public businesses using permitted providers only (no Google Maps scraping). Every record retains its source URL."
        actions={
          <Link href="/leads">
            <Button variant="secondary">Open Lead Database</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-1 h-fit">
          <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Search Parameters</h2>
          <div className="flex flex-wrap gap-1.5 mb-4">
            {EXAMPLES.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  setCity(ex.city);
                  setState(ex.state);
                  setIndustry(ex.industry);
                }}
                className="text-[11px] px-2 py-1 rounded border border-[#E4E7EC] bg-[#F9FAFB] text-[#475467] hover:border-[#059669] hover:text-[#065F46] cursor-pointer"
              >
                {ex.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearch} className="space-y-3">
            <div>
              <label className={labelClass}>Data Provider</label>
              <select value={provider} onChange={(e) => setProvider(e.target.value)} className={inputClass}>
                <option value="overpass">OpenStreetMap Overpass (Public / No Key)</option>
                <option value="brave">Brave Search API (Requires Key)</option>
                <option value="serper">Serper API (Requires Key)</option>
                <option value="demo_fixtures">DEMO DATA Fixtures (Local Testing Only)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass}>Country</label>
                <input value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass} required />
              </div>
              <div>
                <label className={labelClass}>State</label>
                <input value={state} onChange={(e) => setState(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div>
              <label className={labelClass}>City</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} required placeholder="Guwahati" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass}>Industry</label>
                <input value={industry} onChange={(e) => setIndustry(e.target.value)} className={inputClass} required placeholder="Restaurants" />
              </div>
              <div>
                <label className={labelClass}>Category</label>
                <input value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass} placeholder="Optional" />
              </div>
            </div>

            <div>
              <label className={labelClass}>Keywords</label>
              <input value={keywords} onChange={(e) => setKeywords(e.target.value)} className={inputClass} placeholder="e.g. boutique, multi-speciality" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={labelClass}>Website</label>
                <select value={websiteFilter} onChange={(e) => setWebsiteFilter(e.target.value)} className={inputClass}>
                  <option value="any">Any</option>
                  <option value="with_website">Has site</option>
                  <option value="without_website">No site</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Size</label>
                <select value={businessSize} onChange={(e) => setBusinessSize(e.target.value)} className={inputClass}>
                  <option value="any">Any</option>
                  <option value="micro">1–10</option>
                  <option value="small">11–50</option>
                  <option value="mid">51–200</option>
                  <option value="enterprise">200+</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Limit</label>
                <input type="number" min={1} max={50} value={limit} onChange={(e) => setLimit(Number(e.target.value))} className={inputClass} />
              </div>
            </div>

            <label className="flex items-center gap-2 text-[12px] text-[#475467] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={autoImport}
                onChange={(e) => setAutoImport(e.target.checked)}
                className="accent-[#059669]"
              />
              Auto-import new unique records into Lead Database
            </label>

            <Button type="submit" variant="primary" size="md" loading={loading} className="w-full">
              <Play className="w-3.5 h-3.5" />
              {loading ? "Discovering…" : "Run Discovery"}
            </Button>
          </form>
        </Card>

        <div className="lg:col-span-2 space-y-5">
          {error && <ErrorBanner message={error} />}
          {summary && (
            <div className="p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
              {summary}
            </div>
          )}

          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E7EC] flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#101828]">
                Discovery Results ({results.length})
              </h2>
              {provider === "demo_fixtures" && <DemoBadge />}
            </div>

            {results.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-[11px] uppercase tracking-wider text-[#667085]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-medium">Business</th>
                      <th className="text-left px-4 py-2.5 font-medium">Website</th>
                      <th className="text-left px-4 py-2.5 font-medium">Contact</th>
                      <th className="text-left px-4 py-2.5 font-medium">Status</th>
                      <th className="text-left px-4 py-2.5 font-medium">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {results.map((r, idx) => (
                      <tr key={idx} className="hover:bg-[#F9FAFB]">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#101828]">{r.name}</span>
                            {r.is_demo && <DemoBadge />}
                          </div>
                          <div className="text-[12px] text-[#667085]">{r.address || r.city}</div>
                        </td>
                        <td className="px-4 py-2.5 text-[12px]">
                          {r.website_url ? (
                            <a href={r.website_url} target="_blank" rel="noreferrer" className="text-[#059669] hover:underline inline-flex items-center gap-1">
                              Visit <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[#98A2B3]">Not listed</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-[12px] text-[#475467]">
                          <div>{r.phone || "No phone"}</div>
                          <div className="text-[#667085]">{r.email || "No email"}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge tone={r.verification_status === "verified" ? "emerald" : "neutral"}>
                            {r.verification_status.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-[12px]">
                          {r.source_url && r.source_url.startsWith("http") ? (
                            <a href={r.source_url} target="_blank" rel="noreferrer" className="text-[#475467] hover:underline">
                              {r.source_provider}
                            </a>
                          ) : (
                            <span className="text-[#667085]">{r.source_provider}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={<Compass className="w-5 h-5" />}
                title="No discovery run yet"
                description="Choose a city, industry, and permitted provider on the left. Missing contact fields are never fabricated."
              />
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E7EC] flex items-center gap-2">
              <History className="w-4 h-4 text-[#667085]" />
              <h2 className="text-[14px] font-semibold text-[#101828]">Search History</h2>
            </div>
            {history.length > 0 ? (
              <div className="divide-y divide-[#EAECF0] text-[12px]">
                {history.map((h) => (
                  <div key={h.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-medium text-[#101828]">
                        {h.query_params?.industry} in {h.query_params?.city}
                      </span>
                      <span className="text-[#667085]"> · {h.provider} · {formatShortDate(h.created_at)}</span>
                      {h.error_message && (
                        <div className="text-[#B42318] mt-0.5">{h.error_message}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[#475467] tabular-nums">
                        {h.total_imported} imported / {h.total_duplicates} dupes
                      </span>
                      <Badge tone={h.status === "completed" ? "emerald" : "red"}>{h.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No searches logged" description="Past discovery runs and duplicate counts appear here." />
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
