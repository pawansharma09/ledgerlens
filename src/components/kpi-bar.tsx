"use client";

import React from "react";
import { AlertOctagon, Clock, DollarSign, FileSpreadsheet } from "lucide-react";
import type { DocumentRecord } from "@/types/document";
import { formatMoney } from "@/lib/validation/engine";

interface KpiBarProps {
  documents: DocumentRecord[];
}

export function KpiBar({ documents }: KpiBarProps) {
  const totalSpend = documents.reduce((acc, doc) => acc + (doc.data.totalAmount || 0), 0);
  const approvedCount = documents.filter((d) => d.approvalStatus === "Approved").length;
  const flaggedCount = documents.filter(
    (d) => d.validation.status === "Flagged" || d.approvalStatus === "Flagged"
  ).length;
  const pendingReviewCount = documents.filter(
    (d) => d.approvalStatus === "Pending" || d.validation.status === "Needs Review"
  ).length;

  const cards = [
    {
      label: "Total Spend",
      value: formatMoney(totalSpend, "USD"),
      subtext: `Across ${documents.length} processed document${documents.length === 1 ? "" : "s"}`,
      icon: DollarSign,
      accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10",
    },
    {
      label: "Documents Processed",
      value: String(documents.length),
      subtext: `${approvedCount} approved for settlement`,
      icon: FileSpreadsheet,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10",
    },
    {
      label: "Flagged Anomalies",
      value: String(flaggedCount),
      subtext:
        flaggedCount > 0
          ? "Math, duplicate, or critical field issues"
          : "No critical discrepancies detected",
      icon: AlertOctagon,
      accent:
        flaggedCount > 0
          ? "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10"
          : "text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800",
    },
    {
      label: "Pending Review",
      value: String(pendingReviewCount),
      subtext: "Awaiting finance sign-off or overdue",
      icon: Clock,
      accent:
        pendingReviewCount > 0
          ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10"
          : "text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.label}
              </span>
              <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.accent}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {card.value}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.subtext}</p>
          </div>
        );
      })}
    </div>
  );
}
