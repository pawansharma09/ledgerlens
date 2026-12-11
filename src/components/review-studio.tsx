"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  type ApprovalStatus,
  type DocumentRecord,
  type ExpenseCategory,
  type ExtractedInvoiceData,
  type LineItem,
} from "@/types/document";
import { ApprovalBadge, ValidationBadge } from "@/components/status-badges";
import { formatMoney, roundCurrency } from "@/lib/validation/engine";

interface ReviewStudioProps {
  document: DocumentRecord;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onBack: () => void;
  onUpdateData: (
    docId: string,
    nextData: ExtractedInvoiceData,
    summary: string,
    field?: string,
    previousValue?: string,
    nextValue?: string
  ) => void;
  onChangeApprovalStatus: (docId: string, status: ApprovalStatus) => void;
  onRerunValidation: (docId: string) => void;
  onDeleteDocument: (docId: string) => void;
}

export function ReviewStudio({
  document: doc,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  onBack,
  onUpdateData,
  onChangeApprovalStatus,
  onRerunValidation,
  onDeleteDocument,
}: ReviewStudioProps) {
  const [activeTab, setActiveTab] = useState<"fields" | "audit">("fields");
  const [draft, setDraft] = useState<ExtractedInvoiceData>(doc.data);
  const [zoom, setZoom] = useState<number>(100);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Sync draft when switching documents
  useEffect(() => {
    setDraft(doc.data);
    setConfirmDelete(false);
  }, [doc.id, doc.data]);

  // Convert PDF dataUrl to Blob URL for reliable native iframe rendering
  useEffect(() => {
    if (doc.preview.mimeType !== "application/pdf" || !doc.preview.dataUrl) {
      setPdfBlobUrl(null);
      return;
    }

    let objectUrl: string | null = null;
    try {
      const base64Part = doc.preview.dataUrl.split(",")[1] ?? "";
      const binary = atob(base64Part);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "application/pdf" });
      objectUrl = URL.createObjectURL(blob);
      setPdfBlobUrl(objectUrl);
    } catch {
      setPdfBlobUrl(doc.preview.dataUrl);
    }

    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [doc.id, doc.preview.dataUrl, doc.preview.mimeType]);

  const isPdf = doc.preview.mimeType === "application/pdf";

  const commitFieldChange = <K extends keyof ExtractedInvoiceData>(
    field: K,
    nextVal: ExtractedInvoiceData[K],
    label: string
  ) => {
    const prevVal = doc.data[field];
    if (String(prevVal) === String(nextVal)) return;

    const updated: ExtractedInvoiceData = {
      ...draft,
      [field]: nextVal,
    };
    setDraft(updated);
    onUpdateData(
      doc.id,
      updated,
      `Updated ${label}`,
      String(field),
      String(prevVal ?? ""),
      String(nextVal ?? "")
    );
  };

  const commitLineItems = (nextItems: LineItem[], summary: string) => {
    const updated: ExtractedInvoiceData = {
      ...draft,
      lineItems: nextItems,
    };
    setDraft(updated);
    onUpdateData(doc.id, updated, summary, "lineItems");
  };

  const handleLineItemChange = (
    index: number,
    key: keyof Omit<LineItem, "id">,
    rawValue: string
  ) => {
    const nextItems = draft.lineItems.map((item, idx) => {
      if (idx !== index) return item;
      if (key === "description") {
        return { ...item, description: rawValue };
      }
      const numeric = Number(rawValue);
      const safeNum = Number.isFinite(numeric) ? numeric : 0;
      const updated = { ...item, [key]: safeNum };
      if (key === "qty" || key === "unitPrice") {
        updated.amount = roundCurrency(updated.qty * updated.unitPrice);
      }
      return updated;
    });
    setDraft((prev) => ({ ...prev, lineItems: nextItems }));
  };

  const handleLineItemBlur = (index: number) => {
    const prevItem = doc.data.lineItems[index];
    const nextItem = draft.lineItems[index];
    if (!nextItem) return;
    if (
      prevItem &&
      prevItem.description === nextItem.description &&
      prevItem.qty === nextItem.qty &&
      prevItem.unitPrice === nextItem.unitPrice &&
      prevItem.amount === nextItem.amount
    ) {
      return;
    }
    commitLineItems(
      draft.lineItems,
      `Edited line item #${index + 1} (${nextItem.description || "untitled"})`
    );
  };

  const handleAddLineItem = () => {
    const newItem: LineItem = {
      id: `li-${Date.now().toString(36)}`,
      description: "New line item",
      qty: 1,
      unitPrice: 0,
      amount: 0,
    };
    commitLineItems([...draft.lineItems, newItem], "Added new line item row");
  };

  const handleRemoveLineItem = (index: number) => {
    const target = draft.lineItems[index];
    const nextItems = draft.lineItems.filter((_, idx) => idx !== index);
    commitLineItems(
      nextItems,
      `Removed line item "${target?.description || `#${index + 1}`}"`
    );
  };

  const handleRecalculateFromLines = () => {
    const lineSum = roundCurrency(
      draft.lineItems.reduce((sum, item) => sum + item.amount, 0)
    );
    const nextTotal = roundCurrency(lineSum + draft.taxAmount);
    const updated: ExtractedInvoiceData = {
      ...draft,
      subtotal: lineSum,
      totalAmount: nextTotal,
    };
    setDraft(updated);
    onUpdateData(
      doc.id,
      updated,
      `Recalculated subtotal (${formatMoney(lineSum, draft.currency)}) and total (${formatMoney(nextTotal, draft.currency)}) from line items`
    );
  };

  const handleDownloadSource = () => {
    const anchor = window.document.createElement("a");
    anchor.href = doc.preview.dataUrl;
    anchor.download = doc.preview.fileName;
    anchor.click();
  };

  const confidenceBadge = (score?: number) => {
    if (score === undefined) return null;
    const pct = Math.round(score * 100);
    const tone =
      pct >= 90
        ? "text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10"
        : pct >= 75
          ? "text-slate-600 bg-slate-100 dark:text-slate-300 dark:bg-slate-800"
          : "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/10";
    return (
      <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${tone}`}>
        {pct}%
      </span>
    );
  };

  const lineItemsSum = useMemo(
    () => roundCurrency(draft.lineItems.reduce((sum, i) => sum + i.amount, 0)),
    [draft.lineItems]
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Ledger
          </button>

          <div className="hidden h-5 w-px bg-slate-200 dark:bg-slate-800 sm:block" />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {doc.data.vendorName || "Unnamed Vendor"}
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {doc.data.invoiceNumber || "No Invoice #"}
              </span>
              <ValidationBadge status={doc.validation.status} />
              <ApprovalBadge status={doc.approvalStatus} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Selector */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            {(["Approved", "Pending", "Flagged"] as ApprovalStatus[]).map((statusOption) => {
              const active = doc.approvalStatus === statusOption;
              return (
                <button
                  key={statusOption}
                  type="button"
                  onClick={() => onChangeApprovalStatus(doc.id, statusOption)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? statusOption === "Approved"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : statusOption === "Flagged"
                          ? "bg-rose-600 text-white shadow-sm"
                          : "bg-slate-900 text-white shadow-sm dark:bg-indigo-600"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {statusOption}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onRerunValidation(doc.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Re-run Validation
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!hasPrevious}
              onClick={onPrevious}
              aria-label="Previous document"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={onNext}
              aria-label="Next document"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {confirmDelete ? (
            <button
              type="button"
              onClick={() => onDeleteDocument(doc.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
            >
              Confirm Delete
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete document"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Split-Screen Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Pane: Document Preview */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
                {doc.preview.fileName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isPdf ? "PDF Document" : "Image Scan"} ·{" "}
                {(doc.preview.fileSizeBytes / 1024).toFixed(1)} KB
              </p>
            </div>
            <div className="flex items-center gap-1">
              {!isPdf && (
                <>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(50, z - 20))}
                    aria-label="Zoom out"
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono text-[11px] text-slate-500">
                    {zoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(200, z + 20))}
                    aria-label="Zoom in"
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleDownloadSource}
                aria-label="Download source document"
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="h-[680px] w-full overflow-auto bg-slate-100/80 dark:bg-slate-950">
            {isPdf ? (
              pdfBlobUrl ? (
                <iframe
                  title={doc.preview.fileName}
                  src={pdfBlobUrl}
                  className="h-full w-full border-0"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Loading PDF preview...
                </div>
              )
            ) : (
              <div className="flex min-h-full items-start justify-center p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={doc.preview.dataUrl}
                  alt={doc.preview.fileName}
                  style={{ width: `${zoom}%` }}
                  className="max-w-none rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800"
                />
              </div>
            )}
          </div>
        </div>

        {/* Right Pane: Validation, Structured Form, Line Items & Audit Trail */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          {/* Validation Findings Banner */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Deterministic Verification Engine
              </h3>
              <span className="text-[11px] text-slate-400">
                Checked {new Date(doc.validation.checkedAt).toLocaleTimeString()}
              </span>
            </div>

            {doc.validation.issues.length === 0 ? (
              <div className="mt-3 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  All arithmetic, duplicate invoice, due-date, and required-field checks passed.
                </span>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                {doc.validation.issues.map((issue) => (
                  <div
                    key={issue.id}
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      issue.severity === "error"
                        ? "border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                        : "border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {issue.severity === "error" ? (
                        <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      )}
                      {issue.title}
                    </div>
                    <p className="mt-1 leading-relaxed opacity-90">{issue.message}</p>
                    {(issue.expected || issue.actual) && (
                      <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px]">
                        {issue.expected && <span>Expected: {issue.expected}</span>}
                        {issue.actual && <span>Actual: {issue.actual}</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tabs Container */}
          <div className="rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex border-b border-slate-200 px-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab("fields")}
                className={`border-b-2 px-3 py-3 text-xs font-semibold transition ${
                  activeTab === "fields"
                    ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Extracted Fields & Line Items
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("audit")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-3 text-xs font-semibold transition ${
                  activeTab === "audit"
                    ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                    : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Audit Trail ({doc.auditTrail.length})
              </button>
            </div>

            {activeTab === "fields" ? (
              <div className="space-y-6 p-5">
                {/* Structured Fields Grid */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Vendor Name
                      </label>
                      {confidenceBadge(doc.confidence.vendorName)}
                    </div>
                    <input
                      type="text"
                      value={draft.vendorName}
                      onChange={(e) => setDraft({ ...draft, vendorName: e.target.value })}
                      onBlur={(e) => commitFieldChange("vendorName", e.target.value, "Vendor Name")}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Invoice Number
                      </label>
                      {confidenceBadge(doc.confidence.invoiceNumber)}
                    </div>
                    <input
                      type="text"
                      value={draft.invoiceNumber}
                      onChange={(e) => setDraft({ ...draft, invoiceNumber: e.target.value })}
                      onBlur={(e) =>
                        commitFieldChange("invoiceNumber", e.target.value, "Invoice Number")
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Issue Date
                      </label>
                      {confidenceBadge(doc.confidence.issueDate)}
                    </div>
                    <input
                      type="date"
                      value={draft.issueDate}
                      onChange={(e) => commitFieldChange("issueDate", e.target.value, "Issue Date")}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Due Date
                      </label>
                      {confidenceBadge(doc.confidence.dueDate)}
                    </div>
                    <input
                      type="date"
                      value={draft.dueDate}
                      onChange={(e) => commitFieldChange("dueDate", e.target.value, "Due Date")}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Spend Category
                      </label>
                      {confidenceBadge(doc.confidence.category)}
                    </div>
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        commitFieldChange(
                          "category",
                          e.target.value as ExpenseCategory,
                          "Category"
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Currency
                      </label>
                      {confidenceBadge(doc.confidence.currency)}
                    </div>
                    <input
                      type="text"
                      maxLength={3}
                      value={draft.currency}
                      onChange={(e) =>
                        setDraft({ ...draft, currency: e.target.value.toUpperCase() })
                      }
                      onBlur={(e) =>
                        commitFieldChange("currency", e.target.value.toUpperCase(), "Currency")
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs uppercase text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                {/* Monetary Summary */}
                <div className="grid gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Subtotal
                      </label>
                      {confidenceBadge(doc.confidence.subtotal)}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      value={draft.subtotal}
                      onChange={(e) =>
                        setDraft({ ...draft, subtotal: Number(e.target.value) || 0 })
                      }
                      onBlur={(e) =>
                        commitFieldChange("subtotal", Number(e.target.value) || 0, "Subtotal")
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Tax Amount
                      </label>
                      {confidenceBadge(doc.confidence.taxAmount)}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      value={draft.taxAmount}
                      onChange={(e) =>
                        setDraft({ ...draft, taxAmount: Number(e.target.value) || 0 })
                      }
                      onBlur={(e) =>
                        commitFieldChange("taxAmount", Number(e.target.value) || 0, "Tax Amount")
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Total Amount
                      </label>
                      {confidenceBadge(doc.confidence.totalAmount)}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      value={draft.totalAmount}
                      onChange={(e) =>
                        setDraft({ ...draft, totalAmount: Number(e.target.value) || 0 })
                      }
                      onBlur={(e) =>
                        commitFieldChange(
                          "totalAmount",
                          Number(e.target.value) || 0,
                          "Total Amount"
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Line Items Table */}
                <div>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Line Items ({draft.lineItems.length})
                      </h4>
                      <span className="font-mono text-[11px] text-slate-500">
                        Sum: {formatMoney(lineItemsSum, draft.currency)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRecalculateFromLines}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Calculator className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                        Sync Totals from Lines
                      </button>
                      <button
                        type="button"
                        onClick={handleAddLineItem}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        <Plus className="h-3 w-3" />
                        Add Row
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                          <th className="px-3 py-2">Description</th>
                          <th className="w-20 px-2 py-2 text-right">Qty</th>
                          <th className="w-28 px-2 py-2 text-right">Unit Price</th>
                          <th className="w-28 px-2 py-2 text-right">Amount</th>
                          <th className="w-10 px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                        {draft.lineItems.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                              No line items extracted. Click &ldquo;Add Row&rdquo; to insert one.
                            </td>
                          </tr>
                        ) : (
                          draft.lineItems.map((item, idx) => (
                            <tr key={item.id}>
                              <td className="px-2 py-1.5">
                                <input
                                  type="text"
                                  value={item.description}
                                  onChange={(e) =>
                                    handleLineItemChange(idx, "description", e.target.value)
                                  }
                                  onBlur={() => handleLineItemBlur(idx)}
                                  className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:text-white dark:focus:bg-slate-950"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={item.qty}
                                  onChange={(e) =>
                                    handleLineItemChange(idx, "qty", e.target.value)
                                  }
                                  onBlur={() => handleLineItemBlur(idx)}
                                  className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-right font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:text-white dark:focus:bg-slate-950"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={item.unitPrice}
                                  onChange={(e) =>
                                    handleLineItemChange(idx, "unitPrice", e.target.value)
                                  }
                                  onBlur={() => handleLineItemBlur(idx)}
                                  className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-right font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:text-white dark:focus:bg-slate-950"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={item.amount}
                                  onChange={(e) =>
                                    handleLineItemChange(idx, "amount", e.target.value)
                                  }
                                  onBlur={() => handleLineItemBlur(idx)}
                                  className="w-full rounded border border-transparent bg-transparent px-2 py-1 text-right font-mono text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:text-white dark:focus:bg-slate-950"
                                />
                              </td>
                              <td className="px-1.5 py-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLineItem(idx)}
                                  aria-label={`Remove line item ${idx + 1}`}
                                  className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* Audit Trail Tab */
              <div className="p-5">
                <div className="space-y-3">
                  {doc.auditTrail.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-white">
                            {entry.summary}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {new Date(entry.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Actor: {entry.actor}
                          {entry.previousValue !== undefined && entry.nextValue !== undefined && (
                            <span className="ml-2 font-mono">
                              ({entry.previousValue || "empty"} → {entry.nextValue || "empty"})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
