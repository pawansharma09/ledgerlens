"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  Download,
  FileJson,
  Search,
} from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  type ApprovalStatus,
  type DocumentRecord,
  type ValidationStatus,
} from "@/types/document";
import { ApprovalBadge, ValidationBadge } from "@/components/status-badges";
import { formatMoney } from "@/lib/validation/engine";
import {
  documentsToCsv,
  documentsToJson,
  triggerBrowserDownload,
} from "@/lib/export/exporters";

type SortKey = "vendorName" | "invoiceNumber" | "issueDate" | "dueDate" | "totalAmount";
type SortDir = "asc" | "desc";

interface DocumentLedgerProps {
  documents: DocumentRecord[];
  onSelectDocument: (id: string) => void;
}

export function DocumentLedger({ documents, onSelectDocument }: DocumentLedgerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [validationFilter, setValidationFilter] = useState<ValidationStatus | "All">("All");
  const [approvalFilter, setApprovalFilter] = useState<ApprovalStatus | "All">("All");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [sortKey, setSortKey] = useState<SortKey>("issueDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = documents.filter((doc) => {
      if (validationFilter !== "All" && doc.validation.status !== validationFilter) {
        return false;
      }
      if (approvalFilter !== "All" && doc.approvalStatus !== approvalFilter) {
        return false;
      }
      if (categoryFilter !== "All" && doc.data.category !== categoryFilter) {
        return false;
      }
      if (!query) return true;

      const haystack = [
        doc.data.vendorName,
        doc.data.invoiceNumber,
        doc.data.category,
        doc.preview.fileName,
        ...doc.data.lineItems.map((item) => item.description),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    return filtered.sort((a, b) => {
      let comparison = 0;
      if (sortKey === "totalAmount") {
        comparison = a.data.totalAmount - b.data.totalAmount;
      } else {
        comparison = (a.data[sortKey] || "").localeCompare(b.data[sortKey] || "");
      }
      return sortDir === "asc" ? comparison : -comparison;
    });
  }, [documents, searchQuery, validationFilter, approvalFilter, categoryFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "totalAmount" || key === "issueDate" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
    );
  };

  const handleExportCsv = () => {
    const csv = documentsToCsv(filteredDocuments);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(csv, `ledgerlens-export-${stamp}.csv`, "text/csv;charset=utf-8;");
  };

  const handleExportJson = () => {
    const json = documentsToJson(filteredDocuments);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBrowserDownload(json, `ledgerlens-export-${stamp}.json`, "application/json");
  };

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vendor, invoice #, line item..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/60 dark:text-white dark:focus:border-indigo-400"
            />
          </div>

          <select
            aria-label="Filter by validation status"
            value={validationFilter}
            onChange={(e) => setValidationFilter(e.target.value as ValidationStatus | "All")}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">Validation: All</option>
            <option value="Verified">Verified</option>
            <option value="Needs Review">Needs Review</option>
            <option value="Flagged">Flagged</option>
          </select>

          <select
            aria-label="Filter by approval status"
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value as ApprovalStatus | "All")}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">Status: All</option>
            <option value="Approved">Approved</option>
            <option value="Pending">Pending</option>
            <option value="Flagged">Flagged</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">Category: All</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredDocuments.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={filteredDocuments.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("vendorName")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Vendor {renderSortIcon("vendorName")}
                </button>
              </th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("invoiceNumber")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Invoice # {renderSortIcon("invoiceNumber")}
                </button>
              </th>
              <th className="hidden px-4 py-3 md:table-cell">Category</th>
              <th className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort("issueDate")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Issue Date {renderSortIcon("issueDate")}
                </button>
              </th>
              <th className="hidden px-4 py-3 sm:table-cell">
                <button
                  type="button"
                  onClick={() => toggleSort("dueDate")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Due Date {renderSortIcon("dueDate")}
                </button>
              </th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("totalAmount")}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Total {renderSortIcon("totalAmount")}
                </button>
              </th>
              <th className="px-4 py-3">Validation</th>
              <th className="hidden px-4 py-3 lg:table-cell">Approval</th>
              <th className="w-8 px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {filteredDocuments.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-500">
                  No documents match the current filters.
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc) => (
                <tr
                  key={doc.id}
                  onClick={() => onSelectDocument(doc.id)}
                  className="group cursor-pointer transition hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-slate-900 dark:text-white">
                      {doc.data.vendorName || "Unnamed Vendor"}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {doc.data.lineItems.length} line item
                      {doc.data.lineItems.length === 1 ? "" : "s"} ·{" "}
                      {Math.round((doc.confidence.overall ?? 0) * 100)}% conf.
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-300">
                    {doc.data.invoiceNumber || "—"}
                  </td>
                  <td className="hidden px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 md:table-cell">
                    {doc.data.category}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {doc.data.issueDate || "—"}
                  </td>
                  <td className="hidden px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300 sm:table-cell">
                    {doc.data.dueDate || "—"}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatMoney(doc.data.totalAmount, doc.data.currency)}
                  </td>
                  <td className="px-4 py-3.5">
                    <ValidationBadge status={doc.validation.status} />
                    {doc.validation.issues[0] && (
                      <div className="mt-1 max-w-[200px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {doc.validation.issues[0].title}
                      </div>
                    )}
                  </td>
                  <td className="hidden px-4 py-3.5 lg:table-cell">
                    <ApprovalBadge status={doc.approvalStatus} />
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
