import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  EXPENSE_CATEGORIES,
  type ExtractedInvoiceData,
  type FieldConfidence,
} from "@/types/document";
import { parseGeminiExtraction } from "@/lib/schemas/extraction";

export class ExtractionServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "ExtractionServiceError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const EXTRACTION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    vendorName: {
      type: Type.STRING,
      nullable: true,
      description: "Legal or trading name of the vendor/supplier issuing the invoice or receipt.",
    },
    invoiceNumber: {
      type: Type.STRING,
      nullable: true,
      description: "Invoice, receipt, or reference number.",
    },
    issueDate: {
      type: Type.STRING,
      nullable: true,
      description: "Issue date formatted strictly as YYYY-MM-DD, or null if absent.",
    },
    dueDate: {
      type: Type.STRING,
      nullable: true,
      description: "Payment due date formatted strictly as YYYY-MM-DD, or null if absent.",
    },
    currency: {
      type: Type.STRING,
      description: "3-letter ISO 4217 currency code such as USD, EUR, GBP, CAD.",
    },
    subtotal: {
      type: Type.NUMBER,
      description: "Subtotal before tax as printed on the document. Do not auto-correct arithmetic errors.",
    },
    taxAmount: {
      type: Type.NUMBER,
      description: "Total tax/VAT/GST amount as printed on the document (0 if none).",
    },
    totalAmount: {
      type: Type.NUMBER,
      description: "Grand total amount as printed on the document. Do not auto-correct arithmetic errors.",
    },
    category: {
      type: Type.STRING,
      description: `Best-fit B2B spend category from: ${EXPENSE_CATEGORIES.join(", ")}.`,
    },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          qty: { type: Type.NUMBER },
          unitPrice: { type: Type.NUMBER },
          amount: { type: Type.NUMBER },
        },
        required: ["description", "qty", "unitPrice", "amount"],
      },
    },
    confidence: {
      type: Type.OBJECT,
      properties: {
        vendorName: { type: Type.NUMBER },
        invoiceNumber: { type: Type.NUMBER },
        issueDate: { type: Type.NUMBER },
        dueDate: { type: Type.NUMBER },
        currency: { type: Type.NUMBER },
        subtotal: { type: Type.NUMBER },
        taxAmount: { type: Type.NUMBER },
        totalAmount: { type: Type.NUMBER },
        lineItems: { type: Type.NUMBER },
        category: { type: Type.NUMBER },
        overall: { type: Type.NUMBER },
      },
      required: [
        "vendorName",
        "invoiceNumber",
        "issueDate",
        "dueDate",
        "currency",
        "subtotal",
        "taxAmount",
        "totalAmount",
        "lineItems",
        "category",
        "overall",
      ],
    },
  },
  required: [
    "vendorName",
    "invoiceNumber",
    "issueDate",
    "dueDate",
    "currency",
    "subtotal",
    "taxAmount",
    "totalAmount",
    "category",
    "lineItems",
    "confidence",
  ],
};

const SYSTEM_PROMPT = `You are LedgerLens, an enterprise B2B accounts-payable document extraction engine.
Extract the invoice or receipt fields accurately into the requested JSON schema.

Critical extraction rules:
1. Transcribe printed numbers EXACTLY as shown on the document (subtotal, taxAmount, totalAmount, lineItem qty/unitPrice/amount). NEVER silently fix arithmetic discrepancies—our downstream deterministic validation engine inspects printed totals for anomalies.
2. Format dates strictly as YYYY-MM-DD. Return null if a date is not present.
3. Return a 3-letter ISO currency code (e.g. USD, EUR, GBP). Default to USD if "$" is shown without country context.
4. Provide realistic confidence scores between 0.0 and 1.0 for each field based on legibility and certainty.
5. Classify the invoice into one of these exact categories: ${EXPENSE_CATEGORIES.join(", ")}.`;

export interface ExtractDocumentOutput {
  data: ExtractedInvoiceData;
  confidence: FieldConfidence;
  modelUsed: string;
}

export async function extractInvoiceWithGemini(params: {
  fileBuffer: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<ExtractDocumentOutput> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ExtractionServiceError(
      "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to your environment variables to enable live AI extraction.",
      503,
      "MISSING_API_KEY"
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const ai = new GoogleGenAI({ apiKey });
  const base64Data = params.fileBuffer.toString("base64");

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: params.mimeType,
                  data: base64Data,
                },
              },
              {
                text: `Extract all structured invoice and receipt fields from "${params.fileName}".`,
              },
            ],
          },
        ],
        config: {
          systemInstruction: SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseSchema: EXTRACTION_RESPONSE_SCHEMA,
          temperature: 0.1,
        },
      });

      const rawText = response.text;
      if (!rawText) {
        throw new ExtractionServiceError(
          "The AI model returned an empty extraction response.",
          502,
          "EMPTY_MODEL_RESPONSE"
        );
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        throw new ExtractionServiceError(
          "The AI model returned malformed JSON that could not be parsed.",
          502,
          "INVALID_JSON_RESPONSE"
        );
      }

      const parsed = parseGeminiExtraction(rawJson);
      return {
        data: parsed.data,
        confidence: parsed.confidence,
        modelUsed: model,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof ExtractionServiceError) {
        throw error;
      }

      const mapped = mapGeminiApiError(error);
      if (mapped.statusCode === 429 || mapped.statusCode === 401 || mapped.statusCode === 403) {
        throw mapped;
      }

      if (attempt < maxAttempts) {
        await sleep(650 * attempt);
        continue;
      }
      throw mapped;
    }
  }

  throw mapGeminiApiError(lastError);
}

function mapGeminiApiError(error: unknown): ExtractionServiceError {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit")
  ) {
    return new ExtractionServiceError(
      "Free-tier Gemini API rate limit reached. Please wait ~30 seconds before extracting another document.",
      429,
      "UPSTREAM_RATE_LIMIT",
      30
    );
  }

  if (lower.includes("api_key") || lower.includes("401") || lower.includes("403") || lower.includes("permission")) {
    return new ExtractionServiceError(
      "Gemini API key was rejected. Verify GEMINI_API_KEY in your server environment.",
      502,
      "INVALID_API_KEY"
    );
  }

  return new ExtractionServiceError(
    "Document extraction failed due to an upstream processing error. Please retry.",
    502,
    "EXTRACTION_FAILED"
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
