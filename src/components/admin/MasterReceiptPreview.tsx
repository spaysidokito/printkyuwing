import { useMemo } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatCurrency,
  formatStudentIdentity,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type AdminOrder,
  type PaperSize,
  type PrintType,
} from "@/lib/print-types";

interface MasterReceiptPreviewProps {
  orders: AdminOrder[];
  dateFrom: string;
  dateTo: string;
  onExportCSV: () => void;
}

interface ReceiptRow {
  itemNo: number;
  name: string;
  size: PaperSize;
  type: PrintType;
  quantity: number;
  ratePerPage: number;
  total: number;
  amountDue: number;
  orderId: string;
}

export function MasterReceiptPreview({
  orders,
  dateFrom,
  dateTo,
  onExportCSV,
}: MasterReceiptPreviewProps) {
  const receiptData = useMemo(() => {
    const rows: ReceiptRow[] = [];
    let itemNo = 1;
    let currentCustomerTotal = 0;
    let grandTotal = 0;

    orders.forEach((order, orderIndex) => {
      const customerName = formatStudentIdentity(order);
      let isFirstRowForCustomer = true;

      // Group pages by size and type
      const pageGroups = new Map<string, { size: PaperSize; type: PrintType; count: number; rate: number }>();

      order.files.forEach((file) => {
        file.pages.forEach((page) => {
          const key = `${page.paperSize}-${page.printType}`;
          const existing = pageGroups.get(key);
          if (existing) {
            existing.count += order.copies;
          } else {
            pageGroups.set(key, {
              size: page.paperSize,
              type: page.printType,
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

        rows.push({
          itemNo: itemNo++,
          name: isFirstRowForCustomer ? customerName : "", // Blank for same customer
          size,
          type,
          quantity: count,
          ratePerPage: rate,
          total: lineTotal,
          amountDue: 0, // Will be set after all rows for this customer
          orderId: order.id,
        });

        isFirstRowForCustomer = false;
      });

      // Set amount due on the last row of this customer
      const lastRowIndex = rows.length - 1;
      if (lastRowIndex >= 0) {
        const lastRow = rows[lastRowIndex];
        if (lastRow) {
          lastRow.amountDue = currentCustomerTotal;
          grandTotal += currentCustomerTotal;
        }
        currentCustomerTotal = 0;
      }
    });

    return { rows, grandTotal };
  }, [orders]);

  const handlePrint = () => {
    window.print();
  };

  const rateTable = {
    bw: { short: 2.0, a4: 2.5, long: 3.0 },
    color_s: { short: 3.0, a4: 3.0, long: 3.0 },
    color_l: { short: 5.0, a4: 6.0, long: 6.0 },
  };

  return (
    <>
      {/* Print-only styles */}
      <style>
        {`
          @media print {
            body * {
              visibility: hidden;
            }
            .print-container, .print-container * {
              visibility: visible;
            }
            .print-container {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
            }
            .no-print {
              display: none !important;
            }
          }
        `}
      </style>

      <Card className="border-border shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Master Receipt Preview</CardTitle>
          <div className="flex gap-2 no-print">
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer className="mr-2 h-4 w-4" />
              Print
            </Button>
            <Button variant="outline" size="sm" onClick={onExportCSV}>
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="print-container">
            {/* Header */}
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-bold">Printer Service Receipt</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Date: {new Date(dateFrom).toLocaleDateString()} -{" "}
                {new Date(dateTo).toLocaleDateString()}
              </p>
            </div>

            {/* Rate Table */}
            <div className="mb-6 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-gray-300">
                    <th className="p-2 text-left font-semibold">RATE PER PAGE</th>
                    <th className="p-2 text-center font-semibold">Short</th>
                    <th className="p-2 text-center font-semibold">A4</th>
                    <th className="p-2 text-center font-semibold">Long</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-gray-200">
                    <td className="p-2">B&W</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.bw.short.toFixed(2)}</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.bw.a4.toFixed(2)}</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.bw.long.toFixed(2)}</td>
                  </tr>
                  <tr className="border-b border-gray-200">
                    <td className="p-2">Colored (S)</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.color_s.short.toFixed(2)}</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.color_s.a4.toFixed(2)}</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.color_s.long.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="p-2">Colored (L)</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.color_l.short.toFixed(2)}</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.color_l.a4.toFixed(2)}</td>
                    <td className="bg-yellow-100 p-2 text-center font-semibold">₱{rateTable.color_l.long.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Legend */}
            <div className="mb-4 text-xs text-muted-foreground">
              <p>
                <span className="font-semibold">Yellow</span> = price per page. Change it here if
                prices change (the receipt updates automatically).
              </p>
              <p>
                <span className="font-semibold text-red-600">Red in SIZE/TYPE</span> = quantity
                entered but no size/type selected yet.
              </p>
            </div>

            {/* Orders Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-gray-300 bg-gray-50">
                    <th className="p-2 text-left font-semibold">ITEM NO.</th>
                    <th className="p-2 text-left font-semibold">NAME</th>
                    <th className="p-2 text-center font-semibold">SIZE</th>
                    <th className="p-2 text-center font-semibold">TYPE</th>
                    <th className="p-2 text-center font-semibold">
                      QUANTITY
                      <br />
                      <span className="text-xs font-normal">(pages)</span>
                    </th>
                    <th className="p-2 text-right font-semibold">
                      RATE PER
                      <br />
                      PAGE
                    </th>
                    <th className="p-2 text-right font-semibold">TOTAL</th>
                    <th className="p-2 text-right font-semibold">
                      AMOUNT
                      <br />
                      DUE
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {receiptData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-muted-foreground">
                        No orders in selected date range
                      </td>
                    </tr>
                  ) : (
                    receiptData.rows.map((row, index) => (
                      <tr
                        key={`${row.orderId}-${index}`}
                        className="border-b border-gray-200 hover:bg-gray-50"
                      >
                        <td className="p-2 text-left">{row.itemNo}</td>
                        <td className="p-2 text-left font-medium">{row.name}</td>
                        <td className="p-2 text-center">
                          {row.size === "unknown" ? (
                            <span className="text-red-600 font-semibold">?</span>
                          ) : (
                            PAPER_SIZE_LABELS[row.size].split(" / ")[0]
                          )}
                        </td>
                        <td className="p-2 text-center">
                          {PRINT_TYPE_LABELS[row.type].replace("Colored", "Color")}
                        </td>
                        <td className="p-2 text-center tabular-nums">{row.quantity}</td>
                        <td className="p-2 text-right tabular-nums">
                          {formatCurrency(row.ratePerPage)}
                        </td>
                        <td className="p-2 text-right tabular-nums font-medium">
                          {formatCurrency(row.total)}
                        </td>
                        <td className="p-2 text-right tabular-nums font-bold">
                          {row.amountDue > 0 ? formatCurrency(row.amountDue) : ""}
                        </td>
                      </tr>
                    ))
                  )}

                  {/* Grand Total Row */}
                  <tr className="border-t-2 border-gray-400 bg-gray-100 font-bold">
                    <td colSpan={7} className="p-3 text-right">
                      GRAND TOTAL
                    </td>
                    <td className="p-3 text-right tabular-nums text-lg">
                      {formatCurrency(receiptData.grandTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="mt-8 flex justify-between border-t pt-4">
              <div>
                <p className="text-sm">ICT/MIS STAFF: __________________</p>
              </div>
              <div>
                <p className="text-sm">CASHIER: __________________</p>
              </div>
            </div>

            {/* Legend Footer */}
            <div className="mt-4 border-t pt-4 text-xs text-muted-foreground">
              <p>
                <span className="font-semibold">TYPE:</span> B&W = black & white • COLORED (S) =
                small, only a little color (e.g. header only) • COLORED (L) = large / full color •
                AMOUNT DUE = customer total (blank NAME = same customer as above)
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
