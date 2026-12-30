"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, checkBackendHealth, setAuth } from "@/lib/api";
import type { User } from "@/lib/types";
import { Button, Card, ErrorBanner, inputClass, labelClass, BackendOfflineBanner } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [online, setOnline] = useState<boolean>(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    checkBackendHealth().then(async (st) => {
      setOnline(st.online);
      if (!st.online) return;
      try {
        const res = await apiFetch<{ initialized: boolean }>("/auth/status");
        setInitialized(res.initialized);
      } catch {
        setInitialized(true);
      }
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = initialized === false ? "/auth/bootstrap" : "/auth/login";
      const payload =
        initialized === false
          ? { full_name: fullName.trim(), email: email.trim(), password }
          : { email: email.trim(), password };
      const res = await apiFetch<{ access_token: string; user: User }>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuth(res.access_token, res.user);
      router.push("/");
    } catch (err: any) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F8F9] flex items-center justify-center p-4">
      <div className="w-full max-w-[420px]">
        <div className="flex items-center gap-2.5 justify-center mb-6">
          <div className="w-8 h-8 rounded-md bg-[#101828] flex items-center justify-center">
            <span className="text-[13px] font-bold text-[#10B981]">O</span>
          </div>
          <div>
            <div className="text-[15px] font-semibold text-[#101828] leading-5">
              Optivra Intelligence
            </div>
            <div className="text-[12px] text-[#667085] leading-4">
              Internal B2B Sales Workspace
            </div>
          </div>
        </div>

        {!online && <BackendOfflineBanner />}

        <Card className="p-6">
          <h1 className="text-[17px] font-semibold text-[#101828]">
            {initialized === false ? "Initialize Admin Account" : "Sign in to workspace"}
          </h1>
          <p className="text-[13px] text-[#667085] mt-1 mb-5">
            {initialized === false
              ? "No users exist yet. Create the founder/admin account to secure this instance."
              : "Use your Optivra team credentials to access pipeline and research data."}
          </p>

          {error && <ErrorBanner message={error} />}

          <form onSubmit={handleSubmit} className="space-y-4">
            {initialized === false && (
              <div>
                <label className={labelClass}>Full name</label>
                <input
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                  placeholder="Founder Name"
                />
              </div>
            )}

            <div>
              <label className={labelClass}>Work email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="name@optivra.in"
              />
            </div>

            <div>
              <label className={labelClass}>Password</label>
              <input
                type="password"
                required
                minLength={initialized === false ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
                placeholder={initialized === false ? "Minimum 8 characters" : "Enter password"}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={loading}
              disabled={!online}
              className="w-full"
            >
              {initialized === false ? "Create Admin & Enter" : "Sign in"}
            </Button>
          </form>
        </Card>

        <p className="text-center text-[11px] text-[#98A2B3] mt-5">
          Optivra · https://optivra.in · Internal use only
        </p>
      </div>
    </div>
  );
}
