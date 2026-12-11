import type { DocumentRecord } from "@/types/document";

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function documentsToCsv(documents: DocumentRecord[]): string {
  const headers = [
    "ID",
    "Vendor Name",
    "Invoice Number",
    "Issue Date",
    "Due Date",
    "Category",
    "Currency",
    "Subtotal",
    "Tax Amount",
    "Total Amount",
    "Line Items Count",
    "Validation Status",
    "Approval Status",
    "Confidence Score",
    "Anomaly Summary",
    "Updated At",
  ];

  const rows = documents.map((doc) => [
    doc.id,
    doc.data.vendorName,
    doc.data.invoiceNumber,
    doc.data.issueDate,
    doc.data.dueDate,
    doc.data.category,
    doc.data.currency,
    doc.data.subtotal.toFixed(2),
    doc.data.taxAmount.toFixed(2),
    doc.data.totalAmount.toFixed(2),
    doc.data.lineItems.length,
    doc.validation.status,
    doc.approvalStatus,
    `${Math.round((doc.confidence.overall ?? 0) * 100)}%`,
    doc.validation.issues.map((i) => i.title).join(" | "),
    doc.updatedAt,
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");
}

export function documentsToJson(documents: DocumentRecord[]): string {
  const cleanPayload = documents.map((doc) => ({
    id: doc.id,
    approvalStatus: doc.approvalStatus,
    validationStatus: doc.validation.status,
    validationIssues: doc.validation.issues,
    confidence: doc.confidence,
    invoice: doc.data,
    fileName: doc.preview.fileName,
    updatedAt: doc.updatedAt,
  }));

  return JSON.stringify(cleanPayload, null, 2);
}

export function triggerBrowserDownload(
  content: string,
  fileName: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
