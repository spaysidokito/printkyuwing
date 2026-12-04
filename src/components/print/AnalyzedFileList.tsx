import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Minus,
  Plus,
  RotateCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  formatCurrency,
  formatFileSize,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type AnalyzedPage,
  type PrintRate,
  type UploadMimeType,
} from "@/lib/print-types";

export interface QueuedClientFile {
  localId: string;
  file: File;
  mimeType: UploadMimeType;
  status: "analyzing" | "ready" | "error";
  progressCompleted: number;
  progressTotal: number;
  processingMessage?: string | undefined;
  pages: AnalyzedPage[];
  copies: number;
  needsReview: boolean;
  errorMessage?: string;
}

interface AnalyzedFileListProps {
  items: QueuedClientFile[];
  rates: PrintRate[];
  disabled?: boolean;
  onCopiesChange: (localId: string, copies: number) => void;
  onRemove: (localId: string) => void;
  onRetry: (localId: string) => void;
}

function pageUnitPrice(page: AnalyzedPage, rates: PrintRate[]): number {
  const effectiveSize = page.paperSize === "unknown" ? "a4" : page.paperSize;
  const rate = rates.find((r) => r.print_type === page.printType && r.paper_size === effectiveSize);
  return rate ? Number(rate.price_per_page) : 0;
}

export function AnalyzedFileList({
  items,
  rates,
  disabled = false,
  onCopiesChange,
  onRemove,
  onRetry,
}: AnalyzedFileListProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  if (items.length === 0) return null;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Attached Files ({items.length})
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            PDFs analyzed in browser · Word files converted to PDF
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {items.map((item) => {
          const isExpanded = Boolean(expandedIds[item.localId]);
          const progressPct =
            item.progressTotal > 0
              ? Math.round((item.progressCompleted / item.progressTotal) * 100)
              : 15;
          const fileTotal = item.pages.reduce((sum, p) => sum + pageUnitPrice(p, rates), 0);
          const safeCopies =
            Number.isInteger(item.copies) && item.copies >= 1 ? Math.min(item.copies, 999) : 1;

          return (
            <div
              key={item.localId}
              className="rounded-xl border border-border bg-card p-3.5 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{item.file.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{formatFileSize(item.file.size)}</span>
                      {item.status === "ready" && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-foreground">
                            {item.pages.length} {item.pages.length === 1 ? "page" : "pages"}
                          </span>
                          <span>·</span>
                          <span className="font-medium tabular-nums text-foreground">
                            {formatCurrency(fileTotal)} / copy
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {item.status === "ready" && item.pages.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={isExpanded ? "Hide page breakdown" : "Show page breakdown"}
                      onClick={() => toggleExpand(item.localId)}
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled}
                    aria-label={`Remove ${item.file.name}`}
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => onRemove(item.localId)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {item.status === "analyzing" && (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {item.processingMessage ||
                        (item.progressTotal > 0
                          ? `Analyzing page ${item.progressCompleted} of ${item.progressTotal}…`
                          : "Reading document…")}
                    </span>
                    <span className="tabular-nums">{progressPct}%</span>
                  </div>
                  <Progress value={progressPct} className="h-1.5" />
                </div>
              )}

              {item.status === "error" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  <span className="flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {item.errorMessage || "Could not inspect this file."}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 text-xs"
                    disabled={disabled}
                    onClick={() => onRetry(item.localId)}
                  >
                    <RotateCw className="h-3 w-3" />
                    Retry
                  </Button>
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {item.status === "ready" &&
                    (item.needsReview ? (
                      <Badge
                        variant="outline"
                        className="border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      >
                        <AlertCircle className="mr-1 h-3 w-3" />
                        Size uncertain · priced as A4 for review
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Ready
                      </Badge>
                    ))}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                  {item.status === "ready" && (
                    <span className="text-xs font-medium tabular-nums text-foreground">
                      File total: {formatCurrency(fileTotal * safeCopies)}
                    </span>
                  )}
                  <div className="flex items-center gap-1">
                    <Label
                      htmlFor={`file-copies-${item.localId}`}
                      className="mr-1 text-xs font-medium text-muted-foreground"
                    >
                      Copies
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      disabled={disabled || safeCopies <= 1}
                      aria-label={`Decrease copies for ${item.file.name}`}
                      onClick={() => onCopiesChange(item.localId, Math.max(1, safeCopies - 1))}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <Input
                      id={`file-copies-${item.localId}`}
                      type="number"
                      min={1}
                      max={999}
                      disabled={disabled}
                      value={safeCopies}
                      aria-label={`Copies for ${item.file.name}`}
                      onChange={(event) => {
                        const parsed = Number.parseInt(event.target.value, 10);
                        onCopiesChange(
                          item.localId,
                          Number.isNaN(parsed) ? 1 : Math.min(999, Math.max(1, parsed)),
                        );
                      }}
                      className="h-8 w-16 text-center tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8"
                      disabled={disabled || safeCopies >= 999}
                      aria-label={`Increase copies for ${item.file.name}`}
                      onClick={() => onCopiesChange(item.localId, Math.min(999, safeCopies + 1))}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              {item.status === "ready" && isExpanded && (
                <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-border/80 bg-muted/30 p-2">
                  <div className="grid grid-cols-[auto_1fr_auto_auto] gap-x-3 gap-y-1.5 text-xs">
                    <div className="font-medium text-muted-foreground">Page</div>
                    <div className="font-medium text-muted-foreground">Detected Size</div>
                    <div className="font-medium text-muted-foreground">Color</div>
                    <div className="text-right font-medium text-muted-foreground">Rate</div>

                    {item.pages.map((page) => (
                      <div key={page.pageNumber} className="contents">
                        <div className="tabular-nums text-foreground">#{page.pageNumber}</div>
                        <div className="text-foreground">
                          {PAPER_SIZE_LABELS[page.paperSize]}
                          {page.paperSize === "unknown" && (
                            <span className="ml-1 text-amber-700">(A4 est.)</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-medium text-secondary-foreground">
                            {PRINT_TYPE_LABELS[page.printType]}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {page.colorPercent.toFixed(1)}%
                          </span>
                        </div>
                        <div className="text-right font-medium tabular-nums text-foreground">
                          {formatCurrency(pageUnitPrice(page, rates))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
