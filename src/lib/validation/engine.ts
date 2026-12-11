import type {
  ApprovalStatus,
  DocumentRecord,
  ExtractedInvoiceData,
  FieldConfidence,
  ValidationIssue,
  ValidationResult,
  ValidationStatus,
} from "@/types/document";

const MATH_TOLERANCE = 0.02;
const LOW_CONFIDENCE_THRESHOLD = 0.75;

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || "USD"} ${amount.toFixed(2)}`;
  }
}

export interface ValidateDocumentInput {
  id: string;
  data: ExtractedInvoiceData;
  confidence?: FieldConfidence;
  approvalStatus?: ApprovalStatus;
  peerDocuments?: Array<Pick<DocumentRecord, "id" | "data">>;
  /** ISO YYYY-MM-DD date used as "today" for deterministic overdue checks */
  referenceDate?: string;
}

export function validateDocument(input: ValidateDocumentInput): ValidationResult {
  const {
    id,
    data,
    confidence,
    approvalStatus = "Pending",
    peerDocuments = [],
    referenceDate = new Date().toISOString().slice(0, 10),
  } = input;

  const issues: ValidationIssue[] = [];
  const currency = data.currency || "USD";

  // 1. Missing required fields
  if (!data.vendorName.trim()) {
    issues.push({
      id: "missing-vendor",
      code: "MISSING_REQUIRED_FIELD",
      severity: "error",
      field: "vendorName",
      title: "Missing vendor name",
      message: "Vendor / supplier name could not be identified and is required for AP posting.",
    });
  }

  if (!data.invoiceNumber.trim()) {
    issues.push({
      id: "missing-invoice-number",
      code: "MISSING_REQUIRED_FIELD",
      severity: "error",
      field: "invoiceNumber",
      title: "Missing invoice number",
      message: "Invoice number is required to prevent duplicate disbursements.",
    });
  }

  if (!data.issueDate.trim()) {
    issues.push({
      id: "missing-issue-date",
      code: "MISSING_REQUIRED_FIELD",
      severity: "error",
      field: "issueDate",
      title: "Missing issue date",
      message: "Document issue date is required for accounting period attribution.",
    });
  }

  if (!data.dueDate.trim()) {
    issues.push({
      id: "missing-due-date",
      code: "MISSING_REQUIRED_FIELD",
      severity: "warning",
      field: "dueDate",
      title: "Missing payment due date",
      message: "No payment due date was detected; verify net terms manually.",
    });
  }

  if (data.totalAmount <= 0) {
    issues.push({
      id: "invalid-total",
      code: "MISSING_REQUIRED_FIELD",
      severity: "error",
      field: "totalAmount",
      title: "Zero or missing total amount",
      message: "Invoice total must be greater than zero.",
      actual: formatMoney(data.totalAmount, currency),
    });
  }

  // 2. Negative values check
  if (data.subtotal < 0 || data.taxAmount < 0 || data.totalAmount < 0) {
    issues.push({
      id: "negative-totals",
      code: "NEGATIVE_AMOUNT",
      severity: "error",
      field: "totalAmount",
      title: "Negative monetary amount",
      message: "Subtotal, tax, or total contains a negative value. Verify if this is a credit memo.",
    });
  }

  // 3. Line-item math verification: qty * unitPrice === amount
  data.lineItems.forEach((item, index) => {
    const expectedAmount = roundCurrency(item.qty * item.unitPrice);
    const actualAmount = roundCurrency(item.amount);
    if (item.qty < 0 || item.unitPrice < 0 || item.amount < 0) {
      issues.push({
        id: `negative-line-${index}`,
        code: "NEGATIVE_AMOUNT",
        severity: "error",
        field: `lineItems.${index}`,
        title: `Negative amount on line #${index + 1}`,
        message: `Line item "${item.description}" contains negative quantity or amount.`,
      });
    }
    if (Math.abs(expectedAmount - actualAmount) > MATH_TOLERANCE) {
      issues.push({
        id: `line-math-${index}`,
        code: "LINE_ITEM_MATH_MISMATCH",
        severity: "error",
        field: `lineItems.${index}.amount`,
        title: `Line item #${index + 1} math mismatch`,
        message: `"${item.description}": ${item.qty} × ${formatMoney(item.unitPrice, currency)} equals ${formatMoney(expectedAmount, currency)}, but line amount is ${formatMoney(actualAmount, currency)}.`,
        expected: formatMoney(expectedAmount, currency),
        actual: formatMoney(actualAmount, currency),
      });
    }
  });

  // 4. Subtotal vs sum(lineItems)
  if (data.lineItems.length > 0) {
    const lineItemsSum = roundCurrency(
      data.lineItems.reduce((sum, item) => sum + item.amount, 0)
    );
    const declaredSubtotal = roundCurrency(data.subtotal);
    if (Math.abs(lineItemsSum - declaredSubtotal) > MATH_TOLERANCE) {
      const delta = roundCurrency(declaredSubtotal - lineItemsSum);
      issues.push({
        id: "subtotal-mismatch",
        code: "SUBTOTAL_MISMATCH",
        severity: "error",
        field: "subtotal",
        title: "Line items do not match subtotal",
        message: `Sum of ${data.lineItems.length} line item(s) is ${formatMoney(lineItemsSum, currency)}, which differs from extracted subtotal ${formatMoney(declaredSubtotal, currency)} by ${formatMoney(Math.abs(delta), currency)}.`,
        expected: formatMoney(lineItemsSum, currency),
        actual: formatMoney(declaredSubtotal, currency),
      });
    }
  }

  // 5. Grand total verification: subtotal + taxAmount === totalAmount
  const expectedTotal = roundCurrency(data.subtotal + data.taxAmount);
  const declaredTotal = roundCurrency(data.totalAmount);
  if (Math.abs(expectedTotal - declaredTotal) > MATH_TOLERANCE) {
    const delta = roundCurrency(declaredTotal - expectedTotal);
    issues.push({
      id: "grand-total-mismatch",
      code: "GRAND_TOTAL_MISMATCH",
      severity: "error",
      field: "totalAmount",
      title: "Subtotal + Tax does not equal Total",
      message: `Subtotal (${formatMoney(data.subtotal, currency)}) + Tax (${formatMoney(data.taxAmount, currency)}) equals ${formatMoney(expectedTotal, currency)}, but invoice total is ${formatMoney(declaredTotal, currency)} (delta ${formatMoney(Math.abs(delta), currency)}).`,
      expected: formatMoney(expectedTotal, currency),
      actual: formatMoney(declaredTotal, currency),
    });
  }

  // 6. Duplicate invoice number detection across workspace
  const normalizedInv = data.invoiceNumber.trim().toLowerCase();
  if (normalizedInv) {
    const duplicate = peerDocuments.find(
      (peer) =>
        peer.id !== id &&
        peer.data.invoiceNumber.trim().toLowerCase() === normalizedInv
    );
    if (duplicate) {
      issues.push({
        id: "duplicate-invoice",
        code: "DUPLICATE_INVOICE_NUMBER",
        severity: "error",
        field: "invoiceNumber",
        title: "Duplicate invoice number detected",
        message: `Invoice #${data.invoiceNumber} already exists in this workspace (Vendor: ${duplicate.data.vendorName || "Unknown"}).`,
        expected: "Unique invoice number",
        actual: data.invoiceNumber,
      });
    }
  }

  // 7. Overdue detection (unapproved documents past due date)
  if (/^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)) {
    if (data.dueDate < referenceDate && approvalStatus !== "Approved") {
      const daysOverdue = diffDays(data.dueDate, referenceDate);
      issues.push({
        id: "overdue-invoice",
        code: "OVERDUE_INVOICE",
        severity: "warning",
        field: "dueDate",
        title: `Invoice overdue by ${daysOverdue} day${daysOverdue === 1 ? "" : "s"}`,
        message: `Payment due date (${data.dueDate}) is in the past and the invoice has not been approved for settlement.`,
        expected: `>= ${referenceDate}`,
        actual: data.dueDate,
      });
    }
  }

  // 8. Low AI confidence detection
  if (confidence) {
    const coreEntries: Array<[string, number]> = [
      ["vendorName", confidence.vendorName],
      ["invoiceNumber", confidence.invoiceNumber],
      ["issueDate", confidence.issueDate],
      ["subtotal", confidence.subtotal],
      ["taxAmount", confidence.taxAmount],
      ["totalAmount", confidence.totalAmount],
    ];
    const lowFields = coreEntries
      .filter(([, score]) => score < LOW_CONFIDENCE_THRESHOLD)
      .map(([name, score]) => `${name} (${Math.round(score * 100)}%)`);

    if (lowFields.length > 0) {
      issues.push({
        id: "low-confidence",
        code: "LOW_CONFIDENCE_FIELD",
        severity: "warning",
        field: "confidence",
        title: "Low extraction confidence on key fields",
        message: `Review recommended for: ${lowFields.join(", ")}.`,
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;

  let status: ValidationStatus = "Verified";
  if (errorCount > 0) {
    status = "Flagged";
  } else if (warningCount > 0) {
    status = "Needs Review";
  }

  return {
    status,
    errorCount,
    warningCount,
    issues,
    checkedAt: new Date().toISOString(),
  };
}

export function computeDefaultApprovalStatus(validation: ValidationResult): ApprovalStatus {
  if (validation.status === "Flagged") return "Flagged";
  if (validation.status === "Needs Review") return "Pending";
  return "Approved";
}

/**
 * Re-validates every document in a workspace so cross-document checks
 * (such as duplicate invoice numbers) stay accurate after edits or deletions.
 */
export function revalidateWorkspace(
  documents: DocumentRecord[],
  referenceDate?: string
): DocumentRecord[] {
  return documents.map((doc) => ({
    ...doc,
    validation: validateDocument({
      id: doc.id,
      data: doc.data,
      confidence: doc.confidence,
      approvalStatus: doc.approvalStatus,
      peerDocuments: documents,
      referenceDate,
    }),
  }));
}

function diffDays(earlierIso: string, laterIso: string): number {
  const start = Date.parse(`${earlierIso}T00:00:00Z`);
  const end = Date.parse(`${laterIso}T00:00:00Z`);
  return Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));
}
