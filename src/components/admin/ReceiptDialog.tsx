import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  formatCurrency,
  formatStudentIdentity,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type AdminOrder,
  type PaperSize,
  type PrintType,
} from "@/lib/print-types";

interface ReceiptDialogProps {
  order: AdminOrder | null;
  shopName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReceiptBody({ order, shopName }: { order: AdminOrder; shopName: string }) {
  const grouped = new Map<
    string,
    { printType: PrintType; paperSize: PaperSize; count: number; unitPrice: number; total: number }
  >();

  for (const file of order.files) {
    for (const page of file.pages) {
      const key = `${page.printType}:${page.paperSize}:${page.unitPriceSnapshot}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.count += file.copies;
        existing.total =
          Math.round((existing.count * existing.unitPrice + Number.EPSILON) * 100) / 100;
      } else {
        grouped.set(key, {
          printType: page.printType,
          paperSize: page.paperSize,
          count: file.copies,
          unitPrice: page.unitPriceSnapshot,
          total: Math.round((file.copies * page.unitPriceSnapshot + Number.EPSILON) * 100) / 100,
        });
      }
    }
  }

  return (
    <div className="space-y-3 font-mono text-xs text-foreground">
      <div className="text-center">
        <p className="text-sm font-bold uppercase tracking-wide">{shopName}</p>
        <p className="text-[11px] text-muted-foreground">Official Print Order Receipt</p>
      </div>

      <Separator />

      <div className="space-y-1">
        <div className="flex justify-between">
          <span>Queue #</span>
          <span className="font-bold">#{order.queueNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Date</span>
          <span>{new Date(order.submittedAt).toLocaleString()}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Student</span>
          <span className="text-right">{formatStudentIdentity(order)}</span>
        </div>
        <div className="flex justify-between">
          <span>Payment</span>
          <span className="font-bold">{order.isPaid ? "PAID" : "UNPAID"}</span>
        </div>
      </div>

      <Separator />

      <div className="space-y-1">
        {order.files.map((file) => (
          <div key={file.id} className="flex justify-between gap-2">
            <span className="truncate">{file.originalName}</span>
            <span className="shrink-0">× {file.copies}</span>
          </div>
        ))}
      </div>

      <Separator />

      <div className="space-y-1.5">
        {[...grouped.values()].map((line) => (
          <div
            key={`${line.printType}-${line.paperSize}-${line.unitPrice}`}
            className="flex justify-between gap-2"
          >
            <span>
              {PRINT_TYPE_LABELS[line.printType]} {PAPER_SIZE_LABELS[line.paperSize]} ({line.count}{" "}
              × {formatCurrency(line.unitPrice)})
            </span>
            <span className="tabular-nums">{formatCurrency(line.total)}</span>
          </div>
        ))}
      </div>

      <Separator />

      <div className="flex justify-between text-sm font-bold">
        <span>TOTAL</span>
        <span className="tabular-nums">{formatCurrency(order.totalAmount)}</span>
      </div>

      {order.notes && (
        <p className="pt-1 text-[11px] text-muted-foreground">Notes: {order.notes}</p>
      )}
    </div>
  );
}

export function ReceiptDialog({ order, shopName, open, onOpenChange }: ReceiptDialogProps) {
  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="no-print">
          <DialogTitle>Receipt — Queue #{order.queueNumber}</DialogTitle>
          <DialogDescription>Print this receipt for the student or counter log.</DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-dashed border-border bg-card p-4">
          <ReceiptBody order={order} shopName={shopName} />
        </div>

        <DialogFooter className="no-print">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Print Receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
