export const EXPENSE_CATEGORIES = [
  "Cloud & Infrastructure",
  "SaaS & Software",
  "Professional Services",
  "Legal & Compliance",
  "Marketing & Growth",
  "Office & Operations",
  "Travel & Events",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type ApprovalStatus = "Approved" | "Pending" | "Flagged";

export type ValidationStatus = "Verified" | "Needs Review" | "Flagged";

export type ValidationSeverity = "error" | "warning";

export type ValidationIssueCode =
  | "LINE_ITEM_MATH_MISMATCH"
  | "SUBTOTAL_MISMATCH"
  | "GRAND_TOTAL_MISMATCH"
  | "DUPLICATE_INVOICE_NUMBER"
  | "OVERDUE_INVOICE"
  | "MISSING_REQUIRED_FIELD"
  | "LOW_CONFIDENCE_FIELD"
  | "NEGATIVE_AMOUNT";

export interface ValidationIssue {
  id: string;
  code: ValidationIssueCode;
  severity: ValidationSeverity;
  field: string;
  title: string;
  message: string;
  expected?: string;
  actual?: string;
}

export interface ValidationResult {
  status: ValidationStatus;
  errorCount: number;
  warningCount: number;
  issues: ValidationIssue[];
  checkedAt: string;
}

export interface LineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface FieldConfidence {
  vendorName: number;
  invoiceNumber: number;
  issueDate: number;
  dueDate: number;
  currency: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  lineItems: number;
  category: number;
  overall: number;
}

export interface ExtractedInvoiceData {
  vendorName: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  category: ExpenseCategory;
  lineItems: LineItem[];
}

export type AuditAction =
  | "DOCUMENT_IMPORTED"
  | "AI_EXTRACTED"
  | "FIELD_UPDATED"
  | "LINE_ITEMS_UPDATED"
  | "STATUS_CHANGED"
  | "VALIDATION_RERUN";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: AuditAction;
  actor: string;
  summary: string;
  field?: string;
  previousValue?: string;
  nextValue?: string;
}

export interface DocumentPreviewAsset {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  /** Base64 data URL (e.g. data:application/pdf;base64,... or data:image/png;base64,...) */
  dataUrl: string;
}

export interface DocumentRecord {
  id: string;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  source: "sample_workspace" | "sample_upload" | "user_upload";
  approvalStatus: ApprovalStatus;
  data: ExtractedInvoiceData;
  confidence: FieldConfidence;
  validation: ValidationResult;
  preview: DocumentPreviewAsset;
  auditTrail: AuditLogEntry[];
  notes?: string;
}
