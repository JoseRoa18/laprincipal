import { and, asc, count, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db, type DbOrTx } from "@/db/client";
import { allQueries } from "@/db/parallel";
import { cashMovements, cashSessions, expenseCategories, expenses, users } from "@/db/schema";
import { D, roundTo } from "@/lib/money";
import { sumOf } from "@/modules/reporting/infrastructure/common";

export interface ExpenseCategoryOption {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export async function listExpenseCategories(opts: { activeOnly?: boolean } = {}, dbx: DbOrTx = db): Promise<ExpenseCategoryOption[]> {
  return dbx
    .select({ id: expenseCategories.id, name: expenseCategories.name, sortOrder: expenseCategories.sortOrder, isActive: expenseCategories.isActive })
    .from(expenseCategories)
    .where(opts.activeOnly ? eq(expenseCategories.isActive, true) : undefined)
    .orderBy(asc(expenseCategories.sortOrder), asc(expenseCategories.name));
}

export interface ExpenseListRow {
  id: string;
  /** Business day, yyyy-MM-dd. */
  expenseDate: string;
  categoryId: string;
  categoryName: string;
  description: string | null;
  currencyCode: string;
  amount: string;
  exchangeRate: string;
  amountUsd: string;
  /** Number of the cash session that paid it; null when paid another way. */
  sessionNumber: string | null;
  paidFromDrawer: boolean;
  createdByName: string;
  createdAt: Date;
}

export interface ExpenseCategoryTotal {
  categoryId: string;
  name: string;
  count: number;
  amountUsd: string;
  /** Share of the period's expenses, in percent. */
  share: number;
}

export interface ExpensesSummary {
  totalUsd: string;
  /** Part of the total that left the cash drawer. */
  drawerUsd: string;
  count: number;
  byCategory: ExpenseCategoryTotal[];
}

interface Period {
  from: string;
  to: string;
}

/** Expenses that count: inside the period (business days, inclusive) and not deleted. */
function inPeriod(range: Period, categoryId?: string) {
  return and(
    isNull(expenses.deletedAt),
    gte(expenses.expenseDate, range.from),
    lte(expenses.expenseDate, range.to),
    categoryId ? eq(expenses.categoryId, categoryId) : undefined,
  );
}

export async function getExpensesSummary(range: Period, dbx: DbOrTx = db): Promise<ExpensesSummary> {
  const rows = await dbx
    .select({
      categoryId: expenses.categoryId,
      name: expenseCategories.name,
      count: count(),
      amountUsd: sumOf(expenses.amountUsd),
      drawerUsd: sumOf(sql`case when ${expenses.cashMovementId} is not null then ${expenses.amountUsd} else 0 end`),
    })
    .from(expenses)
    .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .where(inPeriod(range))
    .groupBy(expenses.categoryId, expenseCategories.name)
    .orderBy(desc(sumOf(expenses.amountUsd)), asc(expenseCategories.name));

  const total = rows.reduce((acc, r) => acc.plus(D(r.amountUsd)), D(0));
  return {
    totalUsd: total.toFixed(4),
    drawerUsd: rows.reduce((acc, r) => acc.plus(D(r.drawerUsd)), D(0)).toFixed(4),
    count: rows.reduce((acc, r) => acc + r.count, 0),
    byCategory: rows.map((r) => ({
      categoryId: r.categoryId,
      name: r.name,
      count: r.count,
      amountUsd: D(r.amountUsd).toFixed(4),
      share: total.gt(0) ? roundTo(D(r.amountUsd).div(total).mul(100), 1).toNumber() : 0,
    })),
  };
}

export async function listExpenses(
  range: Period,
  opts: { categoryId?: string; limit?: number; dbx?: DbOrTx } = {},
): Promise<{ rows: ExpenseListRow[]; total: number }> {
  const dbx = opts.dbx ?? db;
  const where = inPeriod(range, opts.categoryId);
  const [rows, [totals]] = await allQueries(dbx, [
    () =>
      dbx
        .select({
          id: expenses.id,
          expenseDate: expenses.expenseDate,
          categoryId: expenses.categoryId,
          categoryName: expenseCategories.name,
          description: expenses.description,
          currencyCode: expenses.currencyCode,
          amount: expenses.amount,
          exchangeRate: expenses.exchangeRate,
          amountUsd: expenses.amountUsd,
          cashMovementId: expenses.cashMovementId,
          sessionNumber: cashSessions.number,
          createdByName: users.name,
          createdAt: expenses.createdAt,
        })
        .from(expenses)
        .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
        .innerJoin(users, eq(users.id, expenses.createdBy))
        .leftJoin(cashMovements, eq(cashMovements.id, expenses.cashMovementId))
        .leftJoin(cashSessions, eq(cashSessions.id, cashMovements.sessionId))
        .where(where)
        .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
        .limit(opts.limit ?? 500),
    () => dbx.select({ total: count() }).from(expenses).where(where),
  ]);

  return {
    total: totals?.total ?? 0,
    rows: rows.map(({ cashMovementId, ...r }) => ({ ...r, paidFromDrawer: cashMovementId !== null })),
  };
}
