import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  ExternalLink,
  Inbox,
  Pencil,
  Receipt,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getAdminFileDownloadUrlFn,
  reorderAdminQueueFn,
  updateAdminOrderStatusFn,
} from "@/lib/print.functions";
import {
  formatCurrency,
  formatFileSize,
  formatStudentIdentity,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type AdminOrder,
  type OrderStatus,
} from "@/lib/print-types";

interface AdminQueueTabProps {
  orders: AdminOrder[];
  onRefresh: () => void;
  onEditOrder: (order: AdminOrder) => void;
  onPrintReceipt: (order: AdminOrder) => void;
}

type QueueFilter = "active" | "all" | OrderStatus;

function statusColorClass(status: OrderStatus): string {
  switch (status) {
    case "waiting":
      return "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300";
    case "printing":
      return "border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-300";
    case "ready":
      return "border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300";
    case "done":
      return "border-border bg-secondary text-secondary-foreground";
    case "cancelled":
      return "border-destructive/40 bg-destructive/10 text-destructive";
  }
}

export function AdminQueueTab({
  orders,
  onRefresh,
  onEditOrder,
  onPrintReceipt,
}: AdminQueueTabProps) {
  const [filter, setFilter] = useState<QueueFilter>("active");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeOrderIds = useMemo(() => {
    return orders
      .filter((o) => o.status === "waiting" || o.status === "printing" || o.status === "ready")
      .sort((a, b) => a.queuePosition - b.queuePosition || a.queueNumber - b.queueNumber)
      .map((o) => o.id);
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = orders.filter((order) => {
      if (filter === "active") {
        if (!["waiting", "printing", "ready"].includes(order.status)) return false;
      } else if (filter !== "all" && order.status !== filter) {
        return false;
      }

      if (!query) return true;
      return (
        String(order.queueNumber).includes(query) ||
        (order.studentName ?? "").toLowerCase().includes(query) ||
        (order.studentId ?? "").toLowerCase().includes(query) ||
        (order.section ?? "").toLowerCase().includes(query)
      );
    });

    if (filter === "active") {
      return [...list].sort(
        (a, b) => a.queuePosition - b.queuePosition || a.queueNumber - b.queueNumber,
      );
    }
    return list;
  }, [orders, filter, search]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      setBusyId(orderId);
      await updateAdminOrderStatusFn({ data: { orderId, status } });
      onRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePaid = async (order: AdminOrder) => {
    try {
      setBusyId(order.id);
      await updateAdminOrderStatusFn({ data: { orderId: order.id, isPaid: !order.isPaid } });
      onRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update payment status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReorder = async (orderId: string, direction: "up" | "down") => {
    try {
      setBusyId(orderId);
      await reorderAdminQueueFn({ data: { orderId, direction } });
      onRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reorder queue.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadFile = async (fileId: string, orderId: string) => {
    try {
      setBusyId(orderId);
      const { url } = await getAdminFileDownloadUrlFn({ data: { fileId } });
      onRefresh();
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open file download.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["active", "Active Queue"],
              ["waiting", "Waiting"],
              ["printing", "Printing"],
              ["ready", "Ready"],
              ["done", "Completed"],
              ["cancelled", "Cancelled"],
              ["all", "All"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              className="rounded-full px-3"
              variant={filter === key ? "default" : "outline"}
              onClick={() => setFilter(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search #queue, name, ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 rounded-full bg-card pl-9"
          />
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <Card className="rounded-2xl border-border/80 bg-card shadow-sm">
          <CardContent className="flex min-h-44 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
              <Inbox className="h-5 w-5" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">Nothing in this view yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              No print orders match this filter. New student submissions will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const activeIdx = activeOrderIds.indexOf(order.id);
            const isActive = activeIdx !== -1;
            const totalPages = order.files.reduce(
              (sum, file) => sum + file.pageCount * file.copies,
              0,
            );
            const hasReview = order.files.some((f) => f.needsReview);
            const isBusy = busyId === order.id;

            return (
              <Card key={order.id} className="border-border shadow-2xs">
                <CardContent className="space-y-3 pt-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-bold tabular-nums text-foreground">
                          #{order.queueNumber}
                        </span>
                        <Badge variant="outline" className={statusColorClass(order.status)}>
                          {ORDER_STATUS_LABELS[order.status]}
                        </Badge>
                        {order.isPaid ? (
                          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                            Paid
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            Unpaid
                          </Badge>
                        )}
                        {hasReview && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/50 bg-amber-500/10 text-amber-800"
                          >
                            <AlertTriangle className="mr-1 h-3 w-3" />
                            Review size
                          </Badge>
                        )}
                      </div>

                      <p className="text-sm font-medium text-foreground">
                        {formatStudentIdentity(order)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.submittedAt).toLocaleString()} · {totalPages} printed pages
                        {order.contact ? ` · Contact: ${order.contact}` : ""}
                      </p>
                      {order.notes && (
                        <p className="rounded bg-muted/50 px-2.5 py-1 text-xs text-foreground">
                          Note: {order.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <span className="text-lg font-bold tabular-nums text-foreground">
                        {formatCurrency(order.totalAmount)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isActive && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              disabled={isBusy || activeIdx === 0}
                              aria-label="Move up in queue"
                              onClick={() => void handleReorder(order.id, "up")}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              disabled={isBusy || activeIdx === activeOrderIds.length - 1}
                              aria-label="Move down in queue"
                              onClick={() => void handleReorder(order.id, "down")}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}

                        <Button
                          type="button"
                          variant={order.isPaid ? "secondary" : "outline"}
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleTogglePaid(order)}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          {order.isPaid ? "Paid" : "Mark Paid"}
                        </Button>

                        <Select
                          value={order.status}
                          disabled={isBusy}
                          onValueChange={(value) =>
                            void handleStatusChange(order.id, value as OrderStatus)
                          }
                        >
                          <SelectTrigger className="h-8 w-[140px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ORDER_STATUSES.map((status) => (
                              <SelectItem key={status} value={status}>
                                {ORDER_STATUS_LABELS[status]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEditOrder(order)}
                        >
                          <Pencil className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onPrintReceipt(order)}
                        >
                          <Receipt className="mr-1 h-3.5 w-3.5" />
                          Receipt
                        </Button>

                        <a
                          href={`/status/${order.statusToken}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center rounded-md border border-input bg-background px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                          title="Open student status page"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-border/70 pt-2.5">
                    {order.files.map((file) => (
                      <div
                        key={file.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-foreground">{file.originalName}</span>
                          <span className="ml-2 text-muted-foreground">
                            {file.pageCount} pg · {file.copies}{" "}
                            {file.copies === 1 ? "copy" : "copies"} ·{" "}
                            {formatFileSize(file.fileSizeBytes)}
                          </span>
                        </div>
                        {file.deletedAt ? (
                          <span className="text-muted-foreground">Expired (deleted)</span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 text-xs"
                            disabled={isBusy}
                            onClick={() => void handleDownloadFile(file.id, order.id)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
