import type { DocumentRecord, ExtractedInvoiceData } from "@/types/document";
import { DEFAULT_WORKSPACE_ID } from "@/lib/repository/document-repository";
import { buildInvoicePdfBytes, buildInvoicePdfDataUrl } from "@/lib/samples/pdf-generator";
import { revalidateWorkspace } from "@/lib/validation/engine";

interface SeedInvoiceSpec {
  id: string;
  fileName: string;
  createdAt: string;
  approvalStatus: "Approved" | "Pending" | "Flagged";
  data: ExtractedInvoiceData;
  overallConfidence: number;
  lowConfidenceFields?: Partial<Record<keyof DocumentRecord["confidence"], number>>;
  notes?: string;
}

const SEED_SPECS: SeedInvoiceSpec[] = [
  {
    id: "doc-seed-aws-88412",
    fileName: "aws-production-nov-2026.pdf",
    createdAt: "2026-11-29T10:15:00.000Z",
    approvalStatus: "Approved",
    overallConfidence: 0.98,
    data: {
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
        {
          id: "aws-1",
          description: "EC2 Compute Instances (us-east-1 prod cluster)",
          qty: 1,
          unitPrice: 2650.0,
          amount: 2650.0,
        },
        {
          id: "aws-2",
          description: "RDS PostgreSQL Multi-AZ Storage & IOPS",
          qty: 1,
          unitPrice: 1180.0,
          amount: 1180.0,
        },
        {
          id: "aws-3",
          description: "CloudFront CDN & S3 Object Storage (12 TB)",
          qty: 1,
          unitPrice: 620.0,
          amount: 620.0,
        },
      ],
    },
  },
  {
    id: "doc-seed-snowflake-1049",
    fileName: "snowflake-warehouse-dec-2026.pdf",
    createdAt: "2026-12-03T14:22:00.000Z",
    approvalStatus: "Flagged",
    overallConfidence: 0.94,
    notes: "Extracted subtotal does not reconcile with sum of compute credit line items.",
    data: {
      vendorName: "Snowflake Computing, Inc.",
      invoiceNumber: "SF-2026-1049",
      issueDate: "2026-12-02",
      dueDate: "2027-01-01",
      currency: "USD",
      // Intentional math mismatch: line items sum to 5850.00, printed subtotal says 5950.00 (+100 overcharge)
      subtotal: 5950.0,
      taxAmount: 500.0,
      totalAmount: 6450.0,
      category: "Cloud & Infrastructure",
      lineItems: [
        {
          id: "sf-1",
          description: "Enterprise Compute Credits (X-Large Warehouse)",
          qty: 1500,
          unitPrice: 3.0,
          amount: 4500.0,
        },
        {
          id: "sf-2",
          description: "Compressed Data Storage (45 TB Monthly)",
          qty: 45,
          unitPrice: 30.0,
          amount: 1350.0,
        },
      ],
    },
  },
  {
    id: "doc-seed-cooley-99204",
    fileName: "cooley-llp-retainer-sep-2026.pdf",
    createdAt: "2026-09-12T09:05:00.000Z",
    approvalStatus: "Pending",
    overallConfidence: 0.96,
    notes: "Awaiting General Counsel sign-off before AP release.",
    data: {
      vendorName: "Cooley LLP",
      invoiceNumber: "CLY-99204",
      issueDate: "2026-09-10",
      // Intentional overdue due date relative to 2026-12-11
      dueDate: "2026-10-10",
      currency: "USD",
      subtotal: 3750.0,
      taxAmount: 0.0,
      totalAmount: 3750.0,
      category: "Legal & Compliance",
      lineItems: [
        {
          id: "cly-1",
          description: "SOC 2 Type II Privacy & DPA Contract Review",
          qty: 5,
          unitPrice: 550.0,
          amount: 2750.0,
        },
        {
          id: "cly-2",
          description: "Delaware Corporate Filing & Counsel Advisory",
          qty: 2,
          unitPrice: 500.0,
          amount: 1000.0,
        },
      ],
    },
  },
  {
    id: "doc-seed-datadog-774102",
    fileName: "datadog-observability-oct-2026.pdf",
    createdAt: "2026-10-19T16:40:00.000Z",
    approvalStatus: "Approved",
    overallConfidence: 0.97,
    data: {
      vendorName: "Datadog, Inc.",
      invoiceNumber: "DD-774102",
      issueDate: "2026-10-18",
      dueDate: "2026-11-17",
      currency: "USD",
      subtotal: 2000.0,
      taxAmount: 180.0,
      totalAmount: 2180.0,
      category: "SaaS & Software",
      lineItems: [
        {
          id: "dd-1",
          description: "APM Pro Host Monitoring (40 Hosts)",
          qty: 40,
          unitPrice: 35.0,
          amount: 1400.0,
        },
        {
          id: "dd-2",
          description: "Log Management Ingestion & 30-Day Retention",
          qty: 1,
          unitPrice: 600.0,
          amount: 600.0,
        },
      ],
    },
  },
  {
    id: "doc-seed-figma-44189",
    fileName: "figma-organization-aug-2026.pdf",
    createdAt: "2026-08-23T11:30:00.000Z",
    approvalStatus: "Approved",
    overallConfidence: 0.99,
    data: {
      vendorName: "Figma, Inc.",
      invoiceNumber: "FIG-44189",
      issueDate: "2026-08-22",
      dueDate: "2026-09-21",
      currency: "USD",
      subtotal: 1500.0,
      taxAmount: 120.0,
      totalAmount: 1620.0,
      category: "SaaS & Software",
      lineItems: [
        {
          id: "fig-1",
          description: "Figma Organization Design Seats",
          qty: 20,
          unitPrice: 45.0,
          amount: 900.0,
        },
        {
          id: "fig-2",
          description: "Dev Mode Enterprise Seats",
          qty: 24,
          unitPrice: 25.0,
          amount: 600.0,
        },
      ],
    },
  },
  {
    id: "doc-seed-vanguard-318",
    fileName: "vanguard-advisory-dec-2026.pdf",
    createdAt: "2026-12-06T08:50:00.000Z",
    approvalStatus: "Pending",
    overallConfidence: 0.95,
    data: {
      vendorName: "Vanguard Advisory Partners",
      invoiceNumber: "VAP-2026-318",
      issueDate: "2026-12-05",
      dueDate: "2027-01-04",
      currency: "USD",
      subtotal: 4800.0,
      taxAmount: 400.0,
      totalAmount: 5200.0,
      category: "Professional Services",
      lineItems: [
        {
          id: "vap-1",
          description: "Q4 Financial Systems Architecture Audit",
          qty: 16,
          unitPrice: 225.0,
          amount: 3600.0,
        },
        {
          id: "vap-2",
          description: "ERP Reconciliation Playbook & Training",
          qty: 1,
          unitPrice: 1200.0,
          amount: 1200.0,
        },
      ],
    },
  },
];

