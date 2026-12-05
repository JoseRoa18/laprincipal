import ExcelJS from "exceljs";
import { formatDate, formatDateTime } from "@/lib/format";
import { STOCK_STATUS_LABEL } from "@/components/app/stock-status-badge";
import type { RateSet } from "@/modules/currency/domain/conversion";
import { fromUsd } from "@/modules/currency/domain/conversion";
import type { ExpenseListRow, ExpensesSummary } from "@/modules/expenses/infrastructure/queries";
import { MOVEMENT_TYPE_LABEL } from "@/modules/inventory/infrastructure/labels";
import type { RequestsReport } from "@/modules/requests/infrastructure/queries";
import { describeRange, formatDay } from "../domain/date-range";
import type { AdjustmentsReport } from "./adjustments-report";
import type { InventoryValuation } from "./inventory-report";
import type { MarginReport } from "./margin-report";
import type { NetResultReport } from "./net-result-report";
import type { NoMovementReport } from "./no-movement-report";
import type { OwnersReport } from "./owners-report";
import type { SalesReport } from "./sales-report";
import type { VelocityRow } from "./velocity-report";

export type CellKind = "text" | "money" | "qty" | "int" | "pct";

export interface SheetColumn {
  header: string;
  key: string;
  kind?: CellKind;
  width?: number;
}

export interface Sheet {
  name: string;
  columns: SheetColumn[];
  /** Any plain objects; cells are read by `column.key`. */
  rows: ReadonlyArray<object>;
  /** Free text lines above the table (title, period). */
  notes?: string[];
}

const NUM_FMT: Record<CellKind, string | undefined> = {
  text: undefined,
  money: "#,##0.00",
  qty: "#,##0.###",
  int: "0",
  pct: '0.0" %"',
};

function cellValue(value: unknown, kind: CellKind): ExcelJS.CellValue {
  if (value === null || value === undefined) return null;
  if (kind === "text") return String(value);
  if (value instanceof Date) return formatDateTime(value);
  const n = Number(value);
  return Number.isFinite(n) ? n : String(value);
}

/** Excel sheet names: max 31 chars, none of []:*?/\ */
function safeSheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31);
}

export async function buildWorkbook(sheets: Sheet[]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "La Principal 2050";
  wb.created = new Date();

  for (const sheet of sheets) {
    const ws = wb.addWorksheet(safeSheetName(sheet.name));
    let rowIndex = 1;
    for (const note of sheet.notes ?? []) {
      const cell = ws.getCell(rowIndex, 1);
      cell.value = note;
      cell.font = { bold: rowIndex === 1, size: rowIndex === 1 ? 13 : 11 };
      rowIndex++;
    }
    if (sheet.notes?.length) rowIndex++;

    const headerRow = ws.getRow(rowIndex);
    sheet.columns.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = col.header;
      cell.font = { bold: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFEFEF" } };
      cell.border = { bottom: { style: "thin" } };
      ws.getColumn(i + 1).width = col.width ?? Math.max(12, Math.min(col.header.length + 4, 40));
    });
    headerRow.commit();
    rowIndex++;

    for (const row of sheet.rows) {
      const r = ws.getRow(rowIndex);
      const record = row as Record<string, unknown>;
      sheet.columns.forEach((col, i) => {
        const kind = col.kind ?? "text";
        const cell = r.getCell(i + 1);
        cell.value = cellValue(record[col.key], kind);
        const fmt = NUM_FMT[kind];
        if (fmt && typeof cell.value === "number") cell.numFmt = fmt;
      });
      r.commit();
      rowIndex++;
    }
    ws.views = [{ state: "frozen", ySplit: rowIndex - sheet.rows.length - 1 }];
  }

  // exceljs returns a Node Buffer; copy it into a standalone ArrayBuffer for the Response body.
  const bytes = new Uint8Array(await wb.xlsx.writeBuffer());
  return bytes.buffer as ArrayBuffer;
}

