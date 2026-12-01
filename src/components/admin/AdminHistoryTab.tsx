import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatCurrency,
  formatStudentIdentity,
  ORDER_STATUS_LABELS,
  type AdminOrder,
} from "@/lib/print-types";

interface AdminHistoryTabProps {
  orders: AdminOrder[];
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

export function AdminHistoryTab({ orders }: AdminHistoryTabProps) {
  const today = useMemo(() => localTodayIso(), []);
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);

  const filtered = useMemo(() => {
    const startMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : 0;
    const endMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;

    return orders.filter((order) => {
      const ts = new Date(order.submittedAt).getTime();
      return ts >= startMs && ts <= endMs;
    });
  }, [orders, dateFrom, dateTo]);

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
    const headers = [
      "Queue #",
      "Submitted At",
      "Student Name",
      "Student ID",
      "Section",
      "Contact",
      "Status",
      "Paid",
      "Paid At",
      "Copies",
      "Pages Per Copy",
      "Total Amount",
      "Notes",
    ];

    const rows = filtered.map((order) => {
      const pagesPerCopy = order.files.reduce((sum, f) => sum + f.pageCount, 0);
      return [
        order.queueNumber,
        new Date(order.submittedAt).toISOString(),
        order.studentName,
        order.studentId,
        order.section,
        order.contact,
        order.status,
        order.isPaid ? "Yes" : "No",
        order.paidAt ? new Date(order.paidAt).toISOString() : "",
        order.copies,
        pagesPerCopy,
        order.totalAmount.toFixed(2),
        order.notes,
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    const csv = `\uFEFF${[headers.join(","), ...rows].join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `printqueue-${dateFrom || "all"}-to-${dateTo || "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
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
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No orders found in this date range.
                  </td>
                </tr>
              ) : (
                filtered.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-2.5 font-semibold tabular-nums">#{order.queueNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {new Date(order.submittedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">{formatStudentIdentity(order)}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant="outline">{ORDER_STATUS_LABELS[order.status]}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={order.isPaid ? "default" : "outline"}>
                        {order.isPaid ? "Paid" : "Unpaid"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                      {formatCurrency(order.totalAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
