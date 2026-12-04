import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Printer,
  Receipt,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription as DialogBodyDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { getPublicOrderStatusFn } from "@/lib/print.functions";
import {
  formatCurrency,
  ORDER_STATUS_LABELS,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type OrderStatus,
  type PublicOrderStatus,
} from "@/lib/print-types";

const STEP_ORDER: readonly Exclude<OrderStatus, "cancelled">[] = [
  "waiting",
  "printing",
  "ready",
  "done",
];

export const Route = createFileRoute("/status/$token")({
  loader: async ({ params }) => {
    try {
      return await getPublicOrderStatusFn({ data: { token: params.token } });
    } catch {
      return null;
    }
  },
  head: () => ({
    meta: [
      { title: "SACLI Printing Assistant — Order Status" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicOrderStatusPage,
});

function statusBadgeClass(status: OrderStatus): string {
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

function PublicOrderStatusPage() {
  const initialOrder = Route.useLoaderData();
  const { token } = Route.useParams();
  const [showReceipt, setShowReceipt] = useState(false);

  const {
    data: order,
    isFetching,
    refetch,
  } = useQuery<PublicOrderStatus | null>({
    queryKey: ["public-order-status", token],
    queryFn: async () => {
      try {
        return await getPublicOrderStatusFn({ data: { token } });
      } catch {
        return null;
      }
    },
    initialData: initialOrder,
    refetchInterval: (query) => {
      const current = query.state.data;
      if (!current || current.status === "done" || current.status === "cancelled") return false;
      return 5_000;
    },
  });

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <Card className="w-full max-w-md border-border shadow-xs">
          <CardHeader className="text-center">
            <CardTitle>Order ticket not found</CardTitle>
            <CardDescription>
              This status link is invalid or the order no longer exists.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              <Link to="/">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Submit a new order
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const activeStepIndex =
    order.status === "cancelled"
      ? -1
      : STEP_ORDER.indexOf(order.status as Exclude<OrderStatus, "cancelled">);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Ticket link copied!");
    } catch {
      toast.error("Copy the URL from your browser address bar.");
    }
  };

  return (
    <>
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-card/85 backdrop-blur-xs">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              <img src="/assets/sacli-logo.svg" alt="" className="h-8 w-8 rounded-lg" />
              <ArrowLeft className="h-4 w-4" />
              {order.shopName}
            </Link>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleCopyLink}>
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Save link
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Refresh order status"
                onClick={() => void refetch()}
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
          <Card className="border-border shadow-xs">
            <CardContent className="space-y-5 pt-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Queue Number
                  </p>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="text-4xl font-extrabold tracking-tight tabular-nums text-foreground">
                      #{order.queueNumber}
                    </span>
                    <Badge variant="outline" className={statusBadgeClass(order.status)}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </Badge>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Payment</p>
                  <Badge
                    variant={order.isPaid ? "default" : "outline"}
                    className={
                      order.isPaid
                        ? "mt-1 bg-emerald-600 text-white hover:bg-emerald-600"
                        : "mt-1 border-border text-muted-foreground"
                    }
                  >
                    {order.isPaid ? "Paid" : "Pay at counter"}
                  </Badge>
                </div>
              </div>

              {order.status === "waiting" && (
                <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3.5 py-2.5 text-sm text-foreground">
                  <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>
                    {order.aheadCount === 0
                      ? "You are next in line."
                      : `${order.aheadCount} ${order.aheadCount === 1 ? "order is" : "orders are"} ahead of you.`}
                  </span>
                </div>
              )}

              {order.status === "printing" && (
                <div className="flex items-center gap-2 rounded-lg bg-sky-500/10 px-3.5 py-2.5 text-sm text-sky-900 dark:text-sky-200">
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>Your files are printing now.</span>
                </div>
              )}

              {order.status === "ready" && (
                <div className="flex items-center gap-2 rounded-lg bg-emerald-500/15 px-3.5 py-2.5 text-sm font-medium text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Ready for pickup at the {order.shopName} counter!</span>
                </div>
              )}

              {order.status === "cancelled" ? (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>This order was cancelled. Ask print shop staff if you need help.</span>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {STEP_ORDER.map((step, index) => {
                    const completed = index <= activeStepIndex;
                    return (
                      <div key={step} className="space-y-1.5">
                        <div
                          className={`h-2 rounded-full transition-colors ${
                            completed ? "bg-primary" : "bg-muted"
                          }`}
                        />
                        <p
                          className={`text-center text-[11px] font-medium ${
                            completed ? "text-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {step === "ready" ? "Ready" : ORDER_STATUS_LABELS[step]}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {order.status !== "done" && order.status !== "cancelled" && (
                <p className="text-center text-xs text-muted-foreground">
                  Updates automatically every 5 seconds · Last updated{" "}
                  {new Date(order.updatedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-border shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Order Summary</CardTitle>
              <CardDescription>
                Submitted {new Date(order.submittedAt).toLocaleString()} · {order.files.length}{" "}
                {order.files.length === 1 ? "file" : "files"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                {order.files.map((file, idx) => (
                  <div
                    key={`${file.originalName}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium text-foreground">
                        {file.originalName}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {file.pageCount} {file.pageCount === 1 ? "page" : "pages"} · {file.copies}{" "}
                      {file.copies === 1 ? "copy" : "copies"}
                    </span>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-2 text-sm">
                {order.breakdown.map((item) => (
                  <div
                    key={`${item.printType}-${item.paperSize}-${item.unitPrice}`}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-foreground">
                      {PRINT_TYPE_LABELS[item.printType]} · {PAPER_SIZE_LABELS[item.paperSize]}{" "}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        ({item.pageCount} × {formatCurrency(item.unitPrice)})
                      </span>
                    </span>
                    <span className="font-medium tabular-nums text-foreground">
                      {formatCurrency(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="flex items-center justify-between text-base font-bold text-foreground">
                <span>Order Total</span>
                <span className="text-lg tabular-nums">{formatCurrency(order.totalAmount)}</span>
              </div>

              <div className="pt-2 space-y-2">
                <Button
                  type="button"
                  variant="default"
                  className="w-full"
                  onClick={() => setShowReceipt(true)}
                >
                  <Receipt className="mr-2 h-4 w-4" />
                  View Receipt
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/">Submit another print order</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>

        <Dialog open={showReceipt} onOpenChange={setShowReceipt}>
          <DialogContent className="max-h-[90vh] max-w-sm overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Order Receipt</DialogTitle>
              <DialogBodyDescription>
                View-only receipt for queue #{order.queueNumber}.
              </DialogBodyDescription>
            </DialogHeader>

            <div className="rounded-md border border-dashed border-border p-5">
              <div className="space-y-4 text-center">
                <div>
                  <h2 className="text-xl font-bold">{order.shopName}</h2>
                  <p className="text-sm text-muted-foreground">Print Order Receipt</p>
                </div>

                <div className="border-y border-dashed border-border py-3">
                  <p className="text-xs text-muted-foreground">Queue Number</p>
                  <p className="text-3xl font-bold">#{order.queueNumber}</p>
                </div>

                <div className="space-y-1 text-left text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date</span>
                    <span className="font-medium">
                      {new Date(order.submittedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Time</span>
                    <span className="font-medium">
                      {new Date(order.submittedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <span className="font-medium">{ORDER_STATUS_LABELS[order.status]}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Payment</span>
                    <span className="font-medium">{order.isPaid ? "PAID" : "UNPAID"}</span>
                  </div>
                </div>

                <div className="border-t border-dashed border-border pt-3">
                  <div className="mb-2 text-left text-xs font-semibold">FILES</div>
                  {order.files.map((file, idx) => (
                    <div
                      key={`${file.originalName}-${idx}`}
                      className="mb-1 flex justify-between text-xs"
                    >
                      <span className="truncate">{file.originalName}</span>
                      <span className="ml-2 shrink-0 text-muted-foreground">
                        {file.pageCount}p × {file.copies}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-dashed border-border pt-3">
                  <div className="mb-2 text-left text-xs font-semibold">BREAKDOWN</div>
                  {order.breakdown.map((item) => (
                    <div
                      key={`${item.printType}-${item.paperSize}-${item.unitPrice}`}
                      className="mb-1 flex justify-between text-xs"
                    >
                      <span>
                        {PRINT_TYPE_LABELS[item.printType]} · {PAPER_SIZE_LABELS[item.paperSize]}
                      </span>
                      <span className="font-medium">{formatCurrency(item.lineTotal)}</span>
                    </div>
                  ))}
                  <div className="mt-2 flex justify-between border-t border-border pt-2 text-sm font-bold">
                    <span>TOTAL</span>
                    <span>{formatCurrency(order.totalAmount)}</span>
                  </div>
                </div>

                <div className="border-t border-dashed border-border pt-3 text-xs text-muted-foreground">
                  <p>Thank you for using {order.shopName}!</p>
                  <p className="mt-1">Keep this receipt for your records.</p>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowReceipt(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}
