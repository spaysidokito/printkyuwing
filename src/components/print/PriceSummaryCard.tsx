import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { buildPrintOrderQuote, type PrintOrderFileQuoteInput } from "@/lib/print-pricing";
import {
  formatCurrency,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type PrintRate,
} from "@/lib/print-types";

interface PriceSummaryCardProps {
  files: PrintOrderFileQuoteInput[];
  rates: PrintRate[];
  isAnalyzing: boolean;
}

export function PriceSummaryCard({ files, rates, isAnalyzing }: PriceSummaryCardProps) {
  const readyFiles = files.filter((file) => file.pages.length > 0);
  const quote = readyFiles.length > 0 ? buildPrintOrderQuote(readyFiles, rates) : null;

  return (
    <Card className="rounded-[1.35rem] border-border/80 shadow-[0_12px_36px_oklch(0.28_0.03_245/7%)]">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <span>Price Estimate</span>
          {quote && (
            <span className="text-xs font-normal text-muted-foreground">
              {quote.pageCount} {quote.pageCount === 1 ? "printed page" : "printed pages"}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!quote ? (
          <p className="py-2 text-center text-sm text-muted-foreground">
            {isAnalyzing
              ? "Waiting for file analysis to finish…"
              : "Add a PDF or Word document to see your page-by-page estimate."}
          </p>
        ) : (
          <>
            <div className="space-y-2 text-sm">
              {quote.lineItems.map((item) => (
                <div
                  key={`${item.printType}-${item.paperSize}`}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-foreground">
                      {PRINT_TYPE_LABELS[item.printType]} · {PAPER_SIZE_LABELS[item.paperSize]}
                    </span>
                    <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                      ({item.pageCount} × {formatCurrency(item.pricePerPage)})
                    </span>
                  </div>
                  <span className="shrink-0 font-medium tabular-nums text-foreground">
                    {formatCurrency(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <Separator />

            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Printed pages</span>
                <span className="tabular-nums">{quote.pageCount}</span>
              </div>
              <div className="flex items-center justify-between text-base font-bold text-foreground">
                <span>Estimated Total</span>
                <span className="text-lg tabular-nums">{formatCurrency(quote.total)}</span>
              </div>
            </div>

            {quote.needsReview && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  One or more pages had an unfamiliar size or low confidence and were estimated at
                  the A4 rate. Staff will confirm exact size before printing.
                </span>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Rates are locked by the print shop and verified automatically when your order is
              submitted.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
