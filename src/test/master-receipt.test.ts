import { describe, expect, it } from "vitest";
import { buildMasterReceiptData, formatMasterReceiptDate } from "@/lib/master-receipt";
import type { AdminOrder } from "@/lib/print-types";

const order: AdminOrder = {
  id: "order-1",
  statusToken: "status-token",
  queueNumber: 1,
  queuePosition: 1,
  studentName: "Alex Student",
  studentId: "12345",
  section: "Grade 10",
  contact: null,
  copies: 2,
  notes: "",
  status: "done",
  isPaid: true,
  paidAt: null,
  totalAmount: 21,
  submittedAt: "2026-11-24T08:00:00.000Z",
  updatedAt: "2026-11-24T08:00:00.000Z",
  files: [
    {
      id: "file-1",
      orderId: "order-1",
      originalName: "document.pdf",
      copies: 2,
      storagePath: "orders/document.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 100,
      pageCount: 3,
      needsReview: false,
      deletedAt: null,
      createdAt: "2026-11-24T08:00:00.000Z",
      pages: [
        {
          id: "page-1",
          fileId: "file-1",
          pageNumber: 1,
          paperSize: "short",
          printType: "bw",
          colorPercent: 0,
          confidence: 1,
          unitPriceSnapshot: 2,
        },
        {
          id: "page-2",
          fileId: "file-1",
          pageNumber: 2,
          paperSize: "short",
          printType: "bw",
          colorPercent: 0,
          confidence: 1,
          unitPriceSnapshot: 2,
        },
        {
          id: "page-3",
          fileId: "file-1",
          pageNumber: 3,
          paperSize: "a4",
          printType: "color_l",
          colorPercent: 20,
          confidence: 1,
          unitPriceSnapshot: 6.5,
        },
      ],
    },
  ],
};

describe("master receipt", () => {
  it("groups matching page sizes and types using saved per-page prices", () => {
    const data = buildMasterReceiptData([order]);

    expect(data.rows).toHaveLength(2);
    expect(data.rows[0]).toMatchObject({
      itemNo: 1,
      name: "Alex Student · ID: 12345 · Grade 10",
      quantity: 4,
      ratePerPage: 2,
      total: 8,
      amountDue: 0,
    });
    expect(data.rows[1]).toMatchObject({
      itemNo: 2,
      name: "",
      quantity: 2,
      ratePerPage: 6.5,
      total: 13,
      amountDue: 21,
    });
    expect(data).toMatchObject({
      grandTotal: 21,
      totalQuantity: 6,
      rateMatrix: {
        bw: { short: 2, a4: 2.5, long: 3 },
        color_l: { short: 5, a4: 6.5, long: 6 },
      },
    });
  });

  it("formats a date range without shifting the selected calendar date", () => {
    expect(formatMasterReceiptDate("2026-11-24", "2026-11-24")).toBe("Date: 11/24/26");
    expect(formatMasterReceiptDate("2026-11-24", "2026-11-25")).toBe("Date: 11/24/26 - 11/25/26");
  });
});
