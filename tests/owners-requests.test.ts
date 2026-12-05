import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { businessDate } from "@/lib/format";
import { getMarginReport } from "@/modules/reporting/infrastructure/margin-report";
import { getOwnersReport, NO_OWNER } from "@/modules/reporting/infrastructure/owners-report";
import { deleteProductRequest, recordProductRequest } from "@/modules/requests/application/requests";
import { requestMatchKey } from "@/modules/requests/domain/forms";
import { getRequestsDigest, getRequestsReport } from "@/modules/requests/infrastructure/queries";
import { createTestDb, uid, type TestDb } from "./db";
import { createTestUser, ensureBaseData } from "./fixtures";

const SKIP = Boolean(process.env.SKIP_DB_TESTS);

/**
 * Accounts per merchandise owner and the "asked for and not there" list.
 * Fixtures live in an inactive warehouse and on a day of 2019 that no other
 * test file uses.
 */
describe.skipIf(SKIP)("accounts per owner and product requests", () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let admin: typeof s.users.$inferSelect;
  let seller: typeof s.users.$inferSelect;
  const DAY = "2019-04-10";
  const period = { from: DAY, to: DAY, preset: "custom" as const };
  const ids = {
    branch: "",
    warehouse: "",
    unit: "",
    tax: "",
    priceList: "",
    teo: "",
    juan: "",
    idle: "",
    compressor: "",
    thermostat: "",
    relay: "",
    orphan: "",
    customer: "",
    sales: [] as string[],
  };

  async function sell(productId: string, quantity: string, lineTotal: string, tax: string, unitCost: string, returnedQty = "0") {
    const [sale] = await db
      .insert(s.sales)
      .values({
        number: uid("V"),
        branchId: ids.branch,
        warehouseId: ids.warehouse,
        sellerId: seller.id,
        priceListId: ids.priceList,
        status: "completed",
        saleDate: new Date(`${DAY}T15:00:00Z`),
        totalUsd: lineTotal,
        paidUsd: lineTotal,
        createdBy: seller.id,
      })
      .returning();
    ids.sales.push(sale.id);
    await db.insert(s.saleItems).values({
      saleId: sale.id,
      productId,
      description: "línea de prueba",
      quantity,
      unitPriceUsd: "0",
      unitCostUsd: unitCost,
      taxRate: "0.1600",
      taxUsd: tax,
      lineTotalUsd: lineTotal,
      returnedQty,
    });
  }

  beforeAll(async () => {
    ({ db, close } = createTestDb());
    await ensureBaseData(db);
    admin = await createTestUser(db, "admin");
    seller = await createTestUser(db, "seller");

    const [branch] = await db.insert(s.branches).values({ name: "Sucursal dueños", code: uid("BR") }).returning();
    const [warehouse] = await db.insert(s.warehouses).values({ branchId: branch.id, name: "Almacén dueños", code: uid("WH"), isActive: false }).returning();
    const [unit] = await db.insert(s.units).values({ name: uid("Unidad"), symbol: "u", decimals: 0 }).returning();
    const [tax] = await db.insert(s.taxes).values({ name: uid("IVA"), rate: "0.1600" }).returning();
    const [priceList] = await db.select({ id: s.priceLists.id }).from(s.priceLists).where(eq(s.priceLists.code, "PUBLIC"));
    const [teo, juan, idle] = await db
      .insert(s.merchandiseOwners)
      .values([
        { name: uid("Teo"), sortOrder: 9001 },
        { name: uid("Juan"), sortOrder: 9002 },
        { name: uid("Nadie"), sortOrder: 9003 },
      ])
      .returning();

    const product = (name: string, ownerId: string | null, cost: string) => ({ sku: uid("SKU"), name, unitId: unit.id, taxId: tax.id, ownerId, costAvgUsd: cost });
    const [compressor, thermostat, relay, orphan] = await db
      .insert(s.products)
      .values([
        product("Compresor de Teo", teo.id, "30.0000"),
        product("Termostato de Teo", teo.id, "5.0000"),
        product("Relé de Juan", juan.id, "0.0000"),
        product("Filtro sin dueño", null, "2.0000"),
      ])
      .returning();

    Object.assign(ids, {
      branch: branch.id,
      warehouse: warehouse.id,
      unit: unit.id,
      tax: tax.id,
      priceList: priceList.id,
      teo: teo.id,
      juan: juan.id,
      idle: idle.id,
      compressor: compressor.id,
      thermostat: thermostat.id,
      relay: relay.id,
      orphan: orphan.id,
    });

    // What is left today: Teo 3 compressors and no thermostats, Juan 10 relays (no cost), 4 filters of nobody.
    await db.insert(s.stockLevels).values([
      { productId: compressor.id, warehouseId: warehouse.id, quantity: "3.000" },
      { productId: thermostat.id, warehouseId: warehouse.id, quantity: "0.000" },
      { productId: relay.id, warehouseId: warehouse.id, quantity: "10.000" },
      { productId: orphan.id, warehouseId: warehouse.id, quantity: "4.000" },
    ]);
    await db.insert(s.priceListItems).values([
      { priceListId: priceList.id, productId: compressor.id, priceUsd: "58.0000" },
      { priceListId: priceList.id, productId: relay.id, priceUsd: "3.0000" },
    ]);

    // Sold that day (tax of 16 % inside the totals):
    await sell(compressor.id, "2.000", "116.0000", "16.0000", "30.0000"); // Teo: 100 without tax, cost 60
    await sell(thermostat.id, "4.000", "46.4000", "6.4000", "5.0000", "1.000"); // Teo: one returned → 3 units, 30 without tax, cost 15
    await sell(relay.id, "5.000", "17.4000", "2.4000", "0.0000"); // Juan: 15 without tax, no cost registered
    await sell(orphan.id, "1.000", "5.8000", "0.8000", "2.0000"); // nobody: 5 without tax, cost 2

    const [customer] = await db.insert(s.customers).values({ name: "Cliente que pide", phone: "0414-1234567" }).returning();
    ids.customer = customer.id;
  });

  afterAll(async () => {
    await db.delete(s.productRequests).where(inArray(s.productRequests.createdBy, [admin.id, seller.id]));
    if (ids.sales.length) await db.delete(s.sales).where(inArray(s.sales.id, ids.sales));
    const productIds = [ids.compressor, ids.thermostat, ids.relay, ids.orphan].filter(Boolean);
    if (productIds.length) {
      await db.delete(s.stockLevels).where(inArray(s.stockLevels.productId, productIds));
      await db.delete(s.priceListItems).where(inArray(s.priceListItems.productId, productIds));
      // Soft-deleted, never removed: another test file may be writing statistics for every
      // active product right now, and a product that vanishes mid-way breaks its foreign key.
      // Their unit and tax stay with them.
      await db.update(s.products).set({ ownerId: null, isActive: false, deletedAt: new Date() }).where(inArray(s.products.id, productIds));
    }
    await db.delete(s.merchandiseOwners).where(inArray(s.merchandiseOwners.id, [ids.teo, ids.juan, ids.idle].filter(Boolean)));
    if (ids.customer) await db.delete(s.customers).where(eq(s.customers.id, ids.customer));
    if (ids.warehouse) await db.delete(s.warehouses).where(eq(s.warehouses.id, ids.warehouse));
    if (ids.branch) await db.delete(s.branches).where(eq(s.branches.id, ids.branch));
    await close();
  });

  it("gives each owner what was sold of their merchandise, its cost and its profit", async () => {
    const report = await getOwnersReport(period, { db, warehouseId: ids.warehouse });
    const of = (ownerId: string | null) => report.owners.find((o) => o.ownerId === ownerId)!;

    expect(of(ids.teo)).toMatchObject({
      units: "5.000",
      total: "150.8000", // 116 + 46.40 × 3/4
      tax: "20.8000",
      revenue: "130.0000",
      cost: "75.0000",
      profit: "55.0000",
      profitPct: 42.3,
      unitsWithoutCost: "0.000",
    });
    // Sold without a registered cost: everything looks like profit, and the report says so.
    expect(of(ids.juan)).toMatchObject({ units: "5.000", total: "17.4000", revenue: "15.0000", cost: "0.0000", profit: "15.0000", profitPct: 100, unitsWithoutCost: "5.000" });
    expect(of(null)).toMatchObject({ name: "Sin dueño", units: "1.000", total: "5.8000", revenue: "5.0000", cost: "2.0000", profit: "3.0000" });
    // An active owner with nothing sold and nothing in stock still appears, at zero.
    expect(of(ids.idle)).toMatchObject({ units: "0.000", total: "0.0000", profit: "0.0000", profitPct: null, share: 0, stockProducts: 0 });

    expect(report.hasSales).toBe(true);
    expect(report.totals).toMatchObject({ total: "174.0000", revenue: "150.0000", cost: "77.0000", profit: "73.0000" });
    expect(of(ids.teo).share + of(ids.juan).share + of(null).share).toBeCloseTo(100, 0);

    // Ties with the gross margin report of the same period.
    const margin = await getMarginReport(period, { db, warehouseId: ids.warehouse });
    expect(margin.totals.margin).toBe(report.totals.profit);
  });

  it("values what each owner has left in stock, at cost and at the public price", async () => {
    const report = await getOwnersReport(period, { db, warehouseId: ids.warehouse });
    const of = (ownerId: string | null) => report.owners.find((o) => o.ownerId === ownerId)!;

    // The thermostat has no stock left: it does not count as a product in stock.
    expect(of(ids.teo)).toMatchObject({ stockProducts: 1, stockUnits: "3.000", stockCost: "90.0000", stockPrice: "174.0000", stockWithoutCost: 0 });
    expect(of(ids.juan)).toMatchObject({ stockProducts: 1, stockUnits: "10.000", stockCost: "0.0000", stockPrice: "30.0000", stockWithoutCost: 1 });
    // No public price yet: worth 0 at sale price.
    expect(of(null)).toMatchObject({ stockProducts: 1, stockUnits: "4.000", stockCost: "8.0000", stockPrice: "0.0000" });
    expect(report.totals).toMatchObject({ stockProducts: 3, stockUnits: "17.000", stockCost: "98.0000", stockPrice: "204.0000", stockWithoutCost: 1 });
  });

  it("lists the products sold, best profit first, and filters them by owner", async () => {
    const all = await getOwnersReport(period, { db, warehouseId: ids.warehouse });
    expect(all.products.map((p) => [p.name, p.profit])).toEqual([
      ["Compresor de Teo", "40.0000"],
      ["Relé de Juan", "15.0000"],
      ["Termostato de Teo", "15.0000"],
      ["Filtro sin dueño", "3.0000"],
    ]);

    const teo = await getOwnersReport(period, { db, warehouseId: ids.warehouse, owner: ids.teo });
    expect(teo.products.map((p) => p.productId).sort()).toEqual([ids.compressor, ids.thermostat].sort());
    // The filter only narrows the detail: the owners table stays whole.
    expect(teo.totals.profit).toBe(all.totals.profit);

    const nobody = await getOwnersReport(period, { db, warehouseId: ids.warehouse, owner: NO_OWNER });
    expect(nobody.products.map((p) => [p.productId, p.ownerName])).toEqual([[ids.orphan, "Sin dueño"]]);

    const empty = await getOwnersReport({ from: "2019-04-11", to: "2019-04-11", preset: "custom" }, { db, warehouseId: ids.warehouse });
    expect(empty.hasSales).toBe(false);
    expect(empty.products).toEqual([]);
    // Stock is today's, whatever the period.
    expect(empty.totals.stockCost).toBe("98.0000");
  });

  it("counts together the same request written in different ways, and keeps products apart", async () => {
    const tag = uid("pieza");
    const today = businessDate();
    const first = await recordProductRequest({ userId: seller.id, description: `Capacitor 35 uF ${tag}`, quantity: "1", customerId: ids.customer, notes: " Para nevera Mabe " }, db);
    await recordProductRequest({ userId: seller.id, description: `  capacitor 35 UF ${tag} `, quantity: "2" }, db);
    await recordProductRequest({ userId: admin.id, description: `Capacitór 35 uf ${tag}`, quantity: "1" }, db);
    await recordProductRequest({ userId: seller.id, description: `Gas R600 ${tag}`, quantity: "1.5" }, db);
    // A catalog product that was out of stock: grouped by product, named as in the catalog.
    await recordProductRequest({ userId: seller.id, description: "lo que escribió el vendedor", quantity: "1", productId: ids.thermostat }, db);
    await recordProductRequest({ userId: seller.id, description: "otra forma de llamarlo", quantity: "3", productId: ids.thermostat }, db);

    expect(first).toMatchObject({ matchKey: requestMatchKey(`Capacitor 35 uF ${tag}`), notes: "Para nevera Mabe", customerId: ids.customer, quantity: "1.000" });

    const report = await getRequestsReport({ from: today, to: today }, { dbx: db, warehouseId: ids.warehouse });
    const capacitor = report.ranking.find((r) => r.key === requestMatchKey(`Capacitor 35 uF ${tag}`))!;
    expect(capacitor).toMatchObject({ productId: null, times: 3, units: "4.000", stock: null, sku: null });
    // Shown the way it was last written.
    expect(capacitor.label).toBe(`Capacitór 35 uf ${tag}`);

    const thermostat = report.ranking.find((r) => r.key === ids.thermostat)!;
    expect(thermostat).toMatchObject({ productId: ids.thermostat, label: "Termostato de Teo", times: 2, units: "4.000", stock: "0.000" });
    expect(report.ranking.find((r) => r.key === requestMatchKey(`Gas R600 ${tag}`))).toMatchObject({ times: 1, units: "1.500" });

    // Most asked first.
    expect(report.ranking.indexOf(capacitor)).toBeLessThan(report.ranking.indexOf(thermostat));
    expect(report.total).toBeGreaterThanOrEqual(6);
    expect(report.notInCatalog + report.outOfStock).toBe(report.items);

    const note = report.recent.find((r) => r.id === first.id)!;
    expect(note).toMatchObject({ customerName: "Cliente que pide", customerPhone: "0414-1234567", createdByName: seller.name, notes: "Para nevera Mabe" });

    const digest = await getRequestsDigest({ from: new Date(Date.now() - 3_600_000), to: new Date(Date.now() + 60_000) }, { dbx: db, warehouseId: ids.warehouse, top: 50 });
    expect(digest.total).toBeGreaterThanOrEqual(6);
    expect(digest.top.find((r) => r.label === "Termostato de Teo")).toMatchObject({ times: 2 });
  });

  it("refuses requests it cannot use and removes a note taken by mistake", async () => {
    await expect(recordProductRequest({ userId: seller.id, description: "Capacitor", quantity: "0" }, db)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(recordProductRequest({ userId: seller.id, description: "ab", quantity: "1" }, db)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(recordProductRequest({ userId: seller.id, description: "x", quantity: "1", productId: ids.unit }, db)).rejects.toMatchObject({ code: "NOT_FOUND" });

    // A customer that does not exist never blocks the note.
    const row = await recordProductRequest({ userId: seller.id, description: `Tarjeta ${uid("t")}`, quantity: "1", customerId: ids.unit }, db);
    expect(row.customerId).toBeNull();

    await deleteProductRequest({ requestId: row.id, userId: admin.id }, db);
    expect(await db.select().from(s.productRequests).where(eq(s.productRequests.id, row.id))).toHaveLength(0);
    await expect(deleteProductRequest({ requestId: row.id, userId: admin.id }, db)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
