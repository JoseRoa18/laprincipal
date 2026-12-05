import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { businessDate } from "@/lib/format";
import { closeCashSession, openCashSession } from "@/modules/cash/application/open-close";
import { getSessionSummary } from "@/modules/cash/application/session-summary";
import { getDailySummaryData } from "@/modules/cash/application/daily-summary";
import { buildDailySummaryMessage } from "@/modules/cash/domain/daily-summary";
import { upsertRate } from "@/modules/currency/infrastructure/rates";
import { createExpenseCategory, setExpenseCategoryActive } from "@/modules/expenses/application/categories";
import { createExpense, deleteExpense } from "@/modules/expenses/application/expenses";
import { getExpensesSummary, listExpenseCategories, listExpenses } from "@/modules/expenses/infrastructure/queries";
import { getNetResultReport } from "@/modules/reporting/infrastructure/net-result-report";
import { createTestDb, uid, type TestDb } from "./db";
import { createTestPaymentMethods, createTestStore, createTestUser, ensureBaseData } from "./fixtures";

const SKIP = Boolean(process.env.SKIP_DB_TESTS);

/**
 * Expenses and the net result. Dated expenses use days of 2019 that no other
 * test file touches, so the period totals are exactly the ones created here.
 */
describe.skipIf(SKIP)("expenses and net result", () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let admin: typeof s.users.$inferSelect;
  let store: Awaited<ReturnType<typeof createTestStore>>;
  let methods: Awaited<ReturnType<typeof createTestPaymentMethods>>;
  let rent: typeof s.expenseCategories.$inferSelect;
  let freight: typeof s.expenseCategories.$inferSelect;
  let sessionId = "";
  const today = businessDate();
  const DAY = "2019-03-10";
  const RATE_DAY = "2019-03-01";
  const period = { from: DAY, to: DAY, preset: "custom" as const };
  const fixtures = { unit: "", tax: "", product: "", sale: "" };

  beforeAll(async () => {
    ({ db, close } = createTestDb());
    await ensureBaseData(db);
    admin = await createTestUser(db, "admin");
    store = await createTestStore(db);
    methods = await createTestPaymentMethods(db);
    rent = await createExpenseCategory({ name: uid("Alquiler"), sortOrder: 1, isActive: true }, admin.id, db);
    freight = await createExpenseCategory({ name: uid("Fletes"), sortOrder: 2, isActive: true }, admin.id, db);
    await upsertRate({ currencyCode: "VES", rate: "4.000000", effectiveDate: RATE_DAY, userId: admin.id }, db);
  });

  afterAll(async () => {
    const categoryIds = [rent.id, freight.id];
    await db.delete(s.expenses).where(inArray(s.expenses.categoryId, categoryIds));
    if (sessionId) {
      await db.delete(s.cashMovements).where(eq(s.cashMovements.sessionId, sessionId));
      await db.delete(s.cashSessions).where(eq(s.cashSessions.id, sessionId));
    }
    if (fixtures.sale) await db.delete(s.sales).where(eq(s.sales.id, fixtures.sale));
    if (fixtures.product) await db.delete(s.products).where(eq(s.products.id, fixtures.product));
    if (fixtures.unit) await db.delete(s.units).where(eq(s.units.id, fixtures.unit));
    if (fixtures.tax) await db.delete(s.taxes).where(eq(s.taxes.id, fixtures.tax));
    await db.delete(s.expenseCategories).where(inArray(s.expenseCategories.id, categoryIds));
    await db.delete(s.exchangeRates).where(and(eq(s.exchangeRates.currencyCode, "VES"), eq(s.exchangeRates.effectiveDate, RATE_DAY)));
    await db.delete(s.paymentMethods).where(inArray(s.paymentMethods.id, methods.rows.map((m) => m.id)));
    await db.delete(s.cashRegisters).where(eq(s.cashRegisters.id, store.register.id));
    await db.delete(s.warehouses).where(eq(s.warehouses.id, store.warehouse.id));
    await db.delete(s.branches).where(eq(s.branches.id, store.branch.id));
    await close();
  });

  const expenseInput = (over: Partial<Parameters<typeof createExpense>[0]> = {}) => ({
    userId: admin.id,
    categoryId: rent.id,
    expenseDate: DAY,
    currencyCode: "USD",
    amount: "10",
    paidFrom: "other" as const,
    registerId: store.register.id,
    ...over,
  });

  it("keeps an expense in its own currency with the rate of its day and its dollars", async () => {
    const row = await createExpense(expenseInput({ currencyCode: "VES", amount: "400", description: "  Local de marzo " }), db);
    expect(row.expenseDate).toBe(DAY);
    expect(row.amount).toBe("400.0000");
    expect(row.exchangeRate).toBe("4.000000");
    expect(row.amountUsd).toBe("100.0000");
    expect(row.description).toBe("Local de marzo");
    expect(row.cashMovementId).toBeNull();

    const [audit] = await db.select().from(s.auditLogs).where(and(eq(s.auditLogs.entityType, "expense"), eq(s.auditLogs.entityId, row.id)));
    expect(audit.action).toBe("expense.create");
  });

  it("refuses what it cannot value or place: no rate that day, a future date, an inactive type, a zero amount", async () => {
    await expect(createExpense(expenseInput({ currencyCode: "VES", amount: "400", expenseDate: "2018-01-05" }), db)).rejects.toMatchObject({ code: "RATES_REQUIRED" });
    await expect(createExpense(expenseInput({ expenseDate: "2999-01-01" }), db)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createExpense(expenseInput({ amount: "0" }), db)).rejects.toMatchObject({ code: "VALIDATION" });

    const off = await createExpenseCategory({ name: uid("Apagado"), sortOrder: 9, isActive: true }, admin.id, db);
    await setExpenseCategoryActive(off.id, false, admin.id, db);
    await expect(createExpense(expenseInput({ categoryId: off.id }), db)).rejects.toMatchObject({ code: "VALIDATION" });
    expect((await listExpenseCategories({ activeOnly: true }, db)).some((c) => c.id === off.id)).toBe(false);
    expect((await listExpenseCategories({}, db)).some((c) => c.id === off.id)).toBe(true);
    await db.delete(s.expenseCategories).where(eq(s.expenseCategories.id, off.id));

    await expect(createExpenseCategory({ name: rent.name, sortOrder: 1, isActive: true }, admin.id, db)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("cannot be paid from a drawer that is closed", async () => {
    await expect(createExpense(expenseInput({ paidFrom: "drawer" }), db)).rejects.toMatchObject({ code: "CASH_SESSION_REQUIRED" });
  });

  it("paid from the drawer, writes the withdrawal and lowers the expected cash, today", async () => {
    const session = await openCashSession({ userId: admin.id, registerId: store.register.id, openings: [{ currencyCode: "USD", amount: "100" }] }, db);
    sessionId = session.id;

    const row = await createExpense(expenseInput({ categoryId: freight.id, amount: "30", paidFrom: "drawer", description: "Moto a San Cristóbal" }), db);
    // Cash leaves the drawer now, whatever date was typed.
    expect(row.expenseDate).toBe(today);
    expect(row.cashMovementId).not.toBeNull();

    const [movement] = await db.select().from(s.cashMovements).where(eq(s.cashMovements.id, row.cashMovementId!));
    expect(movement).toMatchObject({ sessionId, type: "out", currencyCode: "USD", amount: "30.0000", reason: `Gasto · ${freight.name}: Moto a San Cristóbal` });

    const summary = await getSessionSummary(sessionId, db);
    expect(summary.balances.find((b) => b.currencyCode === "USD")?.expected).toBe("70.0000");
  });

  it("writes nothing when the drawer does not have that much cash", async () => {
    await expect(createExpense(expenseInput({ categoryId: freight.id, amount: "500", paidFrom: "drawer" }), db)).rejects.toMatchObject({ code: "VALIDATION" });
    const rows = await db.select().from(s.expenses).where(and(eq(s.expenses.categoryId, freight.id), eq(s.expenses.amount, "500.0000")));
    expect(rows).toHaveLength(0);
    expect((await getSessionSummary(sessionId, db)).balances.find((b) => b.currencyCode === "USD")?.expected).toBe("70.0000");
  });

  it("deleting an expense of an open drawer puts the cash back and stops counting it", async () => {
    const { rows } = await listExpenses({ from: today, to: today }, { categoryId: freight.id, dbx: db });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ paidFromDrawer: true, amountUsd: "30.0000", categoryName: freight.name, createdByName: admin.name });
    expect(rows[0].sessionNumber).toMatch(/^J-\d{6}$/);

    const result = await deleteExpense({ expenseId: rows[0].id, userId: admin.id }, db);
    expect(result).toMatchObject({ cashReturned: true, sessionClosed: false });

    const summary = await getSessionSummary(sessionId, db);
    expect(summary.balances.find((b) => b.currencyCode === "USD")?.expected).toBe("100.0000");
    expect((await listExpenses({ from: today, to: today }, { categoryId: freight.id, dbx: db })).rows).toHaveLength(0);
    await expect(deleteExpense({ expenseId: rows[0].id, userId: admin.id }, db)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("the daily summary carries the cash differences, the withdrawals and the day's expenses", async () => {
    await createExpense(expenseInput({ categoryId: freight.id, amount: "12", paidFrom: "drawer" }), db);
    const summary = await getSessionSummary(sessionId, db);
    await closeCashSession(
      {
        sessionId,
        userId: admin.id,
        counts: summary.balances.map((b) => (b.currencyCode === "USD" ? { currencyCode: "USD", counted: "85", justification: "Faltó un billete" } : { currencyCode: b.currencyCode, counted: b.expected })),
        closingNotes: "Cierre de prueba",
      },
      db,
    );

    const data = await getDailySummaryData(sessionId, db, { warehouseId: store.warehouse.id });
    expect(data.status).toBe("closed");
    expect(data.balances.find((b) => b.currencyCode === "USD")).toMatchObject({ expected: "88.0000", counted: "85.0000", difference: "-3.0000", justification: "Faltó un billete" });
    // Oldest first: the 30 withdrawn, the 30 put back, the 12 of the last expense.
    expect(data.movements.map((m) => [m.type, m.amount])).toEqual([
      ["out", "30.0000"],
      ["in", "30.0000"],
      ["out", "12.0000"],
    ]);
    expect(data.expenses.byCategory.find((c) => c.name === freight.name)?.amountUsd).toBe("12.0000");

    const text = buildDailySummaryMessage(data);
    expect(text).toContain("USD: $ 85,00 · faltan $ 3,00 (se esperaban $ 88,00). Motivo: Faltó un billete");
    expect(text).toContain(`Retiro $ 12,00 · Gasto · ${freight.name}`);
    expect(text).toContain("Nota del cierre: Cierre de prueba");
  });

  it("deleting an expense of a closed drawer leaves that close as it was", async () => {
    const { rows } = await listExpenses({ from: today, to: today }, { categoryId: freight.id, dbx: db });
    expect(rows).toHaveLength(1);
    const before = await db.select().from(s.cashMovements).where(eq(s.cashMovements.sessionId, sessionId));

    const result = await deleteExpense({ expenseId: rows[0].id, userId: admin.id }, db);
    expect(result).toMatchObject({ cashReturned: false, sessionClosed: true });
    expect(await db.select().from(s.cashMovements).where(eq(s.cashMovements.sessionId, sessionId))).toHaveLength(before.length);
  });

  it("adds the period up by type, and the net result takes it off the gross margin", async () => {
    await createExpense(expenseInput({ categoryId: freight.id, amount: "25" }), db);
    const deleted = await createExpense(expenseInput({ categoryId: freight.id, amount: "999" }), db);
    await deleteExpense({ expenseId: deleted.id, userId: admin.id }, db);

    const summary = await getExpensesSummary(period, db);
    expect(summary).toMatchObject({ totalUsd: "125.0000", drawerUsd: "0.0000", count: 2 });
    expect(summary.byCategory.map((c) => [c.name, c.amountUsd, c.share])).toEqual([
      [rent.name, "100.0000", 80],
      [freight.name, "25.0000", 20],
    ]);

    // One sale that day: 2 units at 58 with 16 % tax inside (116 → 100 without tax), cost 30 each.
    const [unit] = await db.insert(s.units).values({ name: uid("Unidad"), symbol: "u", decimals: 0 }).returning();
    const [tax] = await db.insert(s.taxes).values({ name: uid("IVA"), rate: "0.1600" }).returning();
    // Inactive, so the statistics job that another test file runs over every active product never
    // picks it up: it can be removed at the end without breaking that job's foreign key.
    const [product] = await db
      .insert(s.products)
      .values({ sku: uid("SKU"), name: "Compresor de prueba", unitId: unit.id, taxId: tax.id, costAvgUsd: "30.0000", isActive: false })
      .returning();
    const [priceList] = await db.select({ id: s.priceLists.id }).from(s.priceLists).where(eq(s.priceLists.code, "PUBLIC"));
    const [sale] = await db
      .insert(s.sales)
      .values({
        number: uid("V"),
        branchId: store.branch.id,
        warehouseId: store.warehouse.id,
        sellerId: admin.id,
        priceListId: priceList.id,
        status: "completed",
        saleDate: new Date(`${DAY}T15:00:00Z`),
        subtotalUsd: "100.0000",
        taxUsd: "16.0000",
        totalUsd: "116.0000",
        paidUsd: "116.0000",
        createdBy: admin.id,
      })
      .returning();
    Object.assign(fixtures, { unit: unit.id, tax: tax.id, product: product.id, sale: sale.id });
    await db.insert(s.saleItems).values({
      saleId: sale.id,
      productId: product.id,
      description: product.name,
      quantity: "2.000",
      unitPriceUsd: "58.0000",
      unitCostUsd: "30.0000",
      taxRate: "0.1600",
      taxUsd: "16.0000",
      lineTotalUsd: "116.0000",
    });

    const report = await getNetResultReport(period, { db, warehouseId: store.warehouse.id });
    expect(report).toMatchObject({
      salesTotal: "116.0000",
      tax: "16.0000",
      revenue: "100.0000",
      cost: "60.0000",
      grossMargin: "40.0000",
      grossMarginPct: 40,
      totalExpenses: "125.0000",
      netProfit: "-85.0000",
      netMarginPct: -85,
      expenseCount: 2,
    });
    expect(report.expenses.map((e) => e.name)).toEqual([rent.name, freight.name]);
  });
});
