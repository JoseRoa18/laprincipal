import { eq } from "drizzle-orm";
import { db, type DbOrTx } from "@/db/client";
import { expenseCategories } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/modules/core/application/audit";
import { isUniqueViolation } from "@/modules/core/application/db-errors";
import { inTransaction } from "@/modules/inventory/application/transaction";
import type { ExpenseCategoryData } from "../domain/forms";

export type ExpenseCategoryRow = typeof expenseCategories.$inferSelect;

const DUPLICATE_NAME = "Ya existe un tipo de gasto con ese nombre.";

async function findCategory(dbx: DbOrTx, id: string): Promise<ExpenseCategoryRow> {
  const [row] = await dbx.select().from(expenseCategories).where(eq(expenseCategories.id, id)).limit(1);
  if (!row) throw new AppError("NOT_FOUND", "El tipo de gasto no existe.");
  return row;
}

export async function createExpenseCategory(input: ExpenseCategoryData, userId: string, dbx: DbOrTx = db): Promise<ExpenseCategoryRow> {
  return inTransaction(dbx, async (tx) => {
    let row: ExpenseCategoryRow;
    try {
      [row] = await tx.insert(expenseCategories).values({ name: input.name, sortOrder: input.sortOrder, isActive: input.isActive }).returning();
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError("CONFLICT", DUPLICATE_NAME, { fields: { name: DUPLICATE_NAME } });
      throw err;
    }
    await writeAudit(tx, { userId, action: "expense_category.create", entityType: "expense_category", entityId: row.id, after: row });
    return row;
  });
}

export async function updateExpenseCategory(id: string, input: ExpenseCategoryData, userId: string, dbx: DbOrTx = db): Promise<ExpenseCategoryRow> {
  return inTransaction(dbx, async (tx) => {
    const before = await findCategory(tx, id);
    let row: ExpenseCategoryRow;
    try {
      [row] = await tx
        .update(expenseCategories)
        .set({ name: input.name, sortOrder: input.sortOrder, isActive: input.isActive })
        .where(eq(expenseCategories.id, id))
        .returning();
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError("CONFLICT", DUPLICATE_NAME, { fields: { name: DUPLICATE_NAME } });
      throw err;
    }
    await writeAudit(tx, { userId, action: "expense_category.update", entityType: "expense_category", entityId: id, before, after: row });
    return row;
  });
}

/** "Delete" is deactivating: the expenses already registered keep their type. */
export async function setExpenseCategoryActive(id: string, isActive: boolean, userId: string, dbx: DbOrTx = db): Promise<ExpenseCategoryRow> {
  return inTransaction(dbx, async (tx) => {
    const before = await findCategory(tx, id);
    if (before.isActive === isActive) return before;
    const [row] = await tx.update(expenseCategories).set({ isActive }).where(eq(expenseCategories.id, id)).returning();
    await writeAudit(tx, {
      userId,
      action: "expense_category.update",
      entityType: "expense_category",
      entityId: id,
      before: { isActive: before.isActive },
      after: { isActive: row.isActive },
    });
    return row;
  });
}
