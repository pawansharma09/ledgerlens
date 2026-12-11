"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Layers,
  Moon,
  Plus,
  RotateCcw,
  Sun,
} from "lucide-react";
import type {
  ApprovalStatus,
  AuditLogEntry,
  DocumentRecord,
  ExtractedInvoiceData,
} from "@/types/document";
import {
  DEFAULT_WORKSPACE_ID,
  documentRepository,
} from "@/lib/repository/document-repository";
import { createSeedWorkspaceDocuments } from "@/lib/samples/seed-data";
import {
  computeDefaultApprovalStatus,
  revalidateWorkspace,
  validateDocument,
} from "@/lib/validation/engine";
import { useTheme } from "@/components/theme-provider";
import { LandingView } from "@/components/landing-view";
import { KpiBar } from "@/components/kpi-bar";
import { AnalyticsCharts } from "@/components/analytics-charts";
import { UploadPanel, type ExtractedUploadSuccess } from "@/components/upload-panel";
import { DocumentLedger } from "@/components/document-ledger";
import { ReviewStudio } from "@/components/review-studio";

const WORKSPACE_ENTERED_KEY = "ledgerlens_workspace_active";

function createAuditEntry(
  action: AuditLogEntry["action"],
  summary: string,
  extra?: Pick<AuditLogEntry, "field" | "previousValue" | "nextValue">
): AuditLogEntry {
  return {
    id: `audit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    action,
    actor: "Finance Reviewer",
    summary,
    ...extra,
  };
}

export function WorkspaceApp() {
  const { theme, toggleTheme } = useTheme();
  const [inWorkspace, setInWorkspace] = useState(false);
  const [isHydrating, setIsHydrating] = useState(true);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [isUploaderOpen, setIsUploaderOpen] = useState(false);

  const loadOrSeedWorkspace = useCallback(async () => {
    const existing = await documentRepository.list(DEFAULT_WORKSPACE_ID);
    if (existing.length > 0) {
      setDocuments(revalidateWorkspace(existing));
      return;
    }
    const seeded = createSeedWorkspaceDocuments();
    await documentRepository.saveAll(seeded);
    setDocuments(seeded);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const enteredBefore =
          typeof window !== "undefined" &&
          window.sessionStorage.getItem(WORKSPACE_ENTERED_KEY) === "1";
        await loadOrSeedWorkspace();
        if (active && enteredBefore) {
          setInWorkspace(true);
        }
      } finally {
        if (active) setIsHydrating(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadOrSeedWorkspace]);

  const handleLaunchWorkspace = (openUploader = false) => {
    setInWorkspace(true);
    setSelectedDocId(null);
    setIsUploaderOpen(openUploader);
    try {
      window.sessionStorage.setItem(WORKSPACE_ENTERED_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  };

  const handleReturnToLanding = () => {
    setInWorkspace(false);
    setSelectedDocId(null);
    try {
      window.sessionStorage.removeItem(WORKSPACE_ENTERED_KEY);
    } catch {
      // Ignore storage failures
    }
  };

  const handleResetDemo = async () => {
    await documentRepository.clearWorkspace(DEFAULT_WORKSPACE_ID);
    const seeded = createSeedWorkspaceDocuments();
    await documentRepository.saveAll(seeded);
    setDocuments(seeded);
    setSelectedDocId(null);
    setIsUploaderOpen(false);
  };

  const handleDocumentExtracted = async (result: ExtractedUploadSuccess) => {
    const now = new Date().toISOString();
    const newId = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    const initialValidation = validateDocument({
      id: newId,
      data: result.data,
      confidence: result.confidence,
      approvalStatus: "Pending",
      peerDocuments: documents,
    });

    const newRecord: DocumentRecord = {
      id: newId,
      workspaceId: DEFAULT_WORKSPACE_ID,
      createdAt: now,
      updatedAt: now,
      source: result.source,
      approvalStatus: computeDefaultApprovalStatus(initialValidation),
      data: result.data,
      confidence: result.confidence,
      validation: initialValidation,
      preview: {
        fileName: result.file.name,
        mimeType: result.file.type,
        fileSizeBytes: result.file.size,
        dataUrl: result.dataUrl,
      },
      auditTrail: [
        {
          id: `audit-${Date.now().toString(36)}`,
          timestamp: now,
          action: "AI_EXTRACTED",
          actor: "LedgerLens AI Engine",
          summary: `Extracted ${result.data.lineItems.length} line item(s) from ${result.file.name} (${Math.round(result.confidence.overall * 100)}% overall confidence).`,
        },
      ],
    };

    const nextDocs = revalidateWorkspace([newRecord, ...documents]);
    setDocuments(nextDocs);
    await documentRepository.saveAll(nextDocs);
    setIsUploaderOpen(false);
    setSelectedDocId(newId);
  };

  const handleUpdateData = async (
    docId: string,
    nextData: ExtractedInvoiceData,
    summary: string,
    field?: string,
    previousValue?: string,
    nextValue?: string
  ) => {
    const now = new Date().toISOString();
    const auditAction = field === "lineItems" ? "LINE_ITEMS_UPDATED" : "FIELD_UPDATED";

    const updatedList = documents.map((doc) => {
      if (doc.id !== docId) return doc;
      return {
        ...doc,
        updatedAt: now,
        data: nextData,
        auditTrail: [
          createAuditEntry(auditAction, summary, { field, previousValue, nextValue }),
          ...doc.auditTrail,
        ],
      };
    });

    const revalidated = revalidateWorkspace(updatedList);
    setDocuments(revalidated);
    await documentRepository.saveAll(revalidated);
  };

  const handleChangeApprovalStatus = async (docId: string, status: ApprovalStatus) => {
    const now = new Date().toISOString();
    const updatedList = documents.map((doc) => {
      if (doc.id !== docId || doc.approvalStatus === status) return doc;
      return {
        ...doc,
        updatedAt: now,
        approvalStatus: status,
        auditTrail: [
          createAuditEntry("STATUS_CHANGED", `Changed approval status to ${status}`, {
            field: "approvalStatus",
            previousValue: doc.approvalStatus,
            nextValue: status,
          }),
          ...doc.auditTrail,
        ],
      };
    });

    const revalidated = revalidateWorkspace(updatedList);
    setDocuments(revalidated);
    await documentRepository.saveAll(revalidated);
  };

  const handleRerunValidation = async (docId: string) => {
    const now = new Date().toISOString();
    const updatedList = documents.map((doc) => {
      if (doc.id !== docId) return doc;
      return {
        ...doc,
        updatedAt: now,
        auditTrail: [
          createAuditEntry("VALIDATION_RERUN", "Re-ran deterministic validation checks"),
          ...doc.auditTrail,
        ],
      };
    });

    const revalidated = revalidateWorkspace(updatedList);
    setDocuments(revalidated);
    await documentRepository.saveAll(revalidated);
  };

  const handleDeleteDocument = async (docId: string) => {
    const remaining = revalidateWorkspace(documents.filter((d) => d.id !== docId));
    setDocuments(remaining);
    await documentRepository.delete(docId);
    await documentRepository.saveAll(remaining);
    setSelectedDocId(null);
  };

  const selectedIndex = useMemo(
    () => documents.findIndex((d) => d.id === selectedDocId),
    [documents, selectedDocId]
  );
  const selectedDocument = selectedIndex >= 0 ? documents[selectedIndex] : null;

  if (isHydrating) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#090d16]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          Initializing LedgerLens...
        </div>
      </div>
    );
  }

  if (!inWorkspace) {
    return <LandingView onLaunchWorkspace={handleLaunchWorkspace} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      {/* Workspace Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090d16]/85">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReturnToLanding}
              className="flex items-center gap-2.5 rounded-lg transition hover:opacity-80"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm dark:bg-indigo-600">
                <Layers className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold tracking-tight">LedgerLens</span>
            </button>

            <span className="hidden h-4 w-px bg-slate-200 dark:bg-slate-800 sm:inline-block" />
            <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 sm:inline-block">
              Acme Enterprise · AP Workspace
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedDocId(null);
                setIsUploaderOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Upload Invoice
            </button>

            <button
              type="button"
              onClick={() => void handleResetDemo()}
              title="Restore default workspace invoices"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Workspace</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {selectedDocument ? (
          <ReviewStudio
            document={selectedDocument}
            hasPrevious={selectedIndex > 0}
            hasNext={selectedIndex < documents.length - 1}
            onPrevious={() => {
              const prev = documents[selectedIndex - 1];
              if (prev) setSelectedDocId(prev.id);
            }}
            onNext={() => {
              const next = documents[selectedIndex + 1];
              if (next) setSelectedDocId(next.id);
            }}
            onBack={() => setSelectedDocId(null)}
            onUpdateData={(docId, nextData, summary, field, prevVal, nextVal) =>
              void handleUpdateData(docId, nextData, summary, field, prevVal, nextVal)
            }
            onChangeApprovalStatus={(docId, status) =>
              void handleChangeApprovalStatus(docId, status)
            }
            onRerunValidation={(docId) => void handleRerunValidation(docId)}
            onDeleteDocument={(docId) => void handleDeleteDocument(docId)}
          />
        ) : (
          <>
            <UploadPanel
              isOpen={isUploaderOpen}
              onClose={() => setIsUploaderOpen(false)}
              onExtracted={(result) => void handleDocumentExtracted(result)}
            />

            <KpiBar documents={documents} />

            <AnalyticsCharts documents={documents} />

            <DocumentLedger
              documents={documents}
              onSelectDocument={(id) => setSelectedDocId(id)}
            />
          </>
        )}
      </main>
    </div>
  );
}