export function createSeedWorkspaceDocuments(): DocumentRecord[] {
  const rawDocs: DocumentRecord[] = SEED_SPECS.map((spec) => {
    const pdf = buildInvoicePdfDataUrl(spec.data, {
      subtitle: "VERIFIED VENDOR INVOICE",
    });

    const baseScore = spec.overallConfidence;
    const confidence = {
      vendorName: baseScore,
      invoiceNumber: baseScore,
      issueDate: baseScore,
      dueDate: baseScore,
      currency: 0.99,
      subtotal: baseScore,
      taxAmount: baseScore,
      totalAmount: baseScore,
      lineItems: baseScore,
      category: 0.95,
      overall: baseScore,
      ...spec.lowConfidenceFields,
    };

    return {
      id: spec.id,
      workspaceId: DEFAULT_WORKSPACE_ID,
      createdAt: spec.createdAt,
      updatedAt: spec.createdAt,
      source: "sample_workspace",
      approvalStatus: spec.approvalStatus,
      data: spec.data,
      confidence,
      validation: {
        status: "Verified",
        errorCount: 0,
        warningCount: 0,
        issues: [],
        checkedAt: spec.createdAt,
      },
      preview: {
        fileName: spec.fileName,
        mimeType: "application/pdf",
        fileSizeBytes: pdf.byteLength,
        dataUrl: pdf.dataUrl,
      },
      notes: spec.notes,
      auditTrail: [
        {
          id: `audit-${spec.id}-1`,
          timestamp: spec.createdAt,
          action: "DOCUMENT_IMPORTED",
          actor: "LedgerLens Ingestion",
          summary: `Ingested ${spec.fileName} and ran automated compliance rules.`,
        },
      ],
    };
  });

  return revalidateWorkspace(rawDocs);
}

