"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseInput, runAction } from "@/lib/action";
import { assertRole } from "@/lib/auth-guards";
import { toAmount } from "@/modules/cash/domain/forms";
import { createExpenseCategory, setExpenseCategoryActive, updateExpenseCategory } from "@/modules/expenses/application/categories";
import { createExpense, deleteExpense } from "@/modules/expenses/application/expenses";
import { expenseCategorySchema, expenseFormSchema } from "@/modules/expenses/domain/forms";

const expenseId = z.uuid("Gasto inválido");
const categoryId = z.uuid("Tipo de gasto inválido");

/** An expense changes the net result and, paid from the drawer, the expected cash. */
function revalidateExpenses() {
  revalidatePath("/gastos");
  revalidatePath("/reportes/resultado");
  revalidatePath("/caja");
  revalidatePath("/caja/cerrar");
}

export async function createExpenseAction(input: unknown) {
  return runAction(async () => {
    const user = await assertRole("admin");
    const data = parseInput(expenseFormSchema, input);
    const row = await createExpense({
      userId: user.id,
      categoryId: data.categoryId,
      expenseDate: data.expenseDate,
      currencyCode: data.currencyCode,
      amount: toAmount(data.amount),
      description: data.description ?? null,
      paidFrom: data.paidFrom,
    });
    revalidateExpenses();
    return { id: row.id, amountUsd: row.amountUsd, currencyCode: row.currencyCode };
  });
}

export async function deleteExpenseAction(id: string) {
  return runAction(async () => {
    const user = await assertRole("admin");
    const result = await deleteExpense({ expenseId: parseInput(expenseId, id), userId: user.id });
    revalidateExpenses();
    return result;
  });
}

export async function createExpenseCategoryAction(input: unknown) {
  return runAction(async () => {
    const user = await assertRole("admin");
    const row = await createExpenseCategory(parseInput(expenseCategorySchema, input), user.id);
    revalidatePath("/gastos");
    revalidatePath("/gastos/tipos");
    return { id: row.id };
  });
}

export async function updateExpenseCategoryAction(id: string, input: unknown) {
  return runAction(async () => {
    const user = await assertRole("admin");
    const row = await updateExpenseCategory(parseInput(categoryId, id), parseInput(expenseCategorySchema, input), user.id);
    revalidatePath("/gastos");
    revalidatePath("/gastos/tipos");
    return { id: row.id };
  });
}

export async function setExpenseCategoryActiveAction(id: string, isActive: boolean) {
  return runAction(async () => {
    const user = await assertRole("admin");
    const row = await setExpenseCategoryActive(parseInput(categoryId, id), parseInput(z.boolean(), isActive), user.id);
    revalidatePath("/gastos");
    revalidatePath("/gastos/tipos");
    return { id: row.id, isActive: row.isActive };
  });
}