// --- Sheet builders per report --------------------------------------------

const money = (header: string, key: string): SheetColumn => ({ header, key, kind: "money", width: 14 });
const qty = (header: string, key: string): SheetColumn => ({ header, key, kind: "qty", width: 12 });
const int = (header: string, key: string): SheetColumn => ({ header, key, kind: "int", width: 10 });
const pct = (header: string, key: string): SheetColumn => ({ header, key, kind: "pct", width: 10 });
const text = (header: string, key: string, width = 28): SheetColumn => ({ header, key, kind: "text", width });

export function salesSheets(report: SalesReport): Sheet[] {
  const notes = ["Reporte de ventas", describeRange(report.range)];
  const t = report.totals;
  return [
    {
      name: "Resumen",
      notes,
      columns: [text("Indicador", "label", 32), { header: "Valor", key: "value", width: 16 }],
      rows: [
        { label: "Total vendido (USD)", value: Number(t.total) },
        { label: "Cantidad de ventas", value: t.count },
        { label: "Ticket promedio (USD)", value: Number(t.avgTicket) },
        { label: "Unidades vendidas", value: Number(t.units) },
        { label: "IVA (USD)", value: Number(t.tax) },
        { label: "Descuentos (USD)", value: Number(t.discount) },
        { label: "Ventas anuladas", value: report.voided.count },
        { label: "Monto anulado (USD)", value: Number(report.voided.total) },
        { label: "Devoluciones", value: report.returned.count },
        { label: "Monto devuelto (USD)", value: Number(report.returned.total) },
      ],
    },
    {
      name: "Por día",
      notes,
      columns: [text("Día", "day", 14), int("Ventas", "count"), money("Total USD", "total")],
      rows: report.byDay.map((r) => ({ day: formatDay(r.day), count: r.count, total: r.total })),
    },
    {
      name: "Por producto",
      notes,
      columns: [text("N.º de parte", "sku", 18), text("Producto", "name", 40), qty("Unidades", "units"), money("Ingresos USD", "revenue"), pct("% del total", "share")],
      rows: report.byProduct,
    },
    {
      name: "Por categoría",
      notes,
      columns: [text("Categoría", "name", 32), qty("Unidades", "units"), money("Ingresos USD", "revenue"), pct("% del total", "share")],
      rows: report.byCategory,
    },
    {
      name: "Por vendedor",
      notes,
      columns: [text("Vendedor", "name", 32), int("Ventas", "count"), money("Total USD", "total"), pct("% del total", "share")],
      rows: report.bySeller,
    },
    {
      name: "Por método de pago",
      notes,
      columns: [text("Método", "name", 28), text("Moneda", "currencyCode", 10), money("Monto en moneda", "amount"), money("Equivalente USD", "amountUsd"), int("Ventas", "count"), pct("% de pagos", "share")],
      rows: report.byMethod,
    },
    {
      name: "Por hora",
      notes,
      columns: [text("Hora", "hour", 10), int("Ventas", "count"), money("Total USD", "total")],
      rows: report.byHour.map((r) => ({ hour: `${String(r.hour).padStart(2, "0")}:00`, count: r.count, total: r.total })),
    },
  ];
}

