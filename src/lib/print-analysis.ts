import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  BW_NOISE_THRESHOLD_PERCENT,
  classifyPrintType,
  normalizeIntakeFileMimeType,
  type AnalyzedPage,
  type PaperSize,
} from "@/lib/print-types";

export { BW_NOISE_THRESHOLD_PERCENT, classifyPrintType };
export const PDF_SIZE_TOLERANCE_POINTS = 5;

const PAPER_DIMENSIONS: ReadonlyArray<{
  size: Exclude<PaperSize, "unknown">;
  width: number;
  height: number;
}> = [
  { size: "short", width: 612, height: 792 },
  { size: "a4", width: 595, height: 842 },
  { size: "long", width: 612, height: 936 },
];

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

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function analyzePrintFile(
  file: File,
  thresholdPercent: number,
  onProgress: (completed: number, total: number) => void,
): Promise<AnalyzedPage[]> {
  const mimeType = normalizeIntakeFileMimeType(file);
  if (mimeType !== "application/pdf") {
    throw new Error("Convert Word documents to PDF before analyzing them.");
  }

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
      const colorPercent = calculateColorPercent(
        context.getImageData(0, 0, canvas.width, canvas.height).data,
      );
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
