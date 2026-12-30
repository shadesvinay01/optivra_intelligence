"use client";

import React, { useEffect, useState } from "react";
import { Plus, Users } from "lucide-react";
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
import { formatShortDate, type User } from "@/lib/types";

export default function TeamPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("sales_rep");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const [uRes, lRes] = await Promise.all([
        apiFetch<{ users: User[] }>("/team/users"),
        apiFetch<{ logs: any[] }>("/activity-logs"),
      ]);
      setUsers(uRes.users);
      setLogs(lRes.logs);
    } catch (err: any) {
      setError(err.message || "");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await apiFetch("/team/users", {
        method: "POST",
        body: JSON.stringify({ full_name: fullName, email, password, role }),
      });
      setFullName("");
      setEmail("");
      setPassword("");
      setNotice("Team member created.");
      load();
    } catch (err: any) {
      setError(err.message || "Admin role required to add members.");
    }
  }

  async function toggleActive(u: User) {
    try {
      await apiFetch(`/team/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      load();
    } catch (err: any) {
      setError(err.message || "Update failed.");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="Team Management"
        description="Role-based access control (Admin, BD Executive, Sales Rep, Intern) and workspace audit trail."
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="mb-4 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-[13px]">
          {notice}
        </div>
      )}

      <Card className="p-4 mb-5">
        <h2 className="text-[13px] font-semibold text-[#101828] mb-3">Add Team Member (Admin only)</h2>
        <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className={labelClass}>Full Name</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Email</label>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Temp Password</label>
            <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Role</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className={inputClass}>
              <option value="sales_rep">Sales Rep</option>
              <option value="bd_executive">BD Executive</option>
              <option value="intern">Sales Intern</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <Button type="submit" variant="primary">
            <Plus className="w-3.5 h-3.5" /> Add Member
          </Button>
        </form>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 overflow-hidden">
          {users.length > 0 ? (
            <table className="w-full text-[13px]">
              <thead className="bg-[#F9FAFB] border-b border-[#E4E7EC] text-[11px] uppercase tracking-wider text-[#667085]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">User</th>
                  <th className="text-left px-4 py-2.5 font-medium">Role</th>
                  <th className="text-left px-4 py-2.5 font-medium">Status</th>
                  <th className="text-right px-4 py-2.5 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECF0]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#101828]">{u.full_name}</div>
                      <div className="text-[12px] text-[#667085]">{u.email}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="slate">{u.role.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={u.is_active ? "emerald" : "red"}>
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button size="xs" onClick={() => toggleActive(u)}>
                        {u.is_active ? "Deactivate" : "Reactivate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState icon={<Users className="w-5 h-5" />} title="No users loaded" description="Sign in with a connected FastAPI backend to manage team permissions." />
          )}
        </Card>

        <Card className="p-4">
          <h2 className="text-[14px] font-semibold text-[#101828] mb-3">Audit Activity Log</h2>
          {logs.length > 0 ? (
            <div className="divide-y divide-[#EAECF0] text-[12px] max-h-[420px] overflow-y-auto">
              {logs.map((l) => (
                <div key={l.id} className="py-2">
                  <div className="text-[#344054]">{l.summary}</div>
                  <div className="text-[#98A2B3] mt-0.5">
                    {l.actor_email} · {formatShortDate(l.created_at)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-[#667085]">No audit events recorded yet.</p>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
