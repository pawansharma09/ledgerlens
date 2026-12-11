import { describe, expect, it } from "vitest";
import type { ExtractedInvoiceData, FieldConfidence } from "@/types/document";
import { validateDocument } from "@/lib/validation/engine";

const BASE_CONFIDENCE: FieldConfidence = {
  vendorName: 0.98,
  invoiceNumber: 0.98,
  issueDate: 0.97,
  dueDate: 0.96,
  currency: 0.99,
  subtotal: 0.98,
  taxAmount: 0.97,
  totalAmount: 0.99,
  lineItems: 0.96,
  category: 0.95,
  overall: 0.97,
};

const VALID_INVOICE: ExtractedInvoiceData = {
  vendorName: "Amazon Web Services, Inc.",
  invoiceNumber: "INV-AWS-88412",
  issueDate: "2026-11-28",
  dueDate: "2026-12-28",
  currency: "USD",
  subtotal: 4450.0,
  taxAmount: 370.5,
  totalAmount: 4820.5,
  category: "Cloud & Infrastructure",
  lineItems: [
    { id: "1", description: "EC2 Compute", qty: 2, unitPrice: 1500, amount: 3000 },
    { id: "2", description: "RDS Storage", qty: 1, unitPrice: 1450, amount: 1450 },
  ],
};

describe("validateDocument", () => {
  it("returns Verified when math, dates, required fields, and uniqueness pass", () => {
    const result = validateDocument({
      id: "doc-1",
      data: VALID_INVOICE,
      confidence: BASE_CONFIDENCE,
      approvalStatus: "Pending",
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Verified");
    expect(result.errorCount).toBe(0);
    expect(result.warningCount).toBe(0);
    expect(result.issues).toHaveLength(0);
  });

  it("flags LINE_ITEM_MATH_MISMATCH when qty * unitPrice != amount", () => {
    const result = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        lineItems: [
          { id: "1", description: "Seats", qty: 10, unitPrice: 50, amount: 600 },
        ],
        subtotal: 600,
        taxAmount: 0,
        totalAmount: 600,
      },
      confidence: BASE_CONFIDENCE,
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Flagged");
    expect(result.issues.some((i) => i.code === "LINE_ITEM_MATH_MISMATCH")).toBe(true);
  });

  it("flags SUBTOTAL_MISMATCH when sum(lineItems) != subtotal", () => {
    const result = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        subtotal: 4550.0, // line items sum to 4450.0
        taxAmount: 370.5,
        totalAmount: 4920.5,
      },
      confidence: BASE_CONFIDENCE,
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Flagged");
    expect(result.issues.some((i) => i.code === "SUBTOTAL_MISMATCH")).toBe(true);
  });

  it("flags GRAND_TOTAL_MISMATCH when subtotal + taxAmount != totalAmount", () => {
    const result = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        totalAmount: 5000.0, // 4450 + 370.5 = 4820.5
      },
      confidence: BASE_CONFIDENCE,
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Flagged");
    expect(result.issues.some((i) => i.code === "GRAND_TOTAL_MISMATCH")).toBe(true);
  });

  it("respects floating-point rounding tolerance within 0.02", () => {
    const result = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        lineItems: [{ id: "1", description: "Usage", qty: 3, unitPrice: 33.33, amount: 100 }],
        subtotal: 100,
        taxAmount: 8.25,
        totalAmount: 108.25,
      },
      confidence: BASE_CONFIDENCE,
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Verified");
  });

  it("flags DUPLICATE_INVOICE_NUMBER across workspace peers while ignoring self", () => {
    const result = validateDocument({
      id: "doc-2",
      data: {
        ...VALID_INVOICE,
        invoiceNumber: "  inv-aws-88412 ",
      },
      confidence: BASE_CONFIDENCE,
      peerDocuments: [
        { id: "doc-1", data: VALID_INVOICE },
        { id: "doc-2", data: VALID_INVOICE },
      ],
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Flagged");
    expect(result.issues.some((i) => i.code === "DUPLICATE_INVOICE_NUMBER")).toBe(true);
  });

  it("marks unapproved past-due invoices as Needs Review with OVERDUE_INVOICE", () => {
    const pendingResult = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        issueDate: "2026-09-10",
        dueDate: "2026-10-10",
      },
      confidence: BASE_CONFIDENCE,
      approvalStatus: "Pending",
      referenceDate: "2026-12-11",
    });

    expect(pendingResult.status).toBe("Needs Review");
    expect(pendingResult.issues.some((i) => i.code === "OVERDUE_INVOICE")).toBe(true);

    const approvedResult = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        issueDate: "2026-09-10",
        dueDate: "2026-10-10",
      },
      confidence: BASE_CONFIDENCE,
      approvalStatus: "Approved",
      referenceDate: "2026-12-11",
    });

    expect(approvedResult.status).toBe("Verified");
  });

  it("flags missing required fields and warns on low extraction confidence", () => {
    const result = validateDocument({
      id: "doc-1",
      data: {
        ...VALID_INVOICE,
        vendorName: "",
        invoiceNumber: "",
      },
      confidence: {
        ...BASE_CONFIDENCE,
        totalAmount: 0.62,
      },
      referenceDate: "2026-12-11",
    });

    expect(result.status).toBe("Flagged");
    expect(result.issues.some((i) => i.code === "MISSING_REQUIRED_FIELD")).toBe(true);
    expect(result.issues.some((i) => i.code === "LOW_CONFIDENCE_FIELD")).toBe(true);
  });
});
