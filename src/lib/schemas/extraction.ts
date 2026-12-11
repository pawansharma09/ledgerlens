import { z } from "zod";
import { EXPENSE_CATEGORIES, type ExtractedInvoiceData, type FieldConfidence } from "@/types/document";

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ConfidenceScoreSchema = z.number().min(0).max(1).catch(0.85);

const DateStringSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const isoPrefix = /^(\d{4}-\d{2}-\d{2})T/.exec(val);
    if (isoPrefix?.[1]) return isoPrefix[1];
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, "0");
      const day = String(parsed.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    return "";
  });

const CurrencySchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return "USD";
    const upper = val.toUpperCase();
    if (/^[A-Z]{3}$/.test(upper)) return upper;
    if (val.includes("$")) return "USD";
    if (val.includes("€")) return "EUR";
    if (val.includes("£")) return "GBP";
    return "USD";
  });

const CategorySchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((val) => {
    if (!val) return "Other" as const;
    const exact = EXPENSE_CATEGORIES.find(
      (cat) => cat.toLowerCase() === val.toLowerCase()
    );
    if (exact) return exact;
    const lower = val.toLowerCase();
    if (lower.includes("cloud") || lower.includes("aws") || lower.includes("infra") || lower.includes("hosting")) {
      return "Cloud & Infrastructure" as const;
    }
    if (lower.includes("saas") || lower.includes("software") || lower.includes("subscription")) {
      return "SaaS & Software" as const;
    }
    if (lower.includes("legal") || lower.includes("compliance") || lower.includes("audit")) {
      return "Legal & Compliance" as const;
    }
    if (lower.includes("consult") || lower.includes("service") || lower.includes("advisory")) {
      return "Professional Services" as const;
    }
    if (lower.includes("market") || lower.includes("ads") || lower.includes("growth")) {
      return "Marketing & Growth" as const;
    }
    if (lower.includes("office") || lower.includes("supply") || lower.includes("operations")) {
      return "Office & Operations" as const;
    }
    if (lower.includes("travel") || lower.includes("flight") || lower.includes("hotel") || lower.includes("event")) {
      return "Travel & Events" as const;
    }
    return "Other" as const;
  });

export const GeminiLineItemSchema = z.object({
  description: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => v || "Unspecified line item"),
  qty: z.number().finite().nonnegative().catch(1),
  unitPrice: z.number().finite().catch(0),
  amount: z.number().finite().catch(0),
});

export const GeminiConfidenceSchema = z
  .object({
    vendorName: ConfidenceScoreSchema,
    invoiceNumber: ConfidenceScoreSchema,
    issueDate: ConfidenceScoreSchema,
    dueDate: ConfidenceScoreSchema,
    currency: ConfidenceScoreSchema,
    subtotal: ConfidenceScoreSchema,
    taxAmount: ConfidenceScoreSchema,
    totalAmount: ConfidenceScoreSchema,
    lineItems: ConfidenceScoreSchema,
    category: ConfidenceScoreSchema,
    overall: ConfidenceScoreSchema,
  })
  .default({
    vendorName: 0.85,
    invoiceNumber: 0.85,
    issueDate: 0.85,
    dueDate: 0.85,
    currency: 0.9,
    subtotal: 0.85,
    taxAmount: 0.85,
    totalAmount: 0.85,
    lineItems: 0.85,
    category: 0.85,
    overall: 0.85,
  });

export const GeminiExtractionSchema = z.object({
  vendorName: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => v ?? ""),
  invoiceNumber: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => v ?? ""),
  issueDate: DateStringSchema,
  dueDate: DateStringSchema,
  currency: CurrencySchema,
  subtotal: z.number().finite().catch(0),
  taxAmount: z.number().finite().catch(0),
  totalAmount: z.number().finite().catch(0),
  category: CategorySchema,
  lineItems: z.array(GeminiLineItemSchema).default([]),
  confidence: GeminiConfidenceSchema,
});

export type RawGeminiExtraction = z.input<typeof GeminiExtractionSchema>;

export interface ParsedExtractionPayload {
  data: ExtractedInvoiceData;
  confidence: FieldConfidence;
}

/**
 * Validates and normalizes the raw JSON object returned by Gemini.
 * Throws a ZodError if the top-level structure is fundamentally invalid.
 */
export function parseGeminiExtraction(raw: unknown): ParsedExtractionPayload {
  const parsed = GeminiExtractionSchema.parse(raw);

  return {
    data: {
      vendorName: parsed.vendorName,
      invoiceNumber: parsed.invoiceNumber,
      issueDate: parsed.issueDate,
      dueDate: parsed.dueDate,
      currency: parsed.currency,
      subtotal: parsed.subtotal,
      taxAmount: parsed.taxAmount,
      totalAmount: parsed.totalAmount,
      category: parsed.category,
      lineItems: parsed.lineItems.map((item, idx) => ({
        id: `li-${idx + 1}-${cryptoRandomSuffix()}`,
        description: item.description,
        qty: item.qty,
        unitPrice: item.unitPrice,
        amount: item.amount,
      })),
    },
    confidence: parsed.confidence,
  };
}

function cryptoRandomSuffix(): string {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

export function isAllowedMimeType(mimeType: string): mimeType is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mimeType);
}
