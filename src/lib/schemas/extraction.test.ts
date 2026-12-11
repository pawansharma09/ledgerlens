import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { isAllowedMimeType, parseGeminiExtraction } from "@/lib/schemas/extraction";

describe("parseGeminiExtraction", () => {
  it("parses and normalizes a valid structured extraction payload", () => {
    const raw = {
      vendorName: "  Datadog, Inc. ",
      invoiceNumber: "DD-774102",
      issueDate: "2026-10-18",
      dueDate: "2026-11-17",
      currency: "usd",
      subtotal: 2000,
      taxAmount: 180,
      totalAmount: 2180,
      category: "SaaS & Software",
      lineItems: [
        {
          description: "APM Pro Host Monitoring",
          qty: 40,
          unitPrice: 35,
          amount: 1400,
        },
        {
          description: "Log Management",
          qty: 1,
          unitPrice: 600,
          amount: 600,
        },
      ],
      confidence: {
        vendorName: 0.99,
        invoiceNumber: 0.97,
        issueDate: 0.95,
        dueDate: 0.94,
        currency: 1,
        subtotal: 0.98,
        taxAmount: 0.96,
        totalAmount: 0.99,
        lineItems: 0.95,
        category: 0.93,
        overall: 0.97,
      },
    };

    const result = parseGeminiExtraction(raw);

    expect(result.data.vendorName).toBe("Datadog, Inc.");
    expect(result.data.currency).toBe("USD");
    expect(result.data.category).toBe("SaaS & Software");
    expect(result.data.lineItems).toHaveLength(2);
    expect(result.data.lineItems[0]?.id).toMatch(/^li-1-/);
    expect(result.confidence.overall).toBe(0.97);
  });

  it("normalizes currency symbols, loose dates, and unknown categories safely", () => {
    const raw = {
      vendorName: "EuroCloud GmbH",
      invoiceNumber: "EC-101",
      issueDate: "November 5, 2026",
      dueDate: null,
      currency: "€",
      subtotal: 500,
      taxAmount: 95,
      totalAmount: 595,
      category: "Cloud Hosting Infrastructure",
      lineItems: [],
    };

    const result = parseGeminiExtraction(raw);

    expect(result.data.currency).toBe("EUR");
    expect(result.data.issueDate).toBe("2026-11-05");
    expect(result.data.dueDate).toBe("");
    expect(result.data.category).toBe("Cloud & Infrastructure");
    expect(result.confidence.overall).toBe(0.85);
  });

  it("falls back to 'Other' for unrecognized spend categories", () => {
    const raw = {
      vendorName: "Acme Corp",
      invoiceNumber: "INV-1",
      issueDate: "2026-12-01",
      dueDate: "2026-12-31",
      currency: "GBP",
      subtotal: 100,
      taxAmount: 20,
      totalAmount: 120,
      category: "Unclassified Miscellaneous",
      lineItems: [],
    };

    const result = parseGeminiExtraction(raw);
    expect(result.data.category).toBe("Other");
  });

  it("throws ZodError when top-level payload is not an object", () => {
    expect(() => parseGeminiExtraction(null)).toThrow(ZodError);
    expect(() => parseGeminiExtraction("invalid json")).toThrow(ZodError);
  });

  it("validates allowed upload MIME types strictly", () => {
    expect(isAllowedMimeType("application/pdf")).toBe(true);
    expect(isAllowedMimeType("image/png")).toBe(true);
    expect(isAllowedMimeType("image/jpeg")).toBe(true);
    expect(isAllowedMimeType("image/webp")).toBe(true);
    expect(isAllowedMimeType("text/plain")).toBe(false);
    expect(isAllowedMimeType("application/zip")).toBe(false);
  });
});
