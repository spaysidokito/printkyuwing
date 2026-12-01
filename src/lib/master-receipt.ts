import { format, parseISO } from "date-fns";
import {
  formatStudentIdentity,
  type AdminOrder,
  type PaperSize,
  type PrintType,
} from "@/lib/print-types";

export const MASTER_RECEIPT_ROW_LIMIT = 45;
export const MASTER_RECEIPT_PAPER_SIZES = ["short", "a4", "long"] as const;
export const MASTER_RECEIPT_PRINT_TYPES = ["bw", "color_s", "color_l"] as const;

export interface MasterReceiptRow {
  itemNo: number;
  name: string;
  paperSize: PaperSize;
  printType: PrintType;
  quantity: number;
  ratePerPage: number;
  total: number;
  amountDue: number;
}

export interface MasterReceiptData {
  rows: MasterReceiptRow[];
  grandTotal: number;
  totalQuantity: number;
  rateMatrix: MasterReceiptRateMatrix;
}

type ReceiptPricedPaperSize = Exclude<PaperSize, "unknown">;

export type MasterReceiptRateMatrix = Record<PrintType, Record<ReceiptPricedPaperSize, number>>;

const DEFAULT_RATE_MATRIX: MasterReceiptRateMatrix = {
  bw: { short: 2, a4: 2.5, long: 3 },
  color_s: { short: 3, a4: 3, long: 3 },
  color_l: { short: 5, a4: 6, long: 6 },
};

const PAPER_SIZE_CELLS: Record<PaperSize, string> = {
  short: "Short",
  a4: "A4",
  long: "Long",
  unknown: "Unknown",
};

const PRINT_TYPE_CELLS: Record<PrintType, string> = {
  bw: "B&W",
  color_s: "Colored (S)",
  color_l: "Colored (L)",
};

const PAPER_SIZE_COLUMNS: Record<Exclude<PaperSize, "unknown">, number> = {
  short: 11,
  a4: 12,
  long: 13,
};

const PRINT_TYPE_ROWS: Record<PrintType, number> = {
  bw: 9,
  color_s: 10,
  color_l: 11,
};

export function buildMasterReceiptData(orders: AdminOrder[]): MasterReceiptData {
  const rows: MasterReceiptRow[] = [];
  let grandTotal = 0;
  let totalQuantity = 0;

  for (const order of orders) {
    const groups = new Map<
      string,
      {
        paperSize: PaperSize;
        printType: PrintType;
        quantity: number;
        ratePerPage: number;
      }
    >();

    for (const file of order.files) {
      for (const page of file.pages) {
        const key = `${page.paperSize}:${page.printType}:${page.unitPriceSnapshot}`;
        const group = groups.get(key);
        if (group) {
          group.quantity += order.copies;
        } else {
          groups.set(key, {
            paperSize: page.paperSize,
            printType: page.printType,
            quantity: order.copies,
            ratePerPage: page.unitPriceSnapshot,
          });
        }
      }
    }

    let orderTotal = 0;
    let isFirstGroup = true;
    for (const group of groups.values()) {
      const total = group.quantity * group.ratePerPage;
      orderTotal += total;
      totalQuantity += group.quantity;
      rows.push({
        itemNo: rows.length + 1,
        name: isFirstGroup ? formatStudentIdentity(order) : "",
        ...group,
        total,
        amountDue: 0,
      });
      isFirstGroup = false;
    }

    const lastRow = rows[rows.length - 1];
    if (groups.size > 0 && lastRow) {
      lastRow.amountDue = orderTotal;
      grandTotal += orderTotal;
    }
  }

  const rateMatrix = buildMasterReceiptRateMatrix(rows);
  return { rows, grandTotal, totalQuantity, rateMatrix };
}

