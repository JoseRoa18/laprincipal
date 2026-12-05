import { eq } from "drizzle-orm";
import { db, type DbOrTx } from "@/db/client";
import { cashMovements, cashSessions, expenseCategories, expenses } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { businessDate } from "@/lib/format";
import { D, toMoneyDb, toRateDb } from "@/lib/money";
import { addCashMovement } from "@/modules/cash/application/open-close";
import { getOpenCashSession } from "@/modules/cash/application/session";
import { writeAudit } from "@/modules/core/application/audit";
import { rateFor, toUsd } from "@/modules/currency/domain/conversion";
import { getRatesSnapshot } from "@/modules/currency/infrastructure/rates";
import { inTransaction } from "@/modules/inventory/application/transaction";
import { formatDay, isIsoDay } from "@/modules/reporting/domain/date-range";
import { drawerReason, type PaidFrom } from "../domain/forms";

export type ExpenseRow = typeof expenses.$inferSelect;

export interface CreateExpenseInput {
  userId: string;
  categoryId: string;
  /** Business day (yyyy-MM-dd). Ignored when paid from the drawer: that cash leaves today. */
  expenseDate: string;
  currencyCode: string;
  /** Amount in `currencyCode`, as a plain numeric string. */
  amount: string;
  description?: string | null;
  paidFrom: PaidFrom;
  /** Admin that authorized taking the cash (defaults to `userId`). */
  authorizedBy?: string | null;
  /** Register whose open session pays; defaults to the store's register. */
  registerId?: string;
  /** Today's business day (tests). */
  today?: string;
}

/**
 * Registers an expense with the rate in force on its day. Paid from the
 * drawer, it also writes the cash withdrawal, in the same transaction: the
 * expected cash and the expenses never disagree.
 */
export async function createExpense(input: CreateExpenseInput, dbx: DbOrTx = db): Promise<ExpenseRow> {
  return inTransaction(dbx, async (tx) => {
    const today = input.today ?? businessDate();

    const [category] = await tx.select().from(expenseCategories).where(eq(expenseCategories.id, input.categoryId)).limit(1);
    if (!category || !category.isActive) {
      throw new AppError("VALIDATION", "El tipo de gasto no existe o está inactivo.", { fields: { categoryId: "Elige otro tipo de gasto" } });
    }

    const amount = D(input.amount);
    if (!amount.isFinite() || amount.lte(0)) throw new AppError("VALIDATION", "El monto debe ser mayor que cero.", { fields: { amount: "Debe ser mayor que cero" } });

    if (!isIsoDay(input.expenseDate)) throw new AppError("VALIDATION", "La fecha del gasto no es válida.", { fields: { expenseDate: "Fecha inválida" } });
    const expenseDate = input.paidFrom === "drawer" ? today : input.expenseDate;
    if (expenseDate > today) throw new AppError("VALIDATION", "La fecha del gasto no puede ser futura.", { fields: { expenseDate: "No puede ser futura" } });

    const snapshot = await getRatesSnapshot(expenseDate, tx);
    const currency = snapshot.currencies.find((c) => c.code === input.currencyCode);
    if (!currency) throw new AppError("VALIDATION", `La moneda ${input.currencyCode} no está activa.`, { fields: { currencyCode: "Moneda inválida" } });
    if (!currency.isBase && !snapshot.rateSet[currency.code]) {
      throw new AppError(
        "RATES_REQUIRED",
        `No hay tasa de ${currency.code} para el ${formatDay(expenseDate)}. Cárgala en Configuración → Tasas o registra el gasto en dólares.`,
        { fields: { currencyCode: "Falta la tasa de ese día" } },
      );
    }
    const exchangeRate = rateFor(currency.code, snapshot.rateSet);
    const amountUsd = toUsd(amount, currency.code, snapshot.rateSet);
    const description = input.description?.trim() || null;

    let cashMovementId: string | null = null;
    let sessionNumber: string | null = null;
    if (input.paidFrom === "drawer") {
      const session = await getOpenCashSession(tx, input.registerId);
      if (!session) {
        throw new AppError("CASH_SESSION_REQUIRED", "No hay una caja abierta. Ábrela, o indica que el gasto se pagó con otro medio.", {
          fields: { paidFrom: "La caja está cerrada" },
        });
      }
      const movement = await addCashMovement(
        {
          sessionId: session.id,
          userId: input.userId,
          type: "out",
          currencyCode: currency.code,
          amount: toMoneyDb(amount),
          reason: drawerReason(category.name, description),
          authorizedBy: input.authorizedBy ?? input.userId,
        },
        tx,
      );
      cashMovementId = movement.id;
      sessionNumber = session.number;
    }

    const [row] = await tx
      .insert(expenses)
      .values({
        expenseDate,
        categoryId: category.id,
        description,
        currencyCode: currency.code,
        amount: toMoneyDb(amount),
        exchangeRate: toRateDb(exchangeRate),
        amountUsd: toMoneyDb(amountUsd),
        cashMovementId,
        createdBy: input.userId,
      })
      .returning();

    await writeAudit(tx, {
      userId: input.userId,
      action: "expense.create",
      entityType: "expense",
      entityId: row.id,
      after: { ...row, categoryName: category.name, sessionNumber },
    });
    return row;
  });
}

export interface DeleteExpenseResult {
  id: string;
  /** The withdrawal was undone with a cash-in movement (the session was still open). */
  cashReturned: boolean;
  /** Paid from a session that is already closed: its count stays as it was. */
  sessionClosed: boolean;
}

/**
 * Removes an expense from the reports (it stays in the table, marked as
 * deleted). If it was paid from a drawer that is still open, the cash goes
 * back with a compensating movement; a closed session is never touched.
 */
export async function deleteExpense(input: { expenseId: string; userId: string }, dbx: DbOrTx = db): Promise<DeleteExpenseResult> {
  return inTransaction(dbx, async (tx) => {
    const [expense] = await tx.select().from(expenses).where(eq(expenses.id, input.expenseId)).for("update");
    if (!expense || expense.deletedAt) throw new AppError("NOT_FOUND", "El gasto no existe o ya fue eliminado.");

    let cashReturned = false;
    let sessionClosed = false;
    if (expense.cashMovementId) {
      const [movement] = await tx
        .select({
          sessionId: cashMovements.sessionId,
          currencyCode: cashMovements.currencyCode,
          amount: cashMovements.amount,
          reason: cashMovements.reason,
          sessionStatus: cashSessions.status,
        })
        .from(cashMovements)
        .innerJoin(cashSessions, eq(cashSessions.id, cashMovements.sessionId))
        .where(eq(cashMovements.id, expense.cashMovementId))
        .limit(1);
      if (movement?.sessionStatus === "open") {
        await addCashMovement(
          {
            sessionId: movement.sessionId,
            userId: input.userId,
            type: "in",
            currencyCode: movement.currencyCode,
            amount: movement.amount,
            reason: `Gasto eliminado · ${movement.reason}`.slice(0, 200),
            authorizedBy: input.userId,
          },
          tx,
        );
        cashReturned = true;
      } else if (movement) {
        sessionClosed = true;
      }
    }

    const deletedAt = new Date();
    await tx.update(expenses).set({ deletedAt, deletedBy: input.userId }).where(eq(expenses.id, expense.id));
    await writeAudit(tx, {
      userId: input.userId,
      action: "expense.delete",
      entityType: "expense",
      entityId: expense.id,
      before: expense,
      after: { deletedAt, cashReturned, sessionClosed },
    });
    return { id: expense.id, cashReturned, sessionClosed };
  });
}
