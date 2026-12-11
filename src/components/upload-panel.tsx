"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  FileText,
  Loader2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  isAllowedMimeType,
} from "@/lib/schemas/extraction";
import { CLICKABLE_SAMPLE_DOCUMENTS, type ClickableSampleDocument } from "@/lib/samples/seed-data";
import type { ExtractedInvoiceData, FieldConfidence } from "@/types/document";

export interface ExtractedUploadSuccess {
  file: File;
  dataUrl: string;
  data: ExtractedInvoiceData;
  confidence: FieldConfidence;
  source: "sample_upload" | "user_upload";
}

interface UploadPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onExtracted: (result: ExtractedUploadSuccess) => void;
}

export function UploadPanel({ isOpen, onClose, onExtracted }: UploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number>(0);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  if (!isOpen) return null;

  const processFile = async (
    file: File,
    source: "sample_upload" | "user_upload"
  ) => {
    setErrorMessage(null);

    if (!isAllowedMimeType(file.type)) {
      setErrorMessage(
        `Unsupported file format (${file.type || "unknown"}). Please upload a PDF, PNG, JPG, or WebP document.`
      );
      return;
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMessage(
        `File size must be under ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB.`
      );
      return;
    }

    setIsProcessing(true);
    setProcessingLabel(`Analyzing ${file.name}...`);

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        retryAfterSeconds?: number;
        data?: ExtractedInvoiceData;
        confidence?: FieldConfidence;
      };

      if (!response.ok) {
        if (payload.retryAfterSeconds && payload.retryAfterSeconds > 0) {
          setRetryCountdown(payload.retryAfterSeconds);
        }
        setErrorMessage(
          payload.error || `Extraction failed (HTTP ${response.status}). Please try again.`
        );
        return;
      }

      if (!payload.data || !payload.confidence) {
        setErrorMessage("Received incomplete extraction payload from server.");
        return;
      }

      onExtracted({
        file,
        dataUrl,
        data: payload.data,
        confidence: payload.confidence,
        source,
      });
    } catch {
      setErrorMessage("Network error while communicating with extraction service.");
    } finally {
      setIsProcessing(false);
      setProcessingLabel("");
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void processFile(file, "user_upload");
    }
    event.target.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file, "user_upload");
    }
  };

  const handleSampleClick = (sample: ClickableSampleDocument) => {
    if (isProcessing || retryCountdown > 0) return;
    const file = sample.buildFile();
    void processFile(file, "sample_upload");
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Ingest & Extract Document
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Upload a vendor invoice or receipt (PDF, PNG, JPG, WebP up to 10 MB) for structured
            extraction and automated rule verification.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isProcessing}
          aria-label="Close uploader"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isProcessing) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !isProcessing && retryCountdown === 0 && fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isProcessing && retryCountdown === 0) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-500/10"
            : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/60 dark:border-slate-700/80 dark:bg-slate-950/40 dark:hover:border-slate-600"
        } ${isProcessing ? "pointer-events-none opacity-80" : ""}`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_MIME_TYPES.join(",")}
          onChange={handleFileChange}
          className="hidden"
        />

        {isProcessing ? (
          <div className="flex flex-col items-center gap-2.5">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600 dark:text-indigo-400" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {processingLabel}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Parsing line items, tax breakdown, and running deterministic verification...
            </p>
          </div>
        ) : (
          <>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
              <UploadCloud className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
              Drop invoice PDF or image here, or{" "}
              <span className="text-indigo-600 underline-offset-2 hover:underline dark:text-indigo-400">
                browse files
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Supports PDF, PNG, JPG, WebP · Max 10 MB
            </p>
          </>
        )}
      </div>

      {/* Error / Rate Limit Feedback */}
      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="flex-1">
            <p className="font-medium">{errorMessage}</p>
            {retryCountdown > 0 && (
              <p className="mt-1 text-rose-700/90 dark:text-rose-300/90">
                Ready to retry in <span className="font-mono font-semibold">{retryCountdown}s</span>
                .
              </p>
            )}
          </div>
        </div>
      )}

      {/* 3 Clickable Sample Documents */}
      <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            Test live extraction with a sample invoice
          </span>
          <span className="text-[11px] text-slate-400">One-click end-to-end capture</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {CLICKABLE_SAMPLE_DOCUMENTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isProcessing || retryCountdown > 0}
              onClick={() => handleSampleClick(sample)}
              className="group flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/5"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  {sample.label}
                </span>
                <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {sample.badge}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                {sample.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