export function buildMasterReceiptRateMatrix(rows: MasterReceiptRow[]): MasterReceiptRateMatrix {
  const rateMatrix: MasterReceiptRateMatrix = {
    bw: { ...DEFAULT_RATE_MATRIX.bw },
    color_s: { ...DEFAULT_RATE_MATRIX.color_s },
    color_l: { ...DEFAULT_RATE_MATRIX.color_l },
  };
  const ratesBySize = new Map<PaperSize, Map<PrintType, Set<number>>>();

  for (const row of rows) {
    let ratesByType = ratesBySize.get(row.paperSize);
    if (!ratesByType) {
      ratesByType = new Map();
      ratesBySize.set(row.paperSize, ratesByType);
    }
    const rates = ratesByType.get(row.printType) ?? new Set<number>();
    rates.add(row.ratePerPage);
    ratesByType.set(row.printType, rates);
  }

  for (const [paperSize, ratesByType] of ratesBySize) {
    if (paperSize === "unknown") continue;
    for (const [printType, rates] of ratesByType) {
      if (rates.size !== 1) continue;
      const rate = rates.values().next().value;
      if (rate !== undefined) rateMatrix[printType][paperSize] = rate;
    }
  }

  return rateMatrix;
}

export function formatMasterReceiptDate(dateFrom: string, dateTo: string): string {
  const formatDate = (date: string) => (date ? format(parseISO(date), "M/d/yy") : "All dates");
  const from = formatDate(dateFrom);
  const to = formatDate(dateTo);
  return from === to ? `Date: ${from}` : `Date: ${from} - ${to}`;
}

function isRateUniqueForRows(rows: MasterReceiptRow[], row: MasterReceiptRow): boolean {
  if (row.paperSize === "unknown") return false;
  const rates = new Set(
    rows
      .filter(
        (candidate) =>
          candidate.paperSize === row.paperSize && candidate.printType === row.printType,
      )
      .map((candidate) => candidate.ratePerPage),
  );
  return rates.size === 1;
}

export async function downloadMasterReceiptWorkbook(
  orders: AdminOrder[],
  dateFrom: string,
  dateTo: string,
): Promise<void> {
  const data = buildMasterReceiptData(orders);
  if (data.rows.length > MASTER_RECEIPT_ROW_LIMIT) {
    throw new Error(
      `This receipt template has ${MASTER_RECEIPT_ROW_LIMIT} lines. Filter the orders to ${MASTER_RECEIPT_ROW_LIMIT} or fewer line items before exporting.`,
    );
  }

  const response = await fetch("/assets/master-receipt/template.xlsx");
  if (!response.ok) {
    throw new Error("Could not load the master receipt workbook template.");
  }

  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());

  const worksheet = workbook.getWorksheet("Printer Service Receipt");
  if (!worksheet) {
    throw new Error("The master receipt template is missing its receipt worksheet.");
  }

  worksheet.getCell("A6").value = formatMasterReceiptDate(dateFrom, dateTo);

  for (const printType of MASTER_RECEIPT_PRINT_TYPES) {
    for (const paperSize of MASTER_RECEIPT_PAPER_SIZES) {
      worksheet.getCell(PRINT_TYPE_ROWS[printType], PAPER_SIZE_COLUMNS[paperSize]).value =
        data.rateMatrix[printType][paperSize];
    }
  }

  data.rows.forEach((row, index) => {
    const worksheetRow = index + 8;
    worksheet.getCell(worksheetRow, 1).value = row.itemNo;
    worksheet.getCell(worksheetRow, 2).value = row.name || null;
    worksheet.getCell(worksheetRow, 3).value =
      row.paperSize === "unknown" ? null : PAPER_SIZE_CELLS[row.paperSize];
    worksheet.getCell(worksheetRow, 4).value = PRINT_TYPE_CELLS[row.printType];
    worksheet.getCell(worksheetRow, 5).value = row.quantity;

    if (!isRateUniqueForRows(data.rows, row)) {
      worksheet.getCell(worksheetRow, 6).value = row.ratePerPage;
    }
  });

  workbook.calcProperties.fullCalcOnLoad = true;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([new Uint8Array(buffer)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Print-Master-Receipt-${dateFrom || "all"}-to-${dateTo || "all"}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
