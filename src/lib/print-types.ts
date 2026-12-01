export type PaperSize = "short" | "a4" | "long" | "unknown";
export type PricedPaperSize = Exclude<PaperSize, "unknown">;
export type PrintType = "bw" | "color_s" | "color_l";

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

export interface OrderStatusSummary {
  queueNumber: number;
  status: string;
  copies: number;
  totalAmount: number;
  submittedAt: string;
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