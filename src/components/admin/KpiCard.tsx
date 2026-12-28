"use client";

import { cn } from "@/lib/utils";

const accents = {
  lime: {
    icon: "bg-accent-lime/10 text-accent-lime",
    border: "hsl(145, 50%, 30%)",
    glow: "hsl(145 50% 30% / 0.07)",
  },
  cyan: {
    icon: "bg-accent-cyan/10 text-accent-cyan",
    border: "hsl(var(--accent-cyan))",
    glow: "hsl(var(--accent-cyan) / 0.07)",
  },
  purple: {
    icon: "bg-accent-purple/10 text-accent-purple",
    border: "hsl(var(--accent-purple))",
    glow: "hsl(var(--accent-purple) / 0.07)",
  },
};

interface KpiCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  accent: "primary" | keyof typeof accents;
}

export function KpiCard({ title, value, icon, accent }: KpiCardProps) {
  const colors = accent === "primary" ? null : accents[accent];
  return (
    <div
      className={cn(colors ? "kpi-card" : "kpi-card-highlight", "animate-fade-in relative overflow-hidden")}
      style={colors ? { borderTop: `2px solid ${colors.border}` } : undefined}
    >
      {colors && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: `radial-gradient(ellipse at 0% 0%, ${colors.glow}, transparent 60%)` }}
          aria-hidden="true"
        />
      )}
      <div className="relative flex items-start justify-between gap-2">
        <div className="space-y-1">
          <p className={cn("text-xs font-semibold uppercase tracking-widest", colors ? "text-on-surface-variant" : "text-white/70")}>
            {title}
          </p>
          <p className={cn("font-bold text-3xl leading-none", colors ? "font-manrope text-on-surface" : "font-sans text-white")}>
            {value}
          </p>
        </div>
        <div className={cn(
          "relative flex items-center justify-center w-11 h-11 rounded-2xl shrink-0",
          colors ? [colors.icon, "ring-1 ring-inset ring-white/5"] : "bg-white/15 text-white",
        )}>
          {icon}
        </div>
      </div>
    </div>
  );
}
