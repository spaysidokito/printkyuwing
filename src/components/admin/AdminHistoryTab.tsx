import { useMemo, useState } from "react";
import {
  Edit,
  FileSpreadsheet,
  Loader2,
  MoreVertical,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MasterReceiptPreview } from "@/components/admin/MasterReceiptPreview";
import {
  formatCurrency,
  formatStudentIdentity,
  ORDER_STATUS_LABELS,
  type AdminOrder,
} from "@/lib/print-types";
import { toast } from "sonner";
import { downloadMasterReceiptWorkbook } from "@/lib/master-receipt";

interface AdminHistoryTabProps {
  orders: AdminOrder[];
  queueOpen: boolean;
  onEditOrder: (order: AdminOrder) => void;
  onDeleteOrder: (orderId: string) => void;
  onTogglePayment: (orderId: string, isPaid: boolean) => void;
  onResetData: () => Promise<{ deletedOrders: number; deletedFiles: number }>;
}

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AdminHistoryTab({
  orders,
  queueOpen,
  onEditOrder,
  onDeleteOrder,
  onTogglePayment,
  onResetData,
}: AdminHistoryTabProps) {
  const today = useMemo(() => localTodayIso(), []);
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const [searchQuery, setSearchQuery] = useState("");
  const [orderToDelete, setOrderToDelete] = useState<AdminOrder | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  const filtered = useMemo(() => {
    const startMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : 0;
    const endMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;

    return orders.filter((order) => {
      const ts = new Date(order.submittedAt).getTime();
      const dateMatch = ts >= startMs && ts <= endMs;

      if (!searchQuery) return dateMatch;

      // Search by queue number, student name, student ID, or status
      const query = searchQuery.toLowerCase();
      const studentName = (order.studentName || "").toLowerCase();
      const studentId = (order.studentId || "").toLowerCase();
      const queueNum = String(order.queueNumber);
      const status = order.status.toLowerCase();

      const searchMatch =
        queueNum.includes(query) ||
        studentName.includes(query) ||
        studentId.includes(query) ||
        status.includes(query);

      return dateMatch && searchMatch;
    });
  }, [orders, dateFrom, dateTo, searchQuery]);

  const stats = useMemo(() => {
    let completed = 0;
    let paidRevenue = 0;
    let unpaidPending = 0;
    let totalPages = 0;

    for (const order of filtered) {
      if (order.status === "done") completed += 1;
      if (order.status !== "cancelled") {
        const orderPages = order.files.reduce((sum, file) => sum + file.pageCount * file.copies, 0);
        totalPages += orderPages;
        if (order.isPaid) paidRevenue += order.totalAmount;
        else unpaidPending += order.totalAmount;
      }
    }

    return {
      totalOrders: filtered.length,
      completed,
      paidRevenue,
      unpaidPending,
      totalPages,
    };
  }, [filtered]);

  const handleExport = async () => {
    try {
      await downloadMasterReceiptWorkbook(filtered, dateFrom, dateTo);
      toast.success("Master receipt exported as an Excel workbook.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export the master receipt.");
    }
  };

  const handleDelete = () => {
    if (orderToDelete) {
      onDeleteOrder(orderToDelete.id);
      setOrderToDelete(null);
    }
  };

  const handleResetData = async () => {
    if (resetConfirmation !== "RESET" || isResetting) return;

    setIsResetting(true);
    try {
      const result = await onResetData();
      toast.success(
        `Deleted ${result.deletedOrders} orders and ${result.deletedFiles} uploaded files. Queue numbers were not reset.`,
      );
      setResetDialogOpen(false);
      setResetConfirmation("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reset order data.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Tabs defaultValue="history" className="w-full">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <TabsList className="rounded-full bg-card p-1 shadow-sm">
              <TabsTrigger value="history" className="rounded-full">
                Order History
              </TabsTrigger>
              <TabsTrigger value="receipt" className="rounded-full">
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                Master Receipt
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {queueOpen && (
              <span className="text-xs text-muted-foreground" role="status">
                Pause the queue in Prices &amp; Settings first.
              </span>
            )}
            <Button
              type="button"
              variant="destructive"
              className="rounded-full"
              onClick={() => setResetDialogOpen(true)}
              disabled={queueOpen}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset Data
            </Button>
          </div>
        </div>

        <Card className="mt-4 rounded-2xl border-border/80 bg-card shadow-sm">
          <CardContent className="flex flex-wrap items-end gap-3 p-4">
            <div className="space-y-1">
              <Label htmlFor="history-from" className="text-xs">
                From
              </Label>
              <Input
                id="history-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-40 rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="history-to" className="text-xs">
                To
              </Label>
              <Input
                id="history-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-40 rounded-xl"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="history-search" className="text-xs">
                Search
              </Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="history-search"
                  type="text"
                  placeholder="Queue #, name, ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-56 rounded-xl pl-9"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <TabsContent value="history" className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="overflow-hidden rounded-2xl border-border/80 bg-gradient-to-br from-card to-primary/[0.04] shadow-sm">
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">Orders</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">{stats.totalOrders}</p>
                <p className="text-xs text-muted-foreground">{stats.completed} completed</p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden rounded-2xl border-border/80 bg-gradient-to-br from-card to-primary/[0.04] shadow-sm">
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Paid Revenue
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(stats.paidRevenue)}
                </p>
                <p className="text-xs text-muted-foreground">Collected in period</p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden rounded-2xl border-border/80 bg-gradient-to-br from-card to-primary/[0.04] shadow-sm">
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Unpaid Balance
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">
                  {formatCurrency(stats.unpaidPending)}
                </p>
                <p className="text-xs text-muted-foreground">Excludes cancelled</p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden rounded-2xl border-border/80 bg-gradient-to-br from-card to-primary/[0.04] shadow-sm">
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Printed Volume
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tabular-nums">{stats.totalPages}</p>
                <p className="text-xs text-muted-foreground">Total page impressions</p>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden rounded-2xl border-border/80 shadow-sm">
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">Queue #</th>
                    <th className="px-4 py-2.5 font-medium">Time</th>
                    <th className="px-4 py-2.5 font-medium">Student</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Payment</th>
                    <th className="px-4 py-2.5 text-right font-medium">Total</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        {searchQuery
                          ? `No orders found matching "${searchQuery}"`
                          : "No orders found in this date range."}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((order) => (
                      <tr key={order.id} className="hover:bg-muted/50 transition-colors">
                        <td className="px-4 py-2.5 font-semibold tabular-nums">
                          #{order.queueNumber}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">
                          {new Date(order.submittedAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5">{formatStudentIdentity(order)}</td>
                        <td className="px-4 py-2.5">
                          <Badge variant="outline">{ORDER_STATUS_LABELS[order.status]}</Badge>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={order.isPaid ? "default" : "outline"}
                            className="cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => onTogglePayment(order.id, !order.isPaid)}
                            title={
                              order.isPaid ? "Click to mark as unpaid" : "Click to mark as paid"
                            }
                          >
                            {order.isPaid ? "Paid" : "Unpaid"}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                          {formatCurrency(order.totalAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                <MoreVertical className="h-4 w-4" />
                                <span className="sr-only">Actions</span>
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => onEditOrder(order)}>
                                <Edit className="mr-2 h-4 w-4" />
                                Edit Order
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setOrderToDelete(order)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete Order
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="receipt" className="mt-4">
          <MasterReceiptPreview
            orders={filtered}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onExport={handleExport}
          />
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!orderToDelete} onOpenChange={() => setOrderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Order?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete order #{orderToDelete?.queueNumber}?
              <br />
              <span className="font-medium">
                Student: {orderToDelete && formatStudentIdentity(orderToDelete)}
              </span>
              <br />
              This action cannot be undone. All files and order data will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={resetDialogOpen}
        onOpenChange={(open) => {
          if (isResetting) return;
          setResetDialogOpen(open);
          if (!open) setResetConfirmation("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset all order data?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes every order and its stored files. Pricing and settings will
              remain unchanged. Queue numbers will continue increasing and will not be reset.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reset-data-confirmation">Type RESET to confirm</Label>
            <Input
              id="reset-data-confirmation"
              autoComplete="off"
              value={resetConfirmation}
              onChange={(event) => setResetConfirmation(event.target.value)}
              disabled={isResetting}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResetting}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleResetData()}
              disabled={resetConfirmation !== "RESET" || isResetting}
            >
              {isResetting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isResetting ? "Resetting..." : "Delete all orders and files"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
