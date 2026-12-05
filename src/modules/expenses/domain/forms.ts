import { z } from "zod";
import { positiveAmountString } from "@/modules/cash/domain/forms";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** How an expense was paid: with cash taken from the drawer, or any other way. */
export const PAID_FROM = ["drawer", "other"] as const;
export type PaidFrom = (typeof PAID_FROM)[number];

export const PAID_FROM_LABEL: Record<PaidFrom, string> = {
  drawer: "Efectivo de la caja",
  other: "Otro medio",
};

export const expenseFormSchema = z.object({
  categoryId: z.string().min(1, "Elige el tipo de gasto"),
  /** Business day, yyyy-MM-dd. */
  expenseDate: z.string().regex(DAY_RE, "Elige la fecha"),
  currencyCode: z.string().min(3, "Elige la moneda"),
  amount: positiveAmountString,
  description: z.string().trim().max(200, "Máximo 200 caracteres").optional(),
  paidFrom: z.enum(PAID_FROM, { error: "Indica cómo se pagó" }),
});
export type ExpenseForm = z.input<typeof expenseFormSchema>;

export const expenseCategorySchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre").max(60, "Máximo 60 caracteres"),
  sortOrder: z.coerce.number().int("Usa un número entero").min(0, "No puede ser negativo").max(9999, "Máximo 9999"),
  isActive: z.boolean().default(true),
});
export type ExpenseCategoryInput = z.input<typeof expenseCategorySchema>;
export type ExpenseCategoryData = z.output<typeof expenseCategorySchema>;

/** Reason written on the cash withdrawal an expense creates: "Gasto · Alquiler: local de diciembre". */
export function drawerReason(categoryName: string, description?: string | null): string {
  const detail = description?.trim();
  return `Gasto · ${categoryName}${detail ? `: ${detail}` : ""}`.slice(0, 200);
}
