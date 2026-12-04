import { z } from "zod";

export type PaperSize = "short" | "a4" | "long" | "unknown";
export type PricedPaperSize = Exclude<PaperSize, "unknown">;
export type PrintType = "bw" | "color_s" | "color_l";
export type OrderStatus = "waiting" | "printing" | "ready" | "done" | "cancelled";
export type StoredMimeType = "application/pdf" | "image/jpeg" | "image/png";
export type UploadMimeType = "application/pdf";
export type WordDocumentMimeType =
  "application/msword" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export type IntakeFileMimeType = UploadMimeType | WordDocumentMimeType;

export const STORAGE_BUCKET = "printqueue-files";
export const BW_NOISE_THRESHOLD_PERCENT = 0.2;
export const INCOMING_STORAGE_PATH_REGEX =
  /^incoming\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/;

export const PAPER_SIZES: readonly PricedPaperSize[] = ["short", "a4", "long"];
export const PRINT_TYPES: readonly PrintType[] = ["bw", "color_s", "color_l"];
export const ORDER_STATUSES: readonly OrderStatus[] = [
  "waiting",
  "printing",
  "ready",
  "done",
  "cancelled",
];

export interface PrintRate {
  print_type: PrintType;
  paper_size: PricedPaperSize;
  price_per_page: number;
}

export interface AnalyzedPage {
  pageNumber: number;
  paperSize: PaperSize;
  printType: PrintType;
  colorPercent: number;
  confidence: number;
}

export interface AnalyzedFile {
  file: File;
  pages: AnalyzedPage[];
  needsReview: boolean;
}

export interface PublicPrintSettings {
  shopName: string;
  queueOpen: boolean;
  maxFileSizeBytes: number;
  colorThresholdPercent: number;
}

export interface AdminPrintSettings extends PublicPrintSettings {
  fileRetentionDays: number;
}

export interface OrderStatusSummary {
  queueNumber: number;
  status: string;
  copies: number;
  totalAmount: number;
  submittedAt: string;
}

export interface PublicIntakeConfig {
  backendConfigured: boolean;
  settings: PublicPrintSettings;
  rates: PrintRate[];
  activeQueueCount: number;
}

export interface UploadTicketRequestFile {
  name: string;
  mimeType: UploadMimeType;
  sizeBytes: number;
}

export interface UploadTicket {
  path: string;
  token: string;
  signedUrl: string;
}

export interface SubmitOrderFilePayload {
  storagePath: string;
  originalName: string;
  mimeType: UploadMimeType;
  fileSizeBytes: number;
  copies?: number | undefined;
  pages: AnalyzedPage[];
}

export interface SubmitOrderPayload {
  studentName?: string | undefined;
  studentId?: string | undefined;
  section?: string | undefined;
  contact?: string | undefined;
  copies?: number | undefined;
  notes?: string | undefined;
  files: SubmitOrderFilePayload[];
}

export interface SubmitOrderResult {
  statusToken: string;
  queueNumber: number;
  totalAmount: number;
}

