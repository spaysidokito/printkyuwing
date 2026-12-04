import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateAdminOrderDetailsFn } from "@/lib/print.functions";
import {
  formatCurrency,
  formatStudentIdentity,
  PAPER_SIZES,
  PAPER_SIZE_LABELS,
  PRINT_TYPES,
  PRINT_TYPE_LABELS,
  type AdminOrder,
  type PricedPaperSize,
  type PrintRate,
  type PrintType,
} from "@/lib/print-types";

interface OrderEditorDialogProps {
  order: AdminOrder | null;
  rates: PrintRate[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

interface PageDraft {
  paperSize: PricedPaperSize;
  printType: PrintType;
}

export function OrderEditorDialog({
  order,
  rates,
  open,
  onOpenChange,
  onSaved,
}: OrderEditorDialogProps) {
  const [fileCopies, setFileCopies] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [pageDrafts, setPageDrafts] = useState<Record<string, PageDraft>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!order) return;
    setFileCopies(Object.fromEntries(order.files.map((file) => [file.id, file.copies])));
    setNotes(order.notes);
    const drafts: Record<string, PageDraft> = {};
    for (const file of order.files) {
      for (const page of file.pages) {
        drafts[page.id] = {
          paperSize: page.paperSize === "unknown" ? "a4" : page.paperSize,
          printType: page.printType,
        };
      }
    }
    setPageDrafts(drafts);
  }, [order]);

  const previewTotal = useMemo(() => {
    if (!order) return 0;
    let total = 0;
    for (const file of order.files) {
      let fileSubtotal = 0;
      for (const page of file.pages) {
        const draft = pageDrafts[page.id];
        const paperSize =
          draft?.paperSize ?? (page.paperSize === "unknown" ? "a4" : page.paperSize);
        const printType = draft?.printType ?? page.printType;
        const rate = rates.find((r) => r.print_type === printType && r.paper_size === paperSize);
        fileSubtotal += rate ? Number(rate.price_per_page) : page.unitPriceSnapshot;
      }
      total += fileSubtotal * (fileCopies[file.id] ?? file.copies);
    }
    return Math.round((total + Number.EPSILON) * 100) / 100;
  }, [order, pageDrafts, rates, fileCopies]);

  if (!order) return null;

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const pageUpdates = Object.entries(pageDrafts).map(([pageId, draft]) => ({
        pageId,
        paperSize: draft.paperSize,
        printType: draft.printType,
      }));
      await updateAdminOrderDetailsFn({
        data: {
          orderId: order.id,
          fileCopies: order.files.map((file) => ({
            fileId: file.id,
            copies: Math.min(999, Math.max(1, fileCopies[file.id] ?? file.copies)),
          })),
          notes,
          pageUpdates,
        },
      });
      toast.success(`Updated order #${order.queueNumber}`);
      onSaved();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save order changes.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Order #{order.queueNumber}</DialogTitle>
          <DialogDescription>{formatStudentIdentity(order)}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-notes">Notes</Label>
              <Textarea
                id="edit-notes"
                rows={2}
                value={notes}
                maxLength={500}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">
              Per-page overrides (recalculates using current rates)
            </p>
            {order.files.map((file) => (
              <div key={file.id} className="rounded-lg border border-border p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-xs font-semibold text-foreground">
                    {file.originalName}
                  </p>
                  <div className="flex items-center gap-2">
                    <Label htmlFor={`edit-file-copies-${file.id}`} className="text-xs">
                      Copies
                    </Label>
                    <Input
                      id={`edit-file-copies-${file.id}`}
                      type="number"
                      min={1}
                      max={999}
                      value={fileCopies[file.id] ?? file.copies}
                      onChange={(event) => {
                        const parsed = Number.parseInt(event.target.value, 10);
                        setFileCopies((previous) => ({
                          ...previous,
                          [file.id]: Number.isNaN(parsed) ? 1 : Math.min(999, Math.max(1, parsed)),
                        }));
                      }}
                      className="h-8 w-16 text-center tabular-nums"
                    />
                  </div>
                </div>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {file.pages.map((page) => {
                    const draft = pageDrafts[page.id] ?? {
                      paperSize: page.paperSize === "unknown" ? "a4" : page.paperSize,
                      printType: page.printType,
                    };
                    return (
                      <div
                        key={page.id}
                        className="grid grid-cols-[56px_1fr_1fr] items-center gap-2 text-xs"
                      >
                        <span className="font-medium tabular-nums text-muted-foreground">
                          Pg {page.pageNumber}
                        </span>
                        <Select
                          value={draft.paperSize}
                          onValueChange={(value) =>
                            setPageDrafts((prev) => ({
                              ...prev,
                              [page.id]: { ...draft, paperSize: value as PricedPaperSize },
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PAPER_SIZES.map((size) => (
                              <SelectItem key={size} value={size}>
                                {PAPER_SIZE_LABELS[size]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Select
                          value={draft.printType}
                          onValueChange={(value) =>
                            setPageDrafts((prev) => ({
                              ...prev,
                              [page.id]: { ...draft, printType: value as PrintType },
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PRINT_TYPES.map((type) => (
                              <SelectItem key={type} value={type}>
                                {PRINT_TYPE_LABELS[type]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3.5 py-2.5 text-sm font-semibold">
            <span>Updated Total</span>
            <span className="text-base tabular-nums">{formatCurrency(previewTotal)}</span>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving}>
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
