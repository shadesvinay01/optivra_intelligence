"use client";

import React from "react";
import { AlertCircle, ArrowUpRight, Inbox, Loader2, ServerOff } from "lucide-react";

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white border border-[#E4E7EC] rounded-lg shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-[#E4E7EC] mb-5">
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#101828] leading-7">
          {title}
        </h1>
        {description && (
          <p className="text-[13px] text-[#667085] mt-0.5 leading-5">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  children,
  variant = "secondary",
  size = "sm",
  loading = false,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "xs" | "sm" | "md";
  loading?: boolean;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-[#059669] text-white border border-[#059669] hover:bg-[#047857] hover:border-[#047857] shadow-[0_1px_2px_rgba(16,24,40,0.05)]",
    secondary:
      "bg-white text-[#344054] border border-[#D0D5DD] hover:bg-[#F9FAFB] shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
    ghost: "bg-transparent text-[#475467] border border-transparent hover:bg-[#F2F4F7]",
    danger:
      "bg-white text-[#B42318] border border-[#FDA29B] hover:bg-[#FEF3F2]",
  };
  const sizes = {
    xs: "px-2 py-1 text-[12px] h-7 rounded-md gap-1.5",
    sm: "px-3 py-1.5 text-[13px] h-8 rounded-md gap-1.5",
    md: "px-3.5 py-2 text-[13px] h-9 rounded-md gap-2",
  };
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
}

type BadgeTone = "neutral" | "emerald" | "amber" | "red" | "slate";

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: "bg-[#F2F4F7] text-[#344054] border-[#E4E7EC]",
    emerald: "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]",
    amber: "bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]",
    red: "bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]",
    slate: "bg-[#F8FAFC] text-[#475467] border-[#CBD5E1]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function DemoBadge() {
  return <Badge tone="amber">DEMO DATA</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  if (priority === "critical") return <Badge tone="red">Critical</Badge>;
  if (priority === "high") return <Badge tone="amber">High</Badge>;
  if (priority === "medium") return <Badge tone="slate">Medium</Badge>;
  return <Badge tone="neutral">Low</Badge>;
}

export function EvidenceBadge({ classification }: { classification: string }) {
  if (classification === "verified_observation")
    return <Badge tone="emerald">Verified observation</Badge>;
  if (classification === "ai_inference")
    return <Badge tone="slate">AI inference</Badge>;
  if (classification === "opportunity_hypothesis")
    return <Badge tone="amber">Opportunity hypothesis</Badge>;
  return <Badge tone="neutral">Unknown / unverified</Badge>;
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <Card className="p-4 flex flex-col justify-between min-h-[88px]">
      <div className="text-[12px] font-medium text-[#667085]">{label}</div>
      <div className="flex items-baseline justify-between gap-2 mt-2">
        <div className="text-[22px] font-semibold tracking-[-0.02em] text-[#101828] tabular-nums">
          {value}
        </div>
        {hint && <span className="text-[11px] text-[#667085] truncate">{hint}</span>}
      </div>
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-10 h-10 rounded-lg bg-[#F2F4F7] border border-[#E4E7EC] flex items-center justify-center text-[#667085] mb-3">
        {icon || <Inbox className="w-5 h-5" />}
      </div>
      <h3 className="text-[14px] font-semibold text-[#101828]">{title}</h3>
      <p className="text-[13px] text-[#667085] max-w-md mt-1 leading-5">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2.5 p-3 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] text-[#B42318] text-[13px] mb-4">
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="leading-5">{message}</div>
    </div>
  );
}

export function BackendOfflineBanner() {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg border border-[#FEDF89] bg-[#FFFAEB] text-[#93370D] text-[13px] mb-5">
      <div className="flex items-start gap-2.5">
        <ServerOff className="w-4 h-4 mt-0.5 shrink-0" />
        <div>
          <span className="font-semibold">FastAPI backend is offline.</span> Start{" "}
          <code className="px-1.5 py-0.5 rounded bg-white/80 border border-[#FEDF89] text-[12px]">
            uvicorn app.main:app --reload --port 8000
          </code>{" "}
          in <code className="px-1.5 py-0.5 rounded bg-white/80 border border-[#FEDF89] text-[12px]">backend/</code>{" "}
          to connect live PostgreSQL/SQLite data, discovery, crawling, AI agents, and SMTP.
        </div>
      </div>
      <a
        href="http://localhost:8000/docs"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-[12px] font-medium underline shrink-0"
      >
        API Docs <ArrowUpRight className="w-3.5 h-3.5" />
      </a>
    </div>
  );
}

export const inputClass =
  "w-full h-9 px-3 rounded-md border border-[#D0D5DD] bg-white text-[13px] text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15";

export const textareaClass =
  "w-full px-3 py-2 rounded-md border border-[#D0D5DD] bg-white text-[13px] text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15";

export const labelClass = "block text-[12px] font-medium text-[#344054] mb-1";
