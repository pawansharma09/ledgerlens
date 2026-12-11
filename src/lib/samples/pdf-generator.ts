import type { ExtractedInvoiceData } from "@/types/document";
import { formatMoney } from "@/lib/validation/engine";

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 3)}...`;
}

/**
 * Generates a spec-compliant single-page PDF 1.4 invoice document in pure TypeScript.
 * Used both for crisp document previews on pre-seeded workspace records and for
 * generating real PDF payloads for one-click live Gemini AI extraction samples.
 */
export function buildInvoicePdfBytes(
  invoice: ExtractedInvoiceData,
  options?: { subtitle?: string; paymentTerms?: string }
): Uint8Array {
  const ops: string[] = [];

  const drawText = (
    text: string,
    x: number,
    y: number,
    size = 10,
    font: "F1" | "F2" = "F1",
    gray = 0.12
  ) => {
    ops.push(
      `BT /${font} ${size} Tf ${gray.toFixed(2)} g 1 0 0 1 ${x} ${y} Tm (${escapePdfText(text)}) Tj ET`
    );
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, gray = 0.85, width = 0.75) => {
    ops.push(`${width} w ${gray.toFixed(2)} G ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const drawRectFill = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg ${x} ${y} ${w} ${h} re f`);
  };

  // Top accent bar
  drawRectFill(0, 772, 612, 20, 0.06, 0.1, 0.18);

  // Header
  drawText(invoice.vendorName || "Vendor Invoice", 48, 730, 18, "F2", 0.08);
  drawText(
    options?.subtitle || "COMMERCIAL TAX INVOICE",
    48,
    712,
    9,
    "F1",
    0.42
  );

  drawText("INVOICE", 455, 730, 16, "F2", 0.08);
  drawText(`#${invoice.invoiceNumber || "PENDING"}`, 455, 712, 10, "F2", 0.25);

  drawLine(48, 695, 564, 695, 0.85, 1);

  // Metadata block
  drawText("BILL TO", 48, 672, 8, "F2", 0.45);
  drawText("Acme Enterprise Operations Inc.", 48, 657, 10, "F2", 0.12);
  drawText("548 Market St, Suite 41200", 48, 643, 9, "F1", 0.35);
  drawText("San Francisco, CA 94104", 48, 630, 9, "F1", 0.35);

  drawText("ISSUE DATE", 320, 672, 8, "F2", 0.45);
  drawText(invoice.issueDate || "Not specified", 320, 657, 10, "F1", 0.12);

  drawText("DUE DATE", 455, 672, 8, "F2", 0.45);
  drawText(invoice.dueDate || "Not specified", 455, 657, 10, "F1", 0.12);

  drawText("CATEGORY", 320, 634, 8, "F2", 0.45);
  drawText(invoice.category, 320, 620, 9, "F1", 0.2);

  drawText("CURRENCY", 455, 634, 8, "F2", 0.45);
  drawText(invoice.currency || "USD", 455, 620, 9, "F1", 0.2);

  // Table header
  drawRectFill(48, 578, 516, 22, 0.945, 0.96, 0.976);
  drawText("DESCRIPTION", 56, 585, 8.5, "F2", 0.3);
  drawText("QTY", 335, 585, 8.5, "F2", 0.3);
  drawText("UNIT PRICE", 395, 585, 8.5, "F2", 0.3);
  drawText("AMOUNT", 495, 585, 8.5, "F2", 0.3);

  // Line items
  let cursorY = 556;
  const maxItems = Math.min(invoice.lineItems.length, 10);
  for (let i = 0; i < maxItems; i++) {
    const item = invoice.lineItems[i]!;
    drawText(truncateText(item.description, 46), 56, cursorY, 9.5, "F1", 0.12);
    drawText(String(item.qty), 338, cursorY, 9.5, "F1", 0.2);
    drawText(formatMoney(item.unitPrice, invoice.currency), 395, cursorY, 9.5, "F1", 0.2);
    drawText(formatMoney(item.amount, invoice.currency), 495, cursorY, 9.5, "F2", 0.12);
    drawLine(48, cursorY - 9, 564, cursorY - 9, 0.92, 0.5);
    cursorY -= 24;
  }

  // Totals block
  const totalsY = Math.min(cursorY - 18, 360);
  drawLine(340, totalsY + 22, 564, totalsY + 22, 0.8, 0.8);

  drawText("Subtotal", 355, totalsY + 4, 10, "F1", 0.35);
  drawText(formatMoney(invoice.subtotal, invoice.currency), 485, totalsY + 4, 10, "F1", 0.12);

  drawText("Tax / VAT", 355, totalsY - 16, 10, "F1", 0.35);
  drawText(formatMoney(invoice.taxAmount, invoice.currency), 485, totalsY - 16, 10, "F1", 0.12);

  drawRectFill(340, totalsY - 48, 224, 24, 0.06, 0.1, 0.18);
  // White text on dark summary bar
  ops.push(
    `BT /F2 10.5 Tf 1 1 1 rg 1 0 0 1 355 ${totalsY - 40} Tm (TOTAL DUE) Tj ET`
  );
  ops.push(
    `BT /F2 10.5 Tf 1 1 1 rg 1 0 0 1 485 ${totalsY - 40} Tm (${escapePdfText(formatMoney(invoice.totalAmount, invoice.currency))}) Tj ET`
  );

  // Footer terms
  drawLine(48, 105, 564, 105, 0.88, 0.6);
  drawText(
    options?.paymentTerms || "Payment Terms: Net 30. Remit via ACH or Wire referencing invoice number.",
    48,
    88,
    8.5,
    "F1",
    0.45
  );
  drawText(
    "Generated for Accounts Payable verification and audit archival.",
    48,
    74,
    8,
    "F1",
    0.55
  );

  const streamContent = ops.join("\n");
  const encoder = new TextEncoder();
  const streamByteLength = encoder.encode(streamContent).length;

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamByteLength} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = "%PDF-1.4\n";
  let body = "";
  const offsets: number[] = [0];

  let currentOffset = encoder.encode(header).length;
  for (const obj of objects) {
    offsets.push(currentOffset);
    body += obj;
    currentOffset += encoder.encode(obj).length;
  }

  const xrefOffset = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return encoder.encode(header + body + xref + trailer);
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function buildInvoicePdfDataUrl(
  invoice: ExtractedInvoiceData,
  options?: { subtitle?: string; paymentTerms?: string }
): { dataUrl: string; byteLength: number } {
  const bytes = buildInvoicePdfBytes(invoice, options);
  const base64 = uint8ArrayToBase64(bytes);
  return {
    dataUrl: `data:application/pdf;base64,${base64}`,
    byteLength: bytes.byteLength,
  };
}
