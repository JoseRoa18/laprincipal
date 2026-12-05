import type Decimal from "decimal.js";
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { allQueries } from "@/db/parallel";
import { merchandiseOwners, priceListItems, products, saleItems, sales, stockLevels } from "@/db/schema";
import { D, roundTo } from "@/lib/money";
import { getPriceListIds } from "@/modules/catalog/infrastructure/catalog-options";
import { dayEndExclusive, dayStart, type DateRange } from "../domain/date-range";
import { netLineBase, netLineCost, netLineTotal, netQty, resolveScope, SOLD_STATUSES, sumOf, type ScopeOptions } from "./common";

/** Key used for products that have no owner (query parameter and row key). */
export const NO_OWNER = "none";
export const NO_OWNER_LABEL = "Sin dueño";

export interface OwnerRow {
  /** null: products without an owner. */
  ownerId: string | null;
  name: string;
  // --- Sold in the period (returns discounted) ---
  units: string;
  /** What customers paid, tax included. */
  total: string;
  /** Tax inside `total`. */
  tax: string;
  /** Revenue without tax. */
  revenue: string;
  /** Cost of the units sold, at the average cost of each sale. */
  cost: string;
  /** revenue − cost: the same figure as the gross margin report. */
  profit: string;
  /** Profit over revenue, in percent; null without revenue. */
  profitPct: number | null;
  /** Share of everything sold in the period, in percent. */
  share: number;
  /** Units sold whose cost was 0 (never registered): their profit is overstated. */
  unitsWithoutCost: string;
  // --- What is left in stock today ---
  stockProducts: number;
  stockUnits: string;
  /** Stock valued at average cost. */
  stockCost: string;
  /** Stock valued at the public price (tax included). */
  stockPrice: string;
  /** Products in stock without a registered cost. */
  stockWithoutCost: number;
}

export interface OwnerProductRow {
  productId: string;
  sku: string;
  name: string;
  ownerId: string | null;
  ownerName: string;
  units: string;
  total: string;
  revenue: string;
  cost: string;
  profit: string;
}

export interface OwnersReport {
  range: DateRange;
  owners: OwnerRow[];
  totals: OwnerRow;
  /** Products sold in the period, best profit first (filtered by owner when asked). */
  products: OwnerProductRow[];
  /** Whether anything was sold in the period. */
  hasSales: boolean;
}

export interface OwnersReportOptions extends ScopeOptions {
  /** Owner id, or `NO_OWNER`, to filter the product detail. */
  owner?: string;
  /** Max rows of the product detail. */
  productLimit?: number;
}

interface SalesAgg {
  units: string;
  total: string;
  revenue: string;
  cost: string;
  unitsWithoutCost: string;
}

interface StockAgg {
  products: number;
  units: string;
  costValue: string;
  priceValue: string;
  withoutCost: number;
}

const NO_SALES: SalesAgg = { units: "0", total: "0", revenue: "0", cost: "0", unitsWithoutCost: "0" };
const NO_STOCK: StockAgg = { products: 0, units: "0", costValue: "0", priceValue: "0", withoutCost: 0 };

function toOwnerRow(ownerId: string | null, name: string, sold: SalesAgg, stock: StockAgg, grandTotal: Decimal): OwnerRow {
  const revenue = D(sold.revenue);
  const profit = revenue.minus(D(sold.cost));
  return {
    ownerId,
    name,
    units: D(sold.units).toFixed(3),
    total: D(sold.total).toFixed(4),
    tax: D(sold.total).minus(revenue).toFixed(4),
    revenue: revenue.toFixed(4),
    cost: D(sold.cost).toFixed(4),
    profit: profit.toFixed(4),
    profitPct: revenue.gt(0) ? roundTo(profit.div(revenue).mul(100), 1).toNumber() : null,
    share: grandTotal.gt(0) ? roundTo(D(sold.total).div(grandTotal).mul(100), 1).toNumber() : 0,
    unitsWithoutCost: D(sold.unitsWithoutCost).toFixed(3),
    stockProducts: stock.products,
    stockUnits: D(stock.units).toFixed(3),
    stockCost: D(stock.costValue).toFixed(4),
    stockPrice: D(stock.priceValue).toFixed(4),
    stockWithoutCost: stock.withoutCost,
  };
}

/**
 * Accounts per merchandise owner: what was sold of each one's products in the
 * period (with cost and profit) and what each one still has in stock.
 * The owner is the product's owner today: moving a product to another owner
 * moves its past sales with it.
 */
