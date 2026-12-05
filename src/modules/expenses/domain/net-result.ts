import { D, roundTo, sum, type Num } from "@/lib/money";

/**
 * Net result of a period, pure math:
 *
 *   revenue (without tax) − cost of what was sold = gross margin
 *   gross margin − expenses                        = net profit
 */

export interface ExpenseLineInput {
  categoryId: string;
  name: string;
  count: number;
  amountUsd: Num;
}

export interface ExpenseLine {
  categoryId: string;
  name: string;
  count: number;
  amountUsd: string;
  /** Share of the total expenses, in percent. */
  share: number;
}

export interface NetResult {
  /** What customers paid, tax included. */
  salesTotal: string;
  /** Tax inside `salesTotal`. */
  tax: string;
  /** Revenue without tax. */
  revenue: string;
  cost: string;
  grossMargin: string;
  /** Gross margin over revenue, in percent; null without revenue. */
  grossMarginPct: number | null;
  expenses: ExpenseLine[];
  totalExpenses: string;
  netProfit: string;
  /** Net profit over revenue, in percent; null without revenue. */
  netMarginPct: number | null;
}

const pctOf = (part: Num, whole: Num): number | null => (D(whole).gt(0) ? roundTo(D(part).div(D(whole)).mul(100), 1).toNumber() : null);

export function computeNetResult(input: { salesTotal: Num; revenue: Num; cost: Num; expenses: ExpenseLineInput[] }): NetResult {
  const revenue = D(input.revenue);
  const cost = D(input.cost);
  const grossMargin = revenue.minus(cost);
  const totalExpenses = sum(input.expenses.map((e) => e.amountUsd));
  const netProfit = grossMargin.minus(totalExpenses);

  return {
    salesTotal: D(input.salesTotal).toFixed(4),
    tax: D(input.salesTotal).minus(revenue).toFixed(4),
    revenue: revenue.toFixed(4),
    cost: cost.toFixed(4),
    grossMargin: grossMargin.toFixed(4),
    grossMarginPct: pctOf(grossMargin, revenue),
    expenses: [...input.expenses]
      .sort((a, b) => D(b.amountUsd).cmp(D(a.amountUsd)))
      .map((e) => ({
        categoryId: e.categoryId,
        name: e.name,
        count: e.count,
        amountUsd: D(e.amountUsd).toFixed(4),
        share: pctOf(e.amountUsd, totalExpenses) ?? 0,
      })),
    totalExpenses: totalExpenses.toFixed(4),
    netProfit: netProfit.toFixed(4),
    netMarginPct: pctOf(netProfit, revenue),
  };
}
