import { and, asc, count, desc, eq, gte, lt, max, sql, type SQL } from "drizzle-orm";
import { db, type DbOrTx } from "@/db/client";
import { allQueries } from "@/db/parallel";
import { customers, productRequests, products, stockLevels, units, users } from "@/db/schema";
import { DEFAULT_TZ } from "@/lib/format";
import { D } from "@/lib/money";
import { getDefaultLocation } from "@/modules/core/application/context";
import { dayEndExclusive, dayStart } from "@/modules/reporting/domain/date-range";
import { sumOf } from "@/modules/reporting/infrastructure/common";

/** One thing customers asked for: a product of the catalog, or a description typed by hand. */
export interface RequestRankRow {
  /** Product id, or the normalized description. */
  key: string;
  /** Set when it is a product of the catalog (it was out of stock). */
  productId: string | null;
  label: string;
  sku: string | null;
  /** How many times it was asked for. */
  times: number;
  /** Units asked for in total. */
  units: string;
  lastAt: Date;
  /** Stock right now; null when it is not in the catalog. */
  stock: string | null;
  unitDecimals: number;
}

export interface RequestListRow {
  id: string;
  createdAt: Date;
  description: string;
  quantity: string;
  notes: string | null;
  productId: string | null;
  sku: string | null;
  customerName: string | null;
  customerPhone: string | null;
  createdByName: string;
}

export interface RequestsReport {
  /** Notes taken in the period. */
  total: number;
  /** Different things asked for. */
  items: number;
  /** Different things that are not in the catalog. */
  notInCatalog: number;
  /** Different catalog products that were out of stock. */
  outOfStock: number;
  ranking: RequestRankRow[];
  recent: RequestListRow[];
}

interface QueryOptions {
  dbx?: DbOrTx;
  warehouseId?: string;
  tz?: string;
  /** Max rows of the ranking. */
  rankLimit?: number;
  /** Max rows of the list of notes. */
  recentLimit?: number;
}

async function rankRequests(dbx: DbOrTx, warehouseId: string, where: SQL | undefined, limit: number): Promise<RequestRankRow[]> {
  // Same product, or same words: counted together.
  const keyExpr = sql<string>`coalesce(${productRequests.productId}::text, ${productRequests.matchKey})`;
  const rows = await dbx
    .select({
      key: keyExpr,
      productId: productRequests.productId,
      // Catalog name when there is one; otherwise the way it was last written.
      label: sql<string>`coalesce(max(${products.name}), (array_agg(${productRequests.description} order by ${productRequests.createdAt} desc))[1])`,
      sku: sql<string | null>`max(${products.sku})`,
      times: count(),
      units: sumOf(productRequests.quantity),
      lastAt: max(productRequests.createdAt),
      stock: sql<string | null>`max(${stockLevels.quantity})`,
      unitDecimals: sql<number>`coalesce(max(${units.decimals}), 0)::int`,
    })
    .from(productRequests)
    .leftJoin(products, eq(products.id, productRequests.productId))
    .leftJoin(units, eq(units.id, products.unitId))
    .leftJoin(stockLevels, and(eq(stockLevels.productId, productRequests.productId), eq(stockLevels.warehouseId, warehouseId)))
    .where(where)
    .groupBy(keyExpr, productRequests.productId)
    .orderBy(desc(count()), desc(sumOf(productRequests.quantity)), desc(max(productRequests.createdAt)))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    units: D(r.units).toFixed(3),
    lastAt: r.lastAt ?? new Date(0),
    // In the catalog but without a stock row: nothing on the shelf.
    stock: r.productId ? D(r.stock ?? 0).toFixed(3) : null,
  }));
}

/** What customers asked for and the store did not have, in a period of business days. */
export async function getRequestsReport(range: { from: string; to: string }, opts: QueryOptions = {}): Promise<RequestsReport> {
  const dbx = opts.dbx ?? db;
  const tz = opts.tz ?? DEFAULT_TZ;
  const warehouseId = opts.warehouseId ?? (await getDefaultLocation(dbx)).warehouseId;
  const where = and(gte(productRequests.createdAt, dayStart(range.from, tz)), lt(productRequests.createdAt, dayEndExclusive(range.to, tz)));

  const [ranking, recent, [totals]] = await allQueries(dbx, [
    () => rankRequests(dbx, warehouseId, where, opts.rankLimit ?? 500),
    () =>
      dbx
        .select({
          id: productRequests.id,
          createdAt: productRequests.createdAt,
          description: productRequests.description,
          quantity: productRequests.quantity,
          notes: productRequests.notes,
          productId: productRequests.productId,
          sku: products.sku,
          customerName: customers.name,
          customerPhone: customers.phone,
          createdByName: users.name,
        })
        .from(productRequests)
        .innerJoin(users, eq(users.id, productRequests.createdBy))
        .leftJoin(products, eq(products.id, productRequests.productId))
        .leftJoin(customers, eq(customers.id, productRequests.customerId))
        .where(where)
        .orderBy(desc(productRequests.createdAt), asc(productRequests.id))
        .limit(opts.recentLimit ?? 300),
    () => dbx.select({ total: count() }).from(productRequests).where(where),
  ]);

  return {
    total: totals?.total ?? 0,
    items: ranking.length,
    notInCatalog: ranking.filter((r) => r.productId === null).length,
    outOfStock: ranking.filter((r) => r.productId !== null).length,
    ranking,
    recent,
  };
}

/** Short version for the daily summary: how many notes between two instants and the most asked. */
export async function getRequestsDigest(
  period: { from: Date; to: Date },
  opts: { dbx?: DbOrTx; warehouseId?: string; top?: number } = {},
): Promise<{ total: number; top: Array<{ label: string; times: number; units: string }> }> {
  const dbx = opts.dbx ?? db;
  const warehouseId = opts.warehouseId ?? (await getDefaultLocation(dbx)).warehouseId;
  const where = and(gte(productRequests.createdAt, period.from), lt(productRequests.createdAt, period.to));
  const [top, [totals]] = await allQueries(dbx, [
    () => rankRequests(dbx, warehouseId, where, opts.top ?? 5),
    () => dbx.select({ total: count() }).from(productRequests).where(where),
  ]);
  return { total: totals?.total ?? 0, top: top.map((r) => ({ label: r.label, times: r.times, units: r.units })) };
}