export interface PublicOrderBreakdownItem {
  printType: PrintType;
  paperSize: PaperSize;
  pageCount: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PublicOrderFileSummary {
  originalName: string;
  pageCount: number;
  copies: number;
  needsReview: boolean;
}

export interface PublicOrderStatus {
  shopName: string;
  queueNumber: number;
  aheadCount: number;
  status: OrderStatus;
  isPaid: boolean;
  totalAmount: number;
  submittedAt: string;
  updatedAt: string;
  files: PublicOrderFileSummary[];
  breakdown: PublicOrderBreakdownItem[];
}

export interface AdminOrderPage {
  id: string;
  fileId: string;
  pageNumber: number;
  paperSize: PaperSize;
  printType: PrintType;
  colorPercent: number;
  confidence: number;
  unitPriceSnapshot: number;
}

export interface AdminOrderFile {
  id: string;
  orderId: string;
  originalName: string;
  copies: number;
  storagePath: string;
  mimeType: StoredMimeType;
  fileSizeBytes: number;
  pageCount: number;
  needsReview: boolean;
  deletedAt: string | null;
  createdAt: string;
  pages: AdminOrderPage[];
}

export interface AdminOrder {
  id: string;
  statusToken: string;
  queueNumber: number;
  queuePosition: number;
  studentName: string | null;
  studentId: string | null;
  section: string | null;
  contact: string | null;
  copies: number;
  notes: string;
  status: OrderStatus;
  isPaid: boolean;
  paidAt: string | null;
  totalAmount: number;
  submittedAt: string;
  updatedAt: string;
  files: AdminOrderFile[];
}

export interface AdminSessionStatus {
  authenticated: boolean;
  configured: boolean;
  missing: string[];
}

export interface RetentionCleanupResult {
  deletedFiles: number;
  deletedRateLimits: number;
  retentionDays: number;
}

export const PAPER_SIZE_LABELS: Record<PaperSize, string> = {
  short: "Short / Letter",
  a4: "A4",
  long: "Long / Folio",
  unknown: "Unknown size",
};

export const PRINT_TYPE_LABELS: Record<PrintType, string> = {
  bw: "B&W",
  color_s: "Colored (S)",
  color_l: "Colored (L)",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  waiting: "Waiting",
  printing: "Printing",
  ready: "Ready for Pickup",
  done: "Completed",
  cancelled: "Cancelled",
};

export const supportedMimeSchema = z.literal("application/pdf");
export const wordDocumentMimeSchema = z.enum([
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
export const documentConversionTicketSchema = z.object({
  mimeType: wordDocumentMimeSchema,
  sizeBytes: z.number().int().positive(),
});
export const paperSizeSchema = z.enum(["short", "a4", "long", "unknown"]);
export const pricedPaperSizeSchema = z.enum(["short", "a4", "long"]);
export const printTypeSchema = z.enum(["bw", "color_s", "color_l"]);
export const orderStatusSchema = z.enum(["waiting", "printing", "ready", "done", "cancelled"]);

export const analyzedPageSchema = z.object({
  pageNumber: z.number().int().positive().max(1000),
  paperSize: paperSizeSchema,
  printType: printTypeSchema,
  colorPercent: z.number().min(0).max(100),
  confidence: z.number().min(0).max(1),
});

export const uploadTicketRequestSchema = z.object({
  files: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(255),
        mimeType: supportedMimeSchema,
        sizeBytes: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(20),
});

export const submitOrderSchema = z
  .object({
    studentName: z.string().trim().max(120).optional(),
    studentId: z.string().trim().max(60).optional(),
    section: z.string().trim().max(80).optional(),
    contact: z.string().trim().max(120).optional(),
    copies: z.number().int().min(1).max(999).optional(),
    notes: z.string().trim().max(500).optional(),
    files: z
      .array(
        z.object({
          storagePath: z
            .string()
            .regex(INCOMING_STORAGE_PATH_REGEX, "Invalid uploaded file reference."),
          originalName: z.string().trim().min(1).max(255),
          mimeType: supportedMimeSchema,
          fileSizeBytes: z.number().int().positive(),
          copies: z.number().int().min(1).max(999).optional(),
          pages: z.array(analyzedPageSchema).min(1).max(500),
        }),
      )
      .min(1)
      .max(20),
  })
  .refine(
    (data) =>
      Boolean(
        (data.studentName && data.studentName.trim().length > 0) ||
        (data.studentId && data.studentId.trim().length > 0),
      ),
    { message: "Enter at least a student name or a student ID." },
  );

export function classifyPrintType(
  colorPercent: number,
  thresholdPercent: number,
  noiseThresholdPercent = BW_NOISE_THRESHOLD_PERCENT,
): PrintType {
  if (colorPercent <= noiseThresholdPercent) return "bw";
  return colorPercent < thresholdPercent ? "color_s" : "color_l";
}

export function normalizeIntakeFileMimeType(file: {
  name: string;
  type: string;
}): IntakeFileMimeType | null {
  const mime = file.type.toLowerCase().trim();
  if (mime === "application/pdf") return "application/pdf";
  if (mime === "application/msword") return "application/msword";
  if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "doc") return "application/msword";
  if (ext === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return null;
}

export function formatCurrency(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatStudentIdentity(order: {
  studentName?: string | null;
  studentId?: string | null;
  section?: string | null;
}): string {
  const parts: string[] = [];
  if (order.studentName?.trim()) parts.push(order.studentName.trim());
  if (order.studentId?.trim()) parts.push(`ID: ${order.studentId.trim()}`);
  if (order.section?.trim()) parts.push(order.section.trim());
  return parts.join(" · ") || "Anonymous Student";
}
