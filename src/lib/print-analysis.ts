import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { AnalyzedPage, PaperSize, PrintType } from "@/lib/print-types";

export const BW_NOISE_THRESHOLD_PERCENT = 0.2;
export const PDF_SIZE_TOLERANCE_POINTS = 5;
export const IMAGE_ASPECT_TOLERANCE = 0.06;

const PAPER_DIMENSIONS: ReadonlyArray<{ size: Exclude<PaperSize, "unknown">; width: number; height: number }> = [
  { size: "short", width: 612, height: 792 },
  { size: "a4", width: 595, height: 842 },
  { size: "long", width: 612, height: 936 },
];

const IMAGE_PAPER_RATIOS: ReadonlyArray<{ size: Exclude<PaperSize, "unknown">; ratio: number }> =
  PAPER_DIMENSIONS.map((paper) => ({
    size: paper.size,
    ratio: Math.min(paper.width, paper.height) / Math.max(paper.width, paper.height),
  }));

export interface SizeDetection {
  paperSize: PaperSize;
  confidence: number;
}

export function detectPdfPaperSize(width: number, height: number): SizeDetection {
  const smaller = Math.min(width, height);
  const larger = Math.max(width, height);
  for (const paper of PAPER_DIMENSIONS) {
    const targetSmaller = Math.min(paper.width, paper.height);
    const targetLarger = Math.max(paper.width, paper.height);
    const distance = Math.max(Math.abs(smaller - targetSmaller), Math.abs(larger - targetLarger));
    if (distance <= PDF_SIZE_TOLERANCE_POINTS) {
      return { paperSize: paper.size, confidence: 1 - distance / PDF_SIZE_TOLERANCE_POINTS };
    }
  }
  return { paperSize: "unknown", confidence: 0 };
}

export function detectImagePaperSize(width: number, height: number): SizeDetection {
  const ratio = Math.min(width, height) / Math.max(width, height);
  let closest: { size: Exclude<PaperSize, "unknown">; distance: number } | undefined;
  for (const paper of IMAGE_PAPER_RATIOS) {
    const distance = Math.abs(ratio - paper.ratio);
    if (!closest || distance < closest.distance) closest = { size: paper.size, distance };
  }
  if (!closest || closest.distance > IMAGE_ASPECT_TOLERANCE) {
    return { paperSize: "unknown", confidence: 0 };
  }
  return {
    paperSize: closest.size,
    confidence: Math.max(0, 1 - closest.distance / IMAGE_ASPECT_TOLERANCE),
  };
}

export function calculateColorPercent(pixels: Uint8ClampedArray): number {
  let visiblePixels = 0;
  let coloredPixels = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if ((pixels[index + 3] ?? 0) < 16) continue;
    visiblePixels += 1;
    const red = pixels[index] ?? 0;
    const green = pixels[index + 1] ?? 0;
    const blue = pixels[index + 2] ?? 0;
    if (Math.max(red, green, blue) - Math.min(red, green, blue) > 30) coloredPixels += 1;
  }
  return visiblePixels === 0 ? 0 : (coloredPixels / visiblePixels) * 100;
}

export function classifyPrintType(
  colorPercent: number,
  thresholdPercent: number,
  noiseThresholdPercent = BW_NOISE_THRESHOLD_PERCENT,
): PrintType {
  if (colorPercent <= noiseThresholdPercent) return "bw";
  return colorPercent < thresholdPercent ? "color_s" : "color_l";
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function analyzeImage(
  file: File,
  thresholdPercent: number,
  pageNumber: number,
): Promise<AnalyzedPage> {
  const bitmap = await createImageBitmap(file);
  const size = detectImagePaperSize(bitmap.width, bitmap.height);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser could not analyze the image.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const colorPercent = calculateColorPercent(context.getImageData(0, 0, canvas.width, canvas.height).data);
  bitmap.close();
  canvas.width = 0;
  canvas.height = 0;
  return {
    pageNumber,
    paperSize: size.paperSize,
    printType: classifyPrintType(colorPercent, thresholdPercent),
    colorPercent,
    confidence: size.confidence,
  };
}

export async function analyzePrintFile(
  file: File,
  thresholdPercent: number,
  onProgress: (completed: number, total: number) => void,
): Promise<AnalyzedPage[]> {
  if (file.type === "image/jpeg" || file.type === "image/png") {
    onProgress(0, 1);
    const page = await analyzeImage(file, thresholdPercent, 1);
    onProgress(1, 1);
    return [page];
  }
  if (file.type !== "application/pdf") throw new Error("Choose a PDF, JPG, or PNG file.");

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await loadingTask.promise;
  const pages: AnalyzedPage[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(100 / 72, 1200 / Math.max(baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("This browser could not analyze a PDF page.");
      await page.render({ canvas, viewport }).promise;
      const colorPercent = calculateColorPercent(context.getImageData(0, 0, canvas.width, canvas.height).data);
      const size = detectPdfPaperSize(baseViewport.width, baseViewport.height);
      pages.push({
        pageNumber,
        paperSize: size.paperSize,
        printType: classifyPrintType(colorPercent, thresholdPercent),
        colorPercent,
        confidence: size.confidence,
      });
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
      onProgress(pageNumber, pdf.numPages);
      await yieldToBrowser();
    }
  } finally {
    await loadingTask.destroy();
  }
  return pages;
}