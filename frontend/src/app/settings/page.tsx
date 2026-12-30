"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Badge, Card, PageHeader } from "@/components/ui";
import { apiFetch } from "@/lib/api";

export default function SettingsPage() {
  const [services, setServices] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ services: any[] }>("/catalog/services")
      .then((res) => setServices(res.services))
      .catch(() => setServices([]));
  }, []);

  return (
    <AppShell>
      <PageHeader
        title="Settings & Governance"
        description="Workspace defaults, security safeguards, and Optivra's official 17-service recommendation catalogue."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Company Identity</h2>
            <dl className="space-y-2 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-[#667085]">Company</dt>
                <dd className="font-medium text-[#101828]">Optivra</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#667085]">Product</dt>
                <dd className="font-medium text-[#101828]">Optivra Intelligence</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#667085]">Website</dt>
                <dd>
                  <a href="https://optivra.in" target="_blank" rel="noreferrer" className="text-[#059669] hover:underline">
                    https://optivra.in
                  </a>
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#667085]">Outreach Default</dt>
                <dd><Badge tone="emerald">Human Approval</Badge></dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="text-[14px] font-semibold text-[#101828] mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#059669]" /> Security Controls
            </h2>
            <ul className="space-y-2 text-[12px] text-[#475467]">
              <li>• Fernet encryption for server-side SMTP & API credentials</li>
              <li>• SSRF guard blocking private/loopback/link-local crawler IPs</li>
              <li>• JWT authentication + bcrypt hashing + RBAC permissions</li>
              <li>• Per-IP sliding-window API rate limiting & security headers</li>
              <li>• Suppression list, daily send caps & reply-eligibility guards</li>
              <li>• Strict DEMO DATA isolation (`is_demo` flag)</li>
              <li>• Zero Google Maps scraping & zero automated voice calls</li>
            </ul>
          </Card>
        </div>

        <Card className="p-5 lg:col-span-2">
          <h2 className="text-[14px] font-semibold text-[#101828] mb-3">
            Optivra Service Catalogue ({services.length || 17} Services)
          </h2>
          {services.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {services.map((s) => (
                <div key={s.key} className="p-3 rounded-md border border-[#EAECF0] bg-[#F9FAFB]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#101828]">{s.name}</span>
                    <Badge tone="slate">{s.category}</Badge>
                  </div>
                  <p className="text-[12px] text-[#667085] mt-1 leading-4">{s.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-[#667085]">
              Start the FastAPI backend to load the live service catalogue from <code>/api/v1/catalog/services</code>.
            </p>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
