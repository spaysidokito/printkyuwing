import { useMemo } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildMasterReceiptData,
  formatMasterReceiptDate,
  MASTER_RECEIPT_PAPER_SIZES,
  MASTER_RECEIPT_PRINT_TYPES,
  MASTER_RECEIPT_ROW_LIMIT,
} from "@/lib/master-receipt";
import {
  formatCurrency,
  PAPER_SIZE_LABELS,
  PRINT_TYPE_LABELS,
  type AdminOrder,
} from "@/lib/print-types";

interface MasterReceiptPreviewProps {
  orders: AdminOrder[];
  dateFrom: string;
  dateTo: string;
  onExport: () => void;
}

export function MasterReceiptPreview({
  orders,
  dateFrom,
  dateTo,
  onExport,
}: MasterReceiptPreviewProps) {
  const receiptData = useMemo(() => buildMasterReceiptData(orders), [orders]);
  const visibleRows = receiptData.rows.slice(0, MASTER_RECEIPT_ROW_LIMIT);
  const emptyRowCount = Math.max(0, MASTER_RECEIPT_ROW_LIMIT - visibleRows.length);

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <style>
        {`
          .master-receipt-scroll {
            overflow-x: auto;
            border: 1px solid #d4d4d8;
            background: #f4f4f5;
            padding: 16px;
          }
          .master-receipt-paper {
            display: flex;
            width: max-content;
            min-width: 1100px;
            align-items: flex-start;
            color: #111;
            background: #fff;
            font-family: Arial, Helvetica, sans-serif;
          }
          .master-receipt-main {
            width: 790px;
            flex: none;
          }
          .master-receipt-brand {
            display: flex;
            height: 118px;
            align-items: center;
            gap: 14px;
            overflow: hidden;
            background-image: linear-gradient(to bottom, transparent 21px, #d6d6d6 22px);
            background-size: 100% 22px;
          }
          .master-receipt-logo {
            width: 112px;
            height: 112px;
            flex: none;
            object-fit: contain;
          }
          .master-receipt-banner {
            width: 650px;
            height: 100px;
            object-fit: contain;
            object-position: left center;
          }
          .master-receipt-date {
            display: flex;
            height: 20px;
            align-items: center;
            justify-content: flex-end;
            padding-right: 4px;
            font-size: 14px;
          }
          .master-receipt-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            font-size: 14px;
          }
          .master-receipt-table th {
            height: 44px;
            border: 2px solid #111;
            background: #d9d9d9;
            padding: 2px;
            text-align: center;
            vertical-align: middle;
            font-weight: 700;
            line-height: 1.15;
          }
          .master-receipt-table td {
            height: 22px;
            border: 1px solid #111;
            padding: 1px 5px;
            vertical-align: middle;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .master-receipt-table .receipt-center {
            text-align: center;
          }
          .master-receipt-table .receipt-money {
            text-align: right;
            font-variant-numeric: tabular-nums;
          }
          .master-receipt-table .receipt-amount-due {
            font-weight: 700;
          }
          .master-receipt-table .receipt-warning {
            color: #c00000;
          }
          .master-receipt-table tfoot td {
            height: 25px;
            background: #e7e6e6;
            font-weight: 700;
          }
          .master-receipt-signatures {
            display: grid;
            grid-template-columns: 1fr 1.5fr;
            height: 38px;
            align-items: center;
            border: 1px solid #111;
            border-top: 0;
            font-size: 13px;
            font-weight: 700;
          }
          .master-receipt-signatures span {
            padding: 0 8px;
          }
          .master-receipt-footnote {
            min-height: 28px;
            padding: 5px 3px;
            font-size: 10px;
            line-height: 1.25;
          }
          .master-receipt-aside {
            width: 294px;
            flex: none;
            margin-left: 16px;
            padding-top: 138px;
            font-size: 12px;
          }
          .master-receipt-rates {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            text-align: center;
          }
          .master-receipt-rates th,
          .master-receipt-rates td {
            height: 23px;
            border: 1px solid #8a8a8a;
            padding: 2px 3px;
          }
          .master-receipt-rates thead th {
            background: #d9e1f2;
            font-weight: 700;
          }
          .master-receipt-rates .receipt-price {
            background: #fff2cc;
          }
          .master-receipt-rate-note {
            margin-top: 10px;
            line-height: 1.35;
          }
          @media print {
            @page {
              size: letter portrait;
              margin: 0.25in;
            }
            body * {
              visibility: hidden !important;
            }
            .print-container,
            .print-container * {
              visibility: visible !important;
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
            .master-receipt-scroll {
              overflow: visible;
              border: 0;
              padding: 0;
            }
            .master-receipt-paper {
              display: block;
              width: 100%;
              min-width: 0;
            }
            .master-receipt-main {
              width: 100%;
            }
            .master-receipt-brand {
              height: 84px;
              gap: 10px;
            }
            .master-receipt-logo {
              width: 78px;
              height: 78px;
            }
            .master-receipt-banner {
              width: calc(100% - 88px);
              height: 72px;
            }
            .master-receipt-date {
              height: 17px;
              font-size: 10px;
            }
            .master-receipt-table {
              font-size: 9px;
            }
            .master-receipt-table th {
              height: 30px;
              font-size: 9px;
            }
            .master-receipt-table td {
              height: 13px;
              padding: 0 3px;
            }
            .master-receipt-table tfoot td {
              height: 18px;
            }
            .master-receipt-signatures {
              height: 25px;
              font-size: 9px;
            }
            .master-receipt-footnote {
              min-height: 20px;
              font-size: 7px;
              padding: 3px 1px;
            }
            .master-receipt-aside {
              display: none;
            }
          }
        `}
      </style>

      <Card className="border-border shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Official Receipt Preview</CardTitle>
          <div className="no-print flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              disabled={receiptData.rows.length > MASTER_RECEIPT_ROW_LIMIT}
            >
              <Printer className="mr-2 h-4 w-4" />
              Print
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onExport}
              disabled={receiptData.rows.length > MASTER_RECEIPT_ROW_LIMIT}
            >
              <Download className="mr-2 h-4 w-4" />
              Export Excel
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {receiptData.rows.length > MASTER_RECEIPT_ROW_LIMIT && (
            <p className="no-print mb-3 text-sm text-destructive" role="alert">
              This worksheet has 45 numbered lines. Filter the orders to 45 or fewer line items
              before printing or exporting; the preview below shows the first 45.
            </p>
          )}
          <div className="print-container">
            <div className="master-receipt-scroll">
              <div className="master-receipt-paper">
                <section className="master-receipt-main" aria-label="Master receipt">
                  <header className="master-receipt-brand">
                    <img
                      className="master-receipt-logo"
                      src="/assets/master-receipt/logo.png"
                      alt="St. Anne College Lucena ICT seal"
                    />
                    <img
                      className="master-receipt-banner"
                      src="/assets/master-receipt/banner.png"
                      alt="St. Anne College Lucena, Inc. — Class Beyond Quezon"
                    />
                  </header>

                  <div className="master-receipt-date">
                    {formatMasterReceiptDate(dateFrom, dateTo)}
                  </div>

                  <table className="master-receipt-table">
                    <colgroup>
                      <col style={{ width: "6.86%" }} />
                      <col style={{ width: "22.55%" }} />
                      <col style={{ width: "8.82%" }} />
                      <col style={{ width: "15.69%" }} />
                      <col style={{ width: "10.78%" }} />
                      <col style={{ width: "10.78%" }} />
                      <col style={{ width: "11.76%" }} />
                      <col style={{ width: "12.76%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>
                          ITEM
                          <br />
                          NO.
                        </th>
                        <th>NAME</th>
                        <th>SIZE</th>
                        <th>TYPE</th>
                        <th>
                          QUANTITY
                          <br />
                          (pages)
                        </th>
                        <th>
                          RATE PER
                          <br />
                          PAGE
                        </th>
                        <th>TOTAL</th>
                        <th>
                          AMOUNT
                          <br />
                          DUE
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row) => (
                        <tr key={row.itemNo}>
                          <td className="receipt-center">{row.itemNo}</td>
                          <td>{row.name}</td>
                          <td
                            className={`receipt-center ${row.paperSize === "unknown" ? "receipt-warning" : ""}`}
                          >
                            {row.quantity > 0
                              ? PAPER_SIZE_LABELS[row.paperSize]?.split(" / ")[0]
                              : ""}
                          </td>
                          <td className="receipt-center">
                            {row.quantity > 0 ? PRINT_TYPE_LABELS[row.printType] : ""}
                          </td>
                          <td className="receipt-center">{row.quantity || ""}</td>
                          <td className="receipt-money">
                            {row.quantity > 0 ? formatCurrency(row.ratePerPage) : ""}
                          </td>
                          <td className="receipt-money">
                            {row.quantity > 0 ? formatCurrency(row.total) : ""}
                          </td>
                          <td className="receipt-money receipt-amount-due">
                            {row.amountDue > 0 ? formatCurrency(row.amountDue) : ""}
                          </td>
                        </tr>
                      ))}
                      {Array.from({ length: emptyRowCount }, (_, index) => (
                        <tr key={`empty-${visibleRows.length + index + 1}`}>
                          <td className="receipt-center">{visibleRows.length + index + 1}</td>
                          <td />
                          <td />
                          <td />
                          <td />
                          <td />
                          <td />
                          <td />
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4}>GRAND TOTAL</td>
                        <td className="receipt-center">{receiptData.totalQuantity || ""}</td>
                        <td />
                        <td className="receipt-money">{formatCurrency(receiptData.grandTotal)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>

                  <div className="master-receipt-signatures">
                    <span>ICT/MIS STAFF: __________________</span>
                    <span>CASHIER: __________________</span>
                  </div>
                  <div className="master-receipt-footnote">
                    TYPE: B&amp;W = black &amp; white &nbsp; • &nbsp; COLORED (S) = small, only a
                    little color (e.g. header only) &nbsp; • &nbsp; COLORED (L) = large / full color
                    &nbsp; • &nbsp; AMOUNT DUE = customer total (blank NAME = same customer as
                    above)
                  </div>
                </section>

                <aside className="master-receipt-aside" aria-label="Per-page rates">
                  <table className="master-receipt-rates">
                    <thead>
                      <tr>
                        <th colSpan={4}>RATE PER PAGE</th>
                      </tr>
                      <tr>
                        <th />
                        {MASTER_RECEIPT_PAPER_SIZES.map((size) => (
                          <th key={size}>{PAPER_SIZE_LABELS[size].split(" / ")[0]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {MASTER_RECEIPT_PRINT_TYPES.map((type) => (
                        <tr key={type}>
                          <th>{PRINT_TYPE_LABELS[type]}</th>
                          {MASTER_RECEIPT_PAPER_SIZES.map((size) => (
                            <td className="receipt-price" key={`${type}-${size}`}>
                              {receiptData.rateMatrix[type][size].toFixed(2)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="master-receipt-rate-note">
                    Yellow = price per page. Change it here if prices change (the receipt updates
                    automatically).
                  </p>
                  <p className="master-receipt-rate-note">
                    Red in SIZE/TYPE = quantity entered but no size/type selected yet.
                  </p>
                </aside>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