export async function getOwnersReport(range: DateRange, opts: OwnersReportOptions = {}): Promise<OwnersReport> {
  const { dbx, warehouseId, tz } = await resolveScope(opts);
  const { publicId } = await getPriceListIds(dbx);

  const inRange = and(
    eq(sales.warehouseId, warehouseId),
    inArray(sales.status, [...SOLD_STATUSES]),
    gte(sales.saleDate, dayStart(range.from, tz)),
    lt(sales.saleDate, dayEndExclusive(range.to, tz)),
  );
  const ownerFilter = opts.owner === NO_OWNER ? isNull(products.ownerId) : opts.owner ? eq(products.ownerId, opts.owner) : undefined;
  const ownerLabel = sql<string>`coalesce(${merchandiseOwners.name}, 'Sin dueño')`;
  const stockJoin = and(eq(stockLevels.productId, products.id), eq(stockLevels.warehouseId, warehouseId));
  const priceJoin = and(eq(priceListItems.productId, products.id), eq(priceListItems.priceListId, publicId));
  const profitOrder = sql`sum(${netLineBase}) - sum(${netLineCost})`;

  const [ownerRows, soldRows, stockRows, productRows] = await allQueries(dbx, [
    () =>
      dbx
        .select({ id: merchandiseOwners.id, name: merchandiseOwners.name, isActive: merchandiseOwners.isActive })
        .from(merchandiseOwners)
        .orderBy(asc(merchandiseOwners.sortOrder), asc(merchandiseOwners.name)),
    () =>
      dbx
        .select({
          ownerId: products.ownerId,
          units: sumOf(netQty),
          total: sumOf(netLineTotal),
          revenue: sumOf(netLineBase),
          cost: sumOf(netLineCost),
          unitsWithoutCost: sumOf(sql`case when ${saleItems.unitCostUsd} = 0 then ${netQty} else 0 end`),
        })
        .from(saleItems)
        .innerJoin(sales, eq(sales.id, saleItems.saleId))
        .innerJoin(products, eq(products.id, saleItems.productId))
        .where(inRange)
        .groupBy(products.ownerId),
    () =>
      dbx
        .select({
          ownerId: products.ownerId,
          products: count(),
          units: sumOf(stockLevels.quantity),
          costValue: sumOf(sql`${stockLevels.quantity} * ${products.costAvgUsd}`),
          priceValue: sumOf(sql`${stockLevels.quantity} * coalesce(${priceListItems.priceUsd}, 0)`),
          withoutCost: sql<number>`(count(*) filter (where ${products.costAvgUsd} = 0))::int`,
        })
        .from(products)
        .innerJoin(stockLevels, stockJoin)
        .leftJoin(priceListItems, priceJoin)
        .where(and(isNull(products.deletedAt), eq(products.isActive, true), sql`${stockLevels.quantity} > 0`))
        .groupBy(products.ownerId),
    () =>
      dbx
        .select({
          productId: saleItems.productId,
          sku: products.sku,
          name: products.name,
          ownerId: products.ownerId,
          ownerName: ownerLabel,
          units: sumOf(netQty),
          total: sumOf(netLineTotal),
          revenue: sumOf(netLineBase),
          cost: sumOf(netLineCost),
        })
        .from(saleItems)
        .innerJoin(sales, eq(sales.id, saleItems.saleId))
        .innerJoin(products, eq(products.id, saleItems.productId))
        .leftJoin(merchandiseOwners, eq(merchandiseOwners.id, products.ownerId))
        .where(and(inRange, ownerFilter))
        .groupBy(saleItems.productId, products.sku, products.name, products.ownerId, ownerLabel)
        .orderBy(desc(profitOrder), asc(products.name))
        .limit(opts.productLimit ?? 100_000),
  ]);

  const soldBy = new Map(soldRows.map((r) => [r.ownerId ?? NO_OWNER, r]));
  const stockBy = new Map(stockRows.map((r) => [r.ownerId ?? NO_OWNER, r]));
  const grandTotal = soldRows.reduce((acc, r) => acc.plus(D(r.total)), D(0));
  const hasData = (key: string) => soldBy.has(key) || stockBy.has(key);

  const owners: OwnerRow[] = ownerRows
    // An owner switched off still shows while there is something of theirs to account for.
    .filter((o) => o.isActive || hasData(o.id))
    .map((o) => toOwnerRow(o.id, o.name, soldBy.get(o.id) ?? NO_SALES, stockBy.get(o.id) ?? NO_STOCK, grandTotal));
  if (hasData(NO_OWNER)) owners.push(toOwnerRow(null, NO_OWNER_LABEL, soldBy.get(NO_OWNER) ?? NO_SALES, stockBy.get(NO_OWNER) ?? NO_STOCK, grandTotal));

  const add = (pick: (r: OwnerRow) => string) => owners.reduce((acc, r) => acc.plus(D(pick(r))), D(0)).toFixed(4);
  const totals = toOwnerRow(
    null,
    "Total",
    {
      units: add((r) => r.units),
      total: add((r) => r.total),
      revenue: add((r) => r.revenue),
      cost: add((r) => r.cost),
      unitsWithoutCost: add((r) => r.unitsWithoutCost),
    },
    {
      products: owners.reduce((acc, r) => acc + r.stockProducts, 0),
      units: add((r) => r.stockUnits),
      costValue: add((r) => r.stockCost),
      priceValue: add((r) => r.stockPrice),
      withoutCost: owners.reduce((acc, r) => acc + r.stockWithoutCost, 0),
    },
    grandTotal,
  );

  return {
    range,
    owners,
    totals,
    products: productRows.map((r) => ({
      ...r,
      units: D(r.units).toFixed(3),
      total: D(r.total).toFixed(4),
      revenue: D(r.revenue).toFixed(4),
      cost: D(r.cost).toFixed(4),
      profit: D(r.revenue).minus(D(r.cost)).toFixed(4),
    })),
    hasSales: soldRows.length > 0,
  };
}