export function inventorySheets(v: InventoryValuation, rates: RateSet): Sheet[] {
  const notes = ["Inventario valorizado a costo promedio", `Generado el ${formatDateTime(new Date())}`];
  const bs = (usd: string) => (rates.VES ? fromUsd(usd, "VES", rates).toNumber() : null);
  const cop = (usd: string) => (rates.COP ? fromUsd(usd, "COP", rates, 0).toNumber() : null);
  return [
    {
      name: "Resumen",
      notes,
      columns: [text("Indicador", "label", 32), { header: "Valor", key: "value", width: 18 }],
      rows: [
        { label: "Valor total a costo (USD)", value: Number(v.totalValue) },
        { label: "Valor total a costo (Bs)", value: bs(v.totalValue) },
        { label: "Valor total a costo (COP)", value: cop(v.totalValue) },
        { label: "Unidades en existencia", value: Number(v.totalQty) },
        { label: "Productos con existencia", value: v.withStock },
        { label: "Productos sin existencia", value: v.withoutStock },
      ],
    },
    {
      name: "Por categoría",
      notes,
      columns: [text("Categoría", "name", 32), int("Productos", "products"), qty("Unidades", "quantity"), money("Valor USD", "value"), pct("% del total", "share")],
      rows: v.byCategory,
    },
    {
      name: "Por producto",
      notes,
      columns: [
        text("N.º de parte", "sku", 18),
        text("Producto", "name", 40),
        text("Categoría", "category", 24),
        qty("Existencia", "quantity"),
        money("Costo prom. USD", "costAvg"),
        money("Valor USD", "value"),
      ],
      rows: v.rows,
    },
  ];
}

export function velocitySheets(rows: VelocityRow[], computedAt: Date | null): Sheet[] {
  return [
    {
      name: "Velocidad y reposición",
      notes: ["Velocidad de venta, cobertura y sugerencia de compra", computedAt ? `Calculado el ${formatDateTime(computedAt)}` : "Sin cálculo todavía"],
      columns: [
        text("N.º de parte", "sku", 18),
        text("Producto", "name", 40),
        text("Categoría", "category", 24),
        qty("Disponible", "available"),
        { header: "Velocidad/día", key: "velocity", kind: "qty", width: 14 },
        { header: "Velocidad 30 d", key: "velocity30", kind: "qty", width: 14 },
        { header: "Cobertura (días)", key: "daysOfCover", kind: "qty", width: 16 },
        text("ABC", "abcClass", 6),
        text("Estado", "statusLabel", 14),
        text("Modo", "modeLabel", 10),
        qty("Punto de reorden sugerido", "suggestedReorderPoint"),
        qty("Cantidad sugerida", "suggestedQty"),
        qty("Unidades 90 d", "units90"),
        text("Última venta", "lastSale", 18),
      ],
      rows: rows.map((r) => ({
        ...r,
        statusLabel: STOCK_STATUS_LABEL[r.status],
        modeLabel: r.mode === "auto" ? "Automático" : "Manual",
        lastSale: r.lastSaleAt ? formatDateTime(r.lastSaleAt) : "Nunca",
      })),
    },
  ];
}

export function marginSheets(report: MarginReport): Sheet[] {
  const notes = ["Margen bruto (ingresos sin IVA menos costo promedio al momento de la venta)", describeRange(report.range)];
  const cols = [qty("Unidades", "units"), money("Ingresos sin IVA", "revenue"), money("Costo USD", "cost"), money("Margen USD", "margin"), pct("Margen %", "marginPct")];
  return [
    {
      name: "Por producto",
      notes,
      columns: [text("Producto", "name", 40), text("N.º de parte", "detail", 18), ...cols],
      rows: [...report.byProduct, { ...report.totals, detail: "" }],
    },
    {
      name: "Por categoría",
      notes,
      columns: [text("Categoría", "name", 32), ...cols],
      rows: [...report.byCategory, report.totals],
    },
  ];
}

export function noMovementSheets(report: NoMovementReport): Sheet[] {
  return [
    {
      name: "Sin movimiento",
      notes: [`Productos con existencia y sin ventas en ${report.days} días`, `Generado el ${formatDateTime(new Date())}`],
      columns: [
        text("N.º de parte", "sku", 18),
        text("Producto", "name", 40),
        text("Categoría", "category", 24),
        qty("Existencia", "quantity"),
        money("Costo prom. USD", "costAvg"),
        money("Valor inmovilizado USD", "value"),
        text("Última venta", "lastSale", 18),
        text("Última entrada", "lastInbound", 18),
        int("Días sin vender", "idleDays"),
      ],
      rows: report.rows.map((r) => ({
        ...r,
        lastSale: r.lastSaleAt ? formatDateTime(r.lastSaleAt) : "Nunca",
        lastInbound: r.lastInboundAt ? formatDateTime(r.lastInboundAt) : "",
      })),
    },
  ];
}

