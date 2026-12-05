import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { allQueries } from "@/db/parallel";
import { saleItems, sales } from "@/db/schema";
import { computeNetResult, type NetResult } from "@/modules/expenses/domain/net-result";
import { getExpensesSummary } from "@/modules/expenses/infrastructure/queries";
import { dayEndExclusive, dayStart, type DateRange } from "../domain/date-range";
import { getAdjustmentsReport } from "./adjustments-report";
import { netLineBase, netLineCost, netLineTotal, resolveScope, SOLD_STATUSES, sumOf, type ScopeOptions } from "./common";

export interface NetResultReport extends NetResult {
  range: DateRange;
  /** Number of expenses registered in the period. */
  expenseCount: number;
  /**
   * Stock adjustments of the period at cost (negative: a net loss). Shown as
   * a note, not subtracted: it also carries count corrections and stock
   * loaded by hand, which are not losses of the period.
   */
  adjustmentsNet: string;
}

/**
 * Net profit of a period: revenue without tax, minus the cost of what was
 * sold (the same figures as the gross margin report), minus the expenses.
 * Sales belong to the warehouse; expenses belong to the whole business.
 */
export async function getNetResultReport(range: DateRange, opts: ScopeOptions = {}): Promise<NetResultReport> {
  const { dbx, warehouseId, tz } = await resolveScope(opts);
  const inRange = and(
    eq(sales.warehouseId, warehouseId),
    inArray(sales.status, [...SOLD_STATUSES]),
    gte(sales.saleDate, dayStart(range.from, tz)),
    lt(sales.saleDate, dayEndExclusive(range.to, tz)),
  );

  const [[totals], expenses, adjustments] = await allQueries(dbx, [
    () =>
      dbx
        .select({ salesTotal: sumOf(netLineTotal), revenue: sumOf(netLineBase), cost: sumOf(netLineCost) })
        .from(saleItems)
        .innerJoin(sales, eq(sales.id, saleItems.saleId))
        .where(inRange),
    () => getExpensesSummary(range, dbx),
    () => getAdjustmentsReport(range, { db: dbx, warehouseId, tz, movementLimit: 1 }),
  ]);

  const result = computeNetResult({
    salesTotal: totals?.salesTotal ?? 0,
    revenue: totals?.revenue ?? 0,
    cost: totals?.cost ?? 0,
    expenses: expenses.byCategory,
  });

  return { ...result, range, expenseCount: expenses.count, adjustmentsNet: adjustments.totals.net };
}
