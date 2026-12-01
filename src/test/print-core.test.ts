import { describe, expect, it } from "vitest";
import {
  calculateColorPercent,
  classifyPrintType,
  detectImagePaperSize,
  detectPdfPaperSize,
} from "@/lib/print-analysis";
import { buildPrintQuote } from "@/lib/print-pricing";
import {
  INCOMING_STORAGE_PATH_REGEX,
  normalizeSupportedMimeType,
  submitOrderSchema,
  type AnalyzedPage,
  type PrintRate,
} from "@/lib/print-types";

const DEFAULT_RATES: PrintRate[] = [
  { print_type: "bw", paper_size: "short", price_per_page: 2.0 },
  { print_type: "bw", paper_size: "a4", price_per_page: 2.5 },
  { print_type: "bw", paper_size: "long", price_per_page: 3.0 },
  { print_type: "color_s", paper_size: "short", price_per_page: 3.0 },
  { print_type: "color_s", paper_size: "a4", price_per_page: 3.0 },
  { print_type: "color_s", paper_size: "long", price_per_page: 3.0 },
  { print_type: "color_l", paper_size: "short", price_per_page: 5.0 },
  { print_type: "color_l", paper_size: "a4", price_per_page: 6.0 },
  { print_type: "color_l", paper_size: "long", price_per_page: 6.0 },
];

describe("PrintQueue paper size & color detection", () => {
  it("detects standard PDF paper sizes including landscape orientation", () => {
    expect(detectPdfPaperSize(612, 792).paperSize).toBe("short");
    expect(detectPdfPaperSize(792, 612).paperSize).toBe("short");
    expect(detectPdfPaperSize(595, 842).paperSize).toBe("a4");
    expect(detectPdfPaperSize(612, 936).paperSize).toBe("long");
    expect(detectPdfPaperSize(400, 400)).toEqual({ paperSize: "unknown", confidence: 0 });
  });

  it("detects image paper ratios within aspect tolerance", () => {
    expect(detectImagePaperSize(1700, 2200).paperSize).toBe("short");
    expect(detectImagePaperSize(1240, 1754).paperSize).toBe("a4");
    expect(detectImagePaperSize(1700, 2600).paperSize).toBe("long");
    expect(detectImagePaperSize(1000, 1000).paperSize).toBe("unknown");
  });

  it("classifies B&W, Colored (S), and Colored (L) around the 0.2% noise floor and threshold", () => {
    expect(classifyPrintType(0, 15)).toBe("bw");
    expect(classifyPrintType(0.2, 15)).toBe("bw");
    expect(classifyPrintType(0.25, 15)).toBe("color_s");
    expect(classifyPrintType(14.99, 15)).toBe("color_s");
    expect(classifyPrintType(15, 15)).toBe("color_l");
    expect(classifyPrintType(62, 15)).toBe("color_l");
  });

  it("computes color pixel percentage while ignoring transparent pixels", () => {
    const pixels = new Uint8ClampedArray([
      0,
      0,
      0,
      255, // black visible
      255,
      255,
      255,
      255, // white visible
      255,
      0,
      0,
      255, // colored visible
      0,
      255,
      0,
      0, // fully transparent (ignored)
    ]);
    expect(calculateColorPercent(pixels)).toBeCloseTo(33.333, 2);
  });
});

describe("PrintQueue pricing and validation", () => {
  it("groups pages, defaults unknown sizes to A4, and multiplies subtotal by copies", () => {
    const pages: AnalyzedPage[] = [
      { pageNumber: 1, paperSize: "short", printType: "bw", colorPercent: 0, confidence: 1 },
      { pageNumber: 2, paperSize: "short", printType: "bw", colorPercent: 0.1, confidence: 1 },
      { pageNumber: 3, paperSize: "a4", printType: "color_l", colorPercent: 25, confidence: 1 },
      { pageNumber: 4, paperSize: "unknown", printType: "color_s", colorPercent: 4, confidence: 0 },
    ];

    const quote = buildPrintQuote(pages, 3, DEFAULT_RATES);
    expect(quote.pageCount).toBe(4);
    expect(quote.subtotal).toBe(13); // (2 * 2.00) + 6.00 + 3.00 (unknown->a4 color_s)
    expect(quote.total).toBe(39);
    expect(quote.needsReview).toBe(true);
  });

  it("requires either studentName or studentId on order submission", () => {
    const validFile = {
      storagePath: "incoming/123e4567-e89b-42d3-a456-426614174000.pdf",
      originalName: "thesis.pdf",
      mimeType: "application/pdf" as const,
      fileSizeBytes: 1024,
      pages: [
        {
          pageNumber: 1,
          paperSize: "a4" as const,
          printType: "bw" as const,
          colorPercent: 0,
          confidence: 1,
        },
      ],
    };

    expect(INCOMING_STORAGE_PATH_REGEX.test(validFile.storagePath)).toBe(true);

    expect(
      submitOrderSchema.safeParse({
        copies: 1,
        files: [validFile],
      }).success,
    ).toBe(false);

    expect(
      submitOrderSchema.safeParse({
        studentName: "Maria Santos",
        copies: 1,
        files: [validFile],
      }).success,
    ).toBe(true);

    expect(
      submitOrderSchema.safeParse({
        studentId: "2024-01482",
        copies: 2,
        files: [validFile],
      }).success,
    ).toBe(true);
  });

  it("normalizes supported file types by MIME or extension and rejects unsupported formats", () => {
    expect(normalizeSupportedMimeType({ name: "doc.pdf", type: "application/pdf" })).toBe(
      "application/pdf",
    );
    expect(normalizeSupportedMimeType({ name: "photo.jpg", type: "image/jpg" })).toBe("image/jpeg");
    expect(normalizeSupportedMimeType({ name: "scan.PNG", type: "" })).toBe("image/png");
    expect(normalizeSupportedMimeType({ name: "slides.pptx", type: "" })).toBeNull();
    expect(normalizeSupportedMimeType({ name: "photo.heic", type: "image/heic" })).toBeNull();
  });
});
