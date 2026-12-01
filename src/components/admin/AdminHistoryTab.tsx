import { useMemo, useState } from "react";
import { Download, Search, Trash2, Edit, MoreVertical, FileSpreadsheet } from "lucide-react";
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
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type AdminOrder,
} from "@/lib/print-types";

interface AdminHistoryTabProps {
  orders: AdminOrder[];
  onEditOrder: (order: AdminOrder) => void;
  onDeleteOrder: (orderId: string) => void;
  onTogglePayment: (orderId: string, isPaid: boolean) => void;
}

function localTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function escapeCsvCell(value: string | number | boolean | null): string {
  const str = value === null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminHistoryTab({ orders, onEditOrder, onDeleteOrder, onTogglePayment }: AdminHistoryTabProps) {
  const today = useMemo(() => localTodayIso(), []);
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const [searchQuery, setSearchQuery] = useState("");
  const [orderToDelete, setOrderToDelete] = useState<AdminOrder | null>(null);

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
        const orderPages = order.files.reduce((sum, f) => sum + f.pageCount, 0) * order.copies;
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

  const handleExportCsv = () => {
    // Export in exact Master Receipt format matching Excel
    const csvRows: string[] = [];
    
    // Header
    csvRows.push("Printer Service Receipt");
    csvRows.push("");
    csvRows.push("");
    csvRows.push("");
    csvRows.push("");
    csvRows.push(`Date: ${new Date(dateFrom).toLocaleDateString()} - ${new Date(dateTo).toLocaleDateString()}`);
    
    // Main table headers with rate table
    csvRows.push([
      "ITEM NO.",
      "NAME",
      "SIZE",
      "TYPE",
      "QUANTITY (pages)",
      "RATE PER PAGE",
      "TOTAL",
      "AMOUNT DUE",
      "",
      "RATE PER PAGE",
    ].join(","));
    
    // Rate table header row
    csvRows.push([
      "1",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Short",
      "A4",
      "Long",
    ].join(","));
    
    csvRows.push([
      "2",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "B&W",
      "₱2.00",
      "₱2.50",
      "₱3.00",
    ].join(","));
    
    csvRows.push([
      "3",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Colored (S)",
      "₱3.00",
      "₱3.00",
      "₱3.00",
    ].join(","));
    
    csvRows.push([
      "4",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Colored (L)",
      "₱5.00",
      "₱6.00",
      "₱6.00",
    ].join(","));
    
    csvRows.push("5");
    csvRows.push([
      "6",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Yellow = price per page. Change it here if prices change (the receipt updates automatically).",
    ].join(","));
    
    csvRows.push([
      "7",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "Red in SIZE/TYPE = quantity entered but no size/type selected yet.",
    ].join(","));
    
    csvRows.push("8");
    
    // Data rows starting from row 9
    let itemNo = 9;
    let currentCustomerTotal = 0;
    let grandTotal = 0;

    filtered.forEach((order) => {
      const customerName = formatStudentIdentity(order);
      let isFirstRowForCustomer = true;

      // Group pages by size and type
      const pageGroups = new Map<
        string,
        { size: string; type: string; count: number; rate: number }
      >();

      order.files.forEach((file) => {
        file.pages.forEach((page) => {
          const key = `${page.paperSize}-${page.printType}`;
          const existing = pageGroups.get(key);
          if (existing) {
            existing.count += order.copies;
          } else {
            pageGroups.set(key, {
              size: PAPER_SIZE_LABELS[page.paperSize]?.split(" / ")[0] || "Unknown",
              type: PRINT_TYPE_LABELS[page.printType]?.replace("Colored", "Color") || "Unknown",
              count: order.copies,
              rate: page.unitPriceSnapshot,
            });
          }
        });
      });

      // Create rows for each page group
      pageGroups.forEach(({ size, type, count, rate }) => {
        const lineTotal = count * rate;
        currentCustomerTotal += lineTotal;

        const row = [
          itemNo++,
          isFirstRowForCustomer ? customerName : "", // Blank for same customer
          size,
          type,
          count,
          `₱${rate.toFixed(2)}`,
          `₱${lineTotal.toFixed(2)}`,
          "", // Will be set on last row
        ];

        csvRows.push(row.map(escapeCsvCell).join(","));
        isFirstRowForCustomer = false;
      });

      // Set amount due on the last row of this customer
      const lastRowIndex = csvRows.length - 1;
      if (lastRowIndex >= 0) {
        const lastRowValue = csvRows[lastRowIndex];
        if (lastRowValue) {
          const lastRow = lastRowValue.split(",");
          lastRow[7] = escapeCsvCell(`₱${currentCustomerTotal.toFixed(2)}`);
          csvRows[lastRowIndex] = lastRow.join(",");
          grandTotal += currentCustomerTotal;
        }
        currentCustomerTotal = 0;
      }
    });

    // Fill empty rows up to row 44 (keep spacing like Excel)
    while (itemNo <= 44) {
      csvRows.push(`${itemNo++}`);
    }

    // Grand total row
    csvRows.push([
      "45",
      "",
      "",
      "",
      "GRAND TOTAL",
      "",
      "",
      `₱${grandTotal.toFixed(2)}`,
    ].join(","));

    // Signature row
    csvRows.push(`ICT/MIS STAFF: __________________,,,CASHIER: __________________`);

    // Footer legend
    csvRows.push(
      `TYPE: B&W = black & white   •   COLORED (S) = small${escapeCsvCell(", only a little color (e.g. header only)")}   •   COLORED (L) = large / full color   •   AMOUNT DUE = customer total (blank NAME = same customer as above)`
    );

    const csv = `\uFEFF${csvRows.join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Master-Receipt-${dateFrom || "all"}-to-${dateTo || "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = () => {
    if (orderToDelete) {
      onDeleteOrder(orderToDelete.id);
      setOrderToDelete(null);
    }
  };

  return (
    <div className="space-y-4">
      <Tabs defaultValue="history" className="w-full">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <TabsList>
              <TabsTrigger value="history">Order History</TabsTrigger>
              <TabsTrigger value="receipt">
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                Master Receipt
              </TabsTrigger>
            </TabsList>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            <Download className="mr-2 h-4 w-4" />
            Export CSV ({filtered.length})
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="history-from" className="text-xs">
              From
            </Label>
            <Input
              id="history-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-40"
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
              className="w-40"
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
                className="w-56 pl-9"
              />
            </div>
          </div>
        </div>

        <TabsContent value="history" className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">{stats.totalOrders}</p>
            <p className="text-xs text-muted-foreground">{stats.completed} completed</p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-2xs">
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

        <Card className="border-border shadow-2xs">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Unpaid Balance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">{formatCurrency(stats.unpaidPending)}</p>
            <p className="text-xs text-muted-foreground">Excludes cancelled</p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-2xs">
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

      <Card className="border-border shadow-2xs">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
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
                    <td className="px-4 py-2.5 font-semibold tabular-nums">#{order.queueNumber}</td>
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
                        title={order.isPaid ? "Click to mark as unpaid" : "Click to mark as paid"}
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
            onExportCSV={handleExportCsv}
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
              <span className="font-medium">Student: {orderToDelete && formatStudentIdentity(orderToDelete)}</span>
              <br />
              This action cannot be undone. All files and order data will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
