import { AlertTriangle, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { buildPrintQuote } from "@/lib/print-pricing";
import {
  formatCurrency,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type AnalyzedPage,
  type PrintRate,
} from "@/lib/print-types";

interface PriceSummaryCardProps {
  pages: AnalyzedPage[];
  copies: number;
  rates: PrintRate[];
  isAnalyzing: boolean;
  disabled?: boolean;
  onCopiesChange: (copies: number) => void;
}

export function PriceSummaryCard({
  pages,
  copies,
  rates,
  isAnalyzing,
  disabled = false,
  onCopiesChange,
}: PriceSummaryCardProps) {
  const safeCopies = Number.isInteger(copies) && copies >= 1 ? Math.min(copies, 999) : 1;
  const quote = pages.length > 0 ? buildPrintQuote(pages, safeCopies, rates) : null;

  return (
    <Card className="border-border shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <span>Price Estimate</span>
          {quote && (
            <span className="text-xs font-normal text-muted-foreground">
              {quote.pageCount} {quote.pageCount === 1 ? "page" : "pages"} × {quote.copies}{" "}
              {quote.copies === 1 ? "copy" : "copies"}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2.5">
          <Label htmlFor="copies-input" className="text-sm font-medium">
            Copies
          </Label>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={disabled || safeCopies <= 1}
              aria-label="Decrease copies"
              onClick={() => onCopiesChange(Math.max(1, safeCopies - 1))}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <Input
              id="copies-input"
              type="number"
              min={1}
              max={999}
              disabled={disabled}
              value={safeCopies}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (Number.isNaN(parsed)) {
                  onCopiesChange(1);
                } else {
                  onCopiesChange(Math.min(999, Math.max(1, parsed)));
                }
              }}
              className="h-8 w-16 text-center tabular-nums"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={disabled || safeCopies >= 999}
              aria-label="Increase copies"
              onClick={() => onCopiesChange(Math.min(999, safeCopies + 1))}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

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
                <span>Per copy subtotal</span>
                <span className="tabular-nums">{formatCurrency(quote.subtotal)}</span>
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
