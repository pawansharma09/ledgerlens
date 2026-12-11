"use client";

import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UploadCloud,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";

interface LandingViewProps {
  onLaunchWorkspace: (openUploader?: boolean) => void;
}

export function LandingView({ onLaunchWorkspace }: LandingViewProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090d16]/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm dark:bg-indigo-600">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">LedgerLens</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onLaunchWorkspace(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Launch Live Workspace
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-7xl px-4 pb-24 pt-16 sm:px-6 lg:px-8 lg:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3.5 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Autonomous Accounts Payable & Document Reconciliation
          </div>

          <h1 className="text-4xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
            Invoice intelligence built for{" "}
            <span className="text-indigo-600 dark:text-indigo-400">zero-error close</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400 sm:text-lg">
            Capture PDF and image invoices into structured line items, verify every subtotal and
            tax calculation deterministically, catch duplicate billings before disbursement, and
            approve exceptions in a split-screen audit studio.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onLaunchWorkspace(false)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 sm:w-auto"
            >
              Launch Live Workspace
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onLaunchWorkspace(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:w-auto"
            >
              <UploadCloud className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Upload Invoice or Receipt
            </button>
          </div>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Instant workspace access · Pre-loaded with 6 enterprise AP documents · No account required
          </p>
        </div>

        {/* Product Preview Mock Card */}
        <div className="mx-auto mt-14 max-w-5xl overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-none">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="ml-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                Acme Enterprise · AP Reconciliation Ledger
              </span>
            </div>
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              Live Audit Engine Active
            </span>
          </div>

          <div className="grid gap-px bg-slate-200 dark:bg-slate-800 sm:grid-cols-3">
            <div className="bg-white p-6 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <FileCheck2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                01 · Multimodal Capture
              </div>
              <h3 className="mt-3 text-base font-semibold">Line-Item Extraction</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Parses vendor metadata, net terms, tax breakdowns, and multi-row line items with
                per-field confidence scoring.
              </p>
            </div>

            <div className="bg-white p-6 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                02 · Deterministic Audit
              </div>
              <h3 className="mt-3 text-base font-semibold">Math & Duplicate Guard</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Cross-checks row arithmetic, subtotals, tax totals, overdue dates, and duplicate
                invoice numbers across your ledger.
              </p>
            </div>

            <div className="bg-white p-6 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                03 · Review Studio
              </div>
              <h3 className="mt-3 text-base font-semibold">Side-by-Side Approval</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Inspect source PDFs alongside editable line items, re-run verification live, and
                export clean CSV/JSON ledgers.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