export function adjustmentsSheets(report: AdjustmentsReport): Sheet[] {
  const notes = ["Ajustes y mermas (valorizados al costo de cada movimiento)", describeRange(report.range)];
  const cols = [
    int("Movimientos", "movements"),
    qty("Unidades salida", "unitsOut"),
    qty("Unidades entrada", "unitsIn"),
    money("Pérdida USD", "valueOut"),
    money("Sobrante USD", "valueIn"),
    money("Neto USD", "net"),
  ];
  return [
    {
      name: "Por motivo",
      notes,
      columns: [text("Motivo", "name", 28), ...cols],
      rows: [...report.byReason, report.totals],
    },
    {
      name: "Por producto",
      notes,
      columns: [text("Producto", "name", 40), text("N.º de parte", "detail", 18), ...cols],
      rows: [...report.byProduct, { ...report.totals, detail: "" }],
    },
    {
      name: "Movimientos",
      notes,
      columns: [
        text("Fecha", "date", 16),
        text("Producto", "productName", 36),
        text("N.º de parte", "sku", 16),
        text("Tipo", "typeLabel", 18),
        text("Motivo", "reasonName", 18),
        qty("Cantidad", "quantity"),
        money("Valor USD", "value"),
        text("Documento", "documentNumber", 12),
        text("Usuario", "userName", 18),
        text("Nota", "notes", 30),
      ],
      rows: report.movements.map((m) => ({ ...m, date: formatDateTime(m.createdAt), typeLabel: MOVEMENT_TYPE_LABEL[m.type] })),
    },
  ];
}

export function ownersSheets(report: OwnersReport): Sheet[] {
  const notes = ["Cuentas por dueño de la mercancía (el dueño es el que tiene el producto hoy)", describeRange(report.range)];
  return [
    {
      name: "Vendido por dueño",
      notes,
      columns: [
        text("Dueño", "name", 24),
        qty("Unidades", "units"),
        money("Vendido con IVA", "total"),
        money("IVA", "tax"),
        money("Vendido sin IVA", "revenue"),
        money("Costo USD", "cost"),
        money("Ganancia USD", "profit"),
        pct("Ganancia %", "profitPct"),
        pct("Parte de lo vendido %", "share"),
        qty("Unidades sin costo", "unitsWithoutCost"),
      ],
      rows: [...report.owners, report.totals],
    },
    {
      name: "Existencia por dueño",
      notes: ["Lo que le queda a cada dueño (existencia de hoy)", `Generado el ${formatDateTime(new Date())}`],
      columns: [
        text("Dueño", "name", 24),
        int("Productos", "stockProducts"),
        qty("Unidades", "stockUnits"),
        money("Valor al costo USD", "stockCost"),
        money("Valor a precio de venta USD", "stockPrice"),
        int("Productos sin costo", "stockWithoutCost"),
      ],
      rows: [...report.owners, report.totals],
    },
    {
      name: "Por producto",
      notes,
      columns: [
        text("Producto", "name", 40),
        text("N.º de parte", "sku", 18),
        text("Dueño", "ownerName", 20),
        qty("Unidades", "units"),
        money("Vendido con IVA", "total"),
        money("Vendido sin IVA", "revenue"),
        money("Costo USD", "cost"),
        money("Ganancia USD", "profit"),
      ],
      rows: report.products,
    },
  ];
}

