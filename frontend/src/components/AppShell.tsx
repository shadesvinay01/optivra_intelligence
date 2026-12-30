"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarClock,
  Compass,
  KanbanSquare,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Mail,
  Menu,
  MessageSquareText,
  PhoneCall,
  Plug,
  ScanSearch,
  Settings,
  Users,
  X,
} from "lucide-react";
import { checkBackendHealth, clearAuth, getStoredUser, getToken } from "@/lib/api";
import type { User } from "@/lib/types";
import { BackendOfflineBanner } from "./ui";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview Dashboard", icon: LayoutDashboard },
      { href: "/discovery", label: "Lead Discovery", icon: Compass },
      { href: "/leads", label: "Lead Database", icon: Building2 },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { href: "/research", label: "AI Business Research", icon: ScanSearch },
      { href: "/opportunities", label: "Opportunity Intelligence", icon: Lightbulb },
    ],
  },
  {
    label: "Engagement",
    items: [
      { href: "/outreach", label: "Outreach Studio", icon: MessageSquareText },
      { href: "/campaigns", label: "Email Campaigns", icon: Mail },
      { href: "/calling", label: "Calling Assistant", icon: PhoneCall },
    ],
  },
  {
    label: "Pipeline",
    items: [
      { href: "/crm", label: "Sales CRM", icon: KanbanSquare },
      { href: "/follow-ups", label: "Follow-up Manager", icon: CalendarClock },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/team", label: "Team Management", icon: Users },
      { href: "/integrations", label: "Integrations", icon: Plug },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [dbMode, setDbMode] = useState<string>("");
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    setUser(getStoredUser());
    checkBackendHealth().then((st) => {
      setBackendOnline(st.online);
      setDbMode(st.databaseMode || "");
      // Only enforce redirect when backend is online and no token exists.
      if (st.online && !getToken() && pathname !== "/login") {
        router.push("/login");
      }
    });
  }, [pathname, router]);

  function handleLogout() {
    clearAuth();
    router.push("/login");
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E4E7EC]">
      {/* Brand */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#E4E7EC] shrink-0">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-[#101828] flex items-center justify-center shrink-0">
            <span className="text-[12px] font-bold text-[#10B981] tracking-tight">O</span>
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#101828] leading-4 truncate">
              Optivra Intelligence
            </div>
            <div className="text-[11px] text-[#667085] leading-4 truncate">
              optivra.in
            </div>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 rounded hover:bg-[#F2F4F7] text-[#475467]"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#98A2B3]">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                      active
                        ? "bg-[#ECFDF5] text-[#065F46]"
                        : "text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828]"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-[#059669]" : "text-[#667085]"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer user card */}
      <div className="p-3 border-t border-[#E4E7EC] shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[#101828] truncate">
                {user.full_name}
              </div>
              <div className="text-[11px] text-[#667085] truncate capitalize">
                {user.role.replace("_", " ")}
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="p-1.5 rounded-md text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex items-center justify-center h-8 rounded-md border border-[#D0D5DD] text-[12px] font-medium text-[#344054] hover:bg-[#F9FAFB]"
          >
            Sign in
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8F9] flex">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-[240px] shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#101828]/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-[260px] max-w-[85vw] h-full z-50">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col lg:pl-[240px] min-w-0">
        <header className="h-14 bg-white border-b border-[#E4E7EC] px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md hover:bg-[#F2F4F7] text-[#344054]"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-[12px] text-[#667085] hidden sm:block">
              Sales Intelligence Platform
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                backendOnline === true
                  ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]"
                  : backendOnline === false
                  ? "bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]"
                  : "bg-[#F2F4F7] text-[#667085] border-[#E4E7EC]"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  backendOnline === true
                    ? "bg-[#059669]"
                    : backendOnline === false
                    ? "bg-[#D97706]"
                    : "bg-[#98A2B3]"
                }`}
              />
              {backendOnline === true
                ? `API Online (${dbMode || "db"})`
                : backendOnline === false
                ? "API Offline"
                : "Checking API…"}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {backendOnline === false && <BackendOfflineBanner />}
          {children}
        </main>
      </div>
    </div>
  );
}