export interface ClickableSampleDocument {
  id: string;
  label: string;
  badge: string;
  description: string;
  fileName: string;
  buildFile: () => File;
}

const SAMPLE_UPLOAD_SPECS: Array<{
  id: string;
  label: string;
  badge: string;
  description: string;
  fileName: string;
  invoice: ExtractedInvoiceData;
}> = [
  {
    id: "sample-stripe-clean",
    label: "Stripe Billing Invoice",
    badge: "Clean PDF",
    description: "$1,290.00 · SaaS billing with 3 line items",
    fileName: "stripe-billing-dec-2026.pdf",
    invoice: {
      vendorName: "Stripe, Inc.",
      invoiceNumber: "STRP-2026-9041",
      issueDate: "2026-12-01",
      dueDate: "2026-12-31",
      currency: "USD",
      subtotal: 1200.0,
      taxAmount: 90.0,
      totalAmount: 1290.0,
      category: "SaaS & Software",
      lineItems: [
        {
          id: "s-1",
          description: "Stripe Billing Scale Volume Fee",
          qty: 1,
          unitPrice: 750.0,
          amount: 750.0,
        },
        {
          id: "s-2",
          description: "Stripe Radar Fraud Protection (15k txns)",
          qty: 15,
          unitPrice: 20.0,
          amount: 300.0,
        },
        {
          id: "s-3",
          description: "Automated Tax Calculation Engine",
          qty: 1,
          unitPrice: 150.0,
          amount: 150.0,
        },
      ],
    },
  },
  {
    id: "sample-cloudflare-mismatch",
    label: "Cloudflare Enterprise",
    badge: "Math Anomaly",
    description: "$2,950.00 · Contains intentional $200 billing error",
    fileName: "cloudflare-q4-discrepancy.pdf",
    invoice: {
      vendorName: "Cloudflare, Inc.",
      invoiceNumber: "CF-ENT-55108",
      issueDate: "2026-12-04",
      dueDate: "2027-01-03",
      currency: "USD",
      subtotal: 2400.0,
      taxAmount: 350.0,
      // Intentional discrepancy: 2400 + 350 = 2750, printed total = 2950
      totalAmount: 2950.0,
      category: "Cloud & Infrastructure",
      lineItems: [
        {
          id: "cf-1",
          description: "Enterprise Zero Trust Gateway (100 Seats)",
          qty: 100,
          unitPrice: 14.0,
          amount: 1400.0,
        },
        {
          id: "cf-2",
          description: "WAF & DDoS Mitigation Global Plan",
          qty: 1,
          unitPrice: 1000.0,
          amount: 1000.0,
        },
      ],
    },
  },
  {
    id: "sample-hubspot-overdue",
    label: "HubSpot Marketing Hub",
    badge: "Overdue Terms",
    description: "$3,440.00 · Past-due invoice for settlement review",
    fileName: "hubspot-marketing-oct-2026.pdf",
    invoice: {
      vendorName: "HubSpot, Inc.",
      invoiceNumber: "HUB-883012",
      issueDate: "2026-09-25",
      dueDate: "2026-10-25",
      currency: "USD",
      subtotal: 3200.0,
      taxAmount: 240.0,
      totalAmount: 3440.0,
      category: "Marketing & Growth",
      lineItems: [
        {
          id: "hub-1",
          description: "Marketing Hub Enterprise (Annual Proration)",
          qty: 1,
          unitPrice: 2700.0,
          amount: 2700.0,
        },
        {
          id: "hub-2",
          description: "Additional 25,000 Marketing Contacts Tier",
          qty: 2,
          unitPrice: 250.0,
          amount: 500.0,
        },
      ],
    },
  },
];

export const CLICKABLE_SAMPLE_DOCUMENTS: ClickableSampleDocument[] = SAMPLE_UPLOAD_SPECS.map(
  (item) => ({
    id: item.id,
    label: item.label,
    badge: item.badge,
    description: item.description,
    fileName: item.fileName,
    buildFile: () => {
      const pdfBytes = buildInvoicePdfBytes(item.invoice);
      const copy = new Uint8Array(pdfBytes.byteLength);
      copy.set(pdfBytes);
      return new File([copy.buffer], item.fileName, { type: "application/pdf" });
    },
  })
);