export function netResultSheets(report: NetResultReport): Sheet[] {
  const notes = ["Ganancia neta (ingresos sin IVA, menos costo de lo vendido, menos gastos)", describeRange(report.range)];
  return [
    {
      name: "Ganancia neta",
      notes,
      columns: [text("Concepto", "label", 44), money("USD", "value"), pct("% de los ingresos", "pct")],
      rows: [
        { label: "Ventas del período (con IVA)", value: report.salesTotal },
        { label: "− IVA incluido en los precios", value: report.tax },
        { label: "Ingresos sin IVA", value: report.revenue },
        { label: "− Costo de lo vendido", value: report.cost },
        { label: "Margen bruto", value: report.grossMargin, pct: report.grossMarginPct },
        ...report.expenses.map((e) => ({ label: `− Gasto: ${e.name}`, value: e.amountUsd })),
        { label: "Total de gastos", value: report.totalExpenses },
        { label: "Ganancia neta", value: report.netProfit, pct: report.netMarginPct },
        { label: "No restado: ajustes de inventario del período, a costo", value: report.adjustmentsNet },
      ],
    },
    {
      name: "Gastos por tipo",
      notes,
      columns: [text("Tipo de gasto", "name", 36), int("Gastos", "count"), money("Monto USD", "amountUsd"), pct("% de los gastos", "share")],
      rows: [...report.expenses, { name: "Total", count: report.expenseCount, amountUsd: report.totalExpenses, share: report.expenses.length ? 100 : 0 }],
    },
  ];
}

export function expensesSheets(range: { from: string; to: string }, summary: ExpensesSummary, rows: ExpenseListRow[]): Sheet[] {
  const notes = ["Gastos del negocio (en dólares, con la tasa del día de cada gasto)", describeRange(range)];
  return [
    {
      name: "Por tipo",
      notes,
      columns: [text("Tipo de gasto", "name", 36), int("Gastos", "count"), money("Monto USD", "amountUsd"), pct("% del total", "share")],
      rows: [...summary.byCategory, { name: "Total", count: summary.count, amountUsd: summary.totalUsd, share: summary.count ? 100 : 0 }],
    },
    {
      name: "Detalle",
      notes,
      columns: [
        text("Fecha", "date", 12),
        text("Tipo de gasto", "categoryName", 30),
        text("Detalle", "description", 36),
        text("Moneda", "currencyCode", 8),
        money("Monto", "amount"),
        { header: "Tasa", key: "exchangeRate", kind: "qty", width: 12 },
        money("Monto USD", "amountUsd"),
        text("Pagado con", "paidWith", 18),
        text("Registró", "createdByName", 20),
      ],
      rows: rows.map((r) => ({ ...r, date: formatDay(r.expenseDate), paidWith: r.paidFromDrawer ? `Caja ${r.sessionNumber ?? ""}`.trim() : "Otro medio" })),
    },
  ];
}

export function requestsSheets(range: { from: string; to: string }, report: RequestsReport): Sheet[] {
  const notes = ["Lo que piden y no hay", describeRange(range)];
  return [
    {
      name: "Lo más pedido",
      notes,
      columns: [
        text("Repuesto", "label", 44),
        text("N.º de parte", "sku", 18),
        text("En el catálogo", "inCatalog", 14),
        int("Veces", "times"),
        qty("Unidades", "units"),
        text("Última vez", "last", 12),
        qty("Hay ahora", "stock"),
      ],
      rows: report.ranking.map((r) => ({ ...r, inCatalog: r.productId ? "Sí" : "No", last: formatDate(r.lastAt) })),
    },
    {
      name: "Anotaciones",
      notes,
      columns: [
        text("Fecha", "date", 16),
        text("Pidieron", "description", 44),
        text("N.º de parte", "sku", 18),
        qty("Cantidad", "quantity"),
        text("Nota", "notes", 36),
        text("Cliente", "customerName", 26),
        text("Teléfono", "customerPhone", 16),
        text("Anotó", "createdByName", 20),
      ],
      rows: report.recent.map((r) => ({ ...r, date: formatDateTime(r.createdAt) })),
    },
  ];
}
