import { db, type DbOrTx } from "@/db/client";
import { allQueries } from "@/db/parallel";
import { AppError } from "@/lib/errors";
import { getExpensesSummary } from "@/modules/expenses/infrastructure/queries";
import { listStock } from "@/modules/inventory/infrastructure/stock-query";
import { dayOf } from "@/modules/reporting/domain/date-range";
import { getRequestsDigest } from "@/modules/requests/infrastructure/queries";
import { getSetting } from "@/modules/settings/infrastructure/settings";
import type { DailySummaryData } from "../domain/daily-summary";
import { getCashSessionDetail } from "../infrastructure/queries";
import { getSessionSummary } from "./session-summary";

const TOP_TO_BUY = 8;
const TOP_REQUESTS = 5;

/**
 * Everything the owners' daily message needs for one cash session: its totals
 * (the stored closing when it is closed, live figures while open), the
 * expenses of its days, what to buy now and what customers asked for.
 */
export async function getDailySummaryData(sessionId: string, dbx: DbOrTx = db, opts: { warehouseId?: string } = {}): Promise<DailySummaryData> {
  const detail = await getCashSessionDetail(sessionId, dbx);
  if (!detail) throw new AppError("NOT_FOUND", "La sesión de caja no existe.");

  let totals: DailySummaryData["totals"];
  let methods: DailySummaryData["methods"];
  let balances: DailySummaryData["balances"];
  if (detail.status === "closed" && detail.closingSummary) {
    const cs = detail.closingSummary;
    totals = cs.totals;
    methods = cs.methods;
    balances = cs.balances;
  } else {
    const live = await getSessionSummary(sessionId, dbx);
    totals = live.totals;
    methods = live.methods;
    balances = live.balances.map((b) => {
      const stored = detail.balances.find((x) => x.currencyCode === b.currencyCode);
      return { ...b, counted: stored?.countedAmount ?? null, difference: stored?.difference ?? null, justification: stored?.justification ?? null };
    });
  }

  const until = detail.closedAt ?? new Date();
  const [company, expenses, buyNow, soon, requests] = await allQueries(dbx, [
    () => getSetting("company", dbx),
    () => getExpensesSummary({ from: dayOf(detail.openedAt), to: dayOf(until) }, dbx),
    () => listStock({ dbx, warehouseId: opts.warehouseId, status: "buy_now", pageSize: TOP_TO_BUY }),
    () => listStock({ dbx, warehouseId: opts.warehouseId, status: "soon", pageSize: 1 }),
    () => getRequestsDigest({ from: detail.openedAt, to: until }, { dbx, warehouseId: opts.warehouseId, top: TOP_REQUESTS }),
  ]);

  return {
    companyName: company.name,
    sessionNumber: detail.number,
    status: detail.status,
    openedAt: detail.openedAt,
    openedByName: detail.openedBy.name,
    closedAt: detail.closedAt,
    closedByName: detail.closedBy?.name ?? null,
    closingNotes: detail.closingNotes,
    totals: {
      salesCount: totals.salesCount,
      paymentsUsd: totals.paymentsUsd,
      refundsCount: totals.refundsCount,
      refundsUsd: totals.refundsUsd,
      netUsd: totals.netUsd,
    },
    methods: methods.map((m) => ({ name: m.name, currencyCode: m.currencyCode, amount: m.amount, amountUsd: m.amountUsd })),
    balances: balances.map((b) => ({
      currencyCode: b.currencyCode,
      expected: b.expected,
      counted: b.counted,
      difference: b.difference,
      justification: b.justification,
    })),
    // `movements` come newest first; the message reads better in the order they happened.
    movements: [...detail.movements].reverse().map((m) => ({ type: m.type, currencyCode: m.currencyCode, amount: m.amount, reason: m.reason })),
    expenses: { totalUsd: expenses.totalUsd, byCategory: expenses.byCategory.map((c) => ({ name: c.name, amountUsd: c.amountUsd })) },
    toBuy: {
      buyNow: buyNow.total,
      soon: soon.total,
      top: buyNow.rows.map((r) => ({ name: r.name, stock: r.quantity, unitDecimals: r.unitDecimals })),
    },
    requests: { total: requests.total, top: requests.top.map((r) => ({ label: r.label, times: r.times })) },
  };
}
