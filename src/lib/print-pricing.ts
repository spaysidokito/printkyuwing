import type {
  AnalyzedPage,
  PaperSize,
  PrintRate,
  PrintType,
  PricedPaperSize,
} from "@/lib/print-types";

export interface QuoteLineItem {
  printType: PrintType;
  paperSize: PaperSize;
  pricedAs: PricedPaperSize;
  pageCount: number;
  pricePerPage: number;
  lineTotal: number;
  needsReview: boolean;
}

export interface PrintQuote {
  lineItems: QuoteLineItem[];
  pageCount: number;
  copies: number;
  subtotal: number;
  total: number;
  needsReview: boolean;
}

export interface PrintOrderQuote {
  lineItems: QuoteLineItem[];
  pageCount: number;
  total: number;
  needsReview: boolean;
}

export interface PrintOrderFileQuoteInput {
  pages: AnalyzedPage[];
  copies: number;
}

function cents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function requiredRate(
  rates: PrintRate[],
  printType: PrintType,
  paperSize: PricedPaperSize,
): number {
  const rate = rates.find((item) => item.print_type === printType && item.paper_size === paperSize);
  if (!rate) throw new Error(`Missing rate for ${printType} on ${paperSize}`);
  return Number(rate.price_per_page);
}

export function buildPrintQuote(
  pages: AnalyzedPage[],
  copies: number,
  rates: PrintRate[],
): PrintQuote {
  if (!Number.isInteger(copies) || copies < 1)
    throw new Error("Copies must be a positive whole number.");

  const grouped = new Map<string, QuoteLineItem>();
  for (const page of pages) {
    const pricedAs: PricedPaperSize = page.paperSize === "unknown" ? "a4" : page.paperSize;
    const key = `${page.printType}:${page.paperSize}:${pricedAs}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.pageCount += 1;
      existing.lineTotal = cents(existing.pageCount * existing.pricePerPage);
    } else {
      const pricePerPage = requiredRate(rates, page.printType, pricedAs);
      grouped.set(key, {
        printType: page.printType,
        paperSize: page.paperSize,
        pricedAs,
        pageCount: 1,
        pricePerPage,
        lineTotal: cents(pricePerPage),
        needsReview: page.paperSize === "unknown" || page.confidence < 0.7,
      });
    }
    if (page.paperSize === "unknown" || page.confidence < 0.7) {
      const item = grouped.get(key);
      if (item) item.needsReview = true;
    }
  }

  const lineItems = [...grouped.values()].sort((a, b) =>
    `${a.printType}:${a.paperSize}`.localeCompare(`${b.printType}:${b.paperSize}`),
  );
  const subtotal = cents(lineItems.reduce((sum, item) => sum + item.lineTotal, 0));
  return {
    lineItems,
    pageCount: pages.length,
    copies,
    subtotal,
    total: cents(subtotal * copies),
    needsReview: lineItems.some((item) => item.needsReview),
  };
}

export function buildPrintOrderQuote(
  files: PrintOrderFileQuoteInput[],
  rates: PrintRate[],
): PrintOrderQuote {
  const grouped = new Map<string, QuoteLineItem>();
  let pageCount = 0;

  for (const file of files) {
    if (!Number.isInteger(file.copies) || file.copies < 1 || file.copies > 999) {
      throw new Error("File copies must be a whole number between 1 and 999.");
    }

    const quote = buildPrintQuote(file.pages, 1, rates);
    pageCount += quote.pageCount * file.copies;

    for (const item of quote.lineItems) {
      const key = `${item.printType}:${item.paperSize}:${item.pricedAs}:${item.pricePerPage}`;
      const itemPageCount = item.pageCount * file.copies;
      const existing = grouped.get(key);
      if (existing) {
        existing.pageCount += itemPageCount;
        existing.lineTotal = cents(existing.pageCount * existing.pricePerPage);
      } else {
        grouped.set(key, {
          ...item,
          pageCount: itemPageCount,
          lineTotal: cents(itemPageCount * item.pricePerPage),
        });
      }
    }
  }

  const lineItems = [...grouped.values()].sort((a, b) =>
    `${a.printType}:${a.paperSize}`.localeCompare(`${b.printType}:${b.paperSize}`),
  );
  return {
    lineItems,
    pageCount,
    total: cents(lineItems.reduce((sum, item) => sum + item.lineTotal, 0)),
    needsReview: lineItems.some((item) => item.needsReview),
  };
}
