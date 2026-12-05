import { boolean, date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { money, rate, timestamps } from "./_common";
import { cashMovements } from "./cash";
import { users } from "./core";
import { currencies } from "./currency";

/** What the business spends on: rent, wages, services, freight… */
export const expenseCategories = pgTable("expense_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps(),
});

/**
 * Money the business spent that is not merchandise. Kept in the currency it
 * was paid in, with the rate of that day and its USD equivalent, so the net
 * result of a period never changes when the rate does.
 */
export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Business day (America/Caracas) the expense belongs to. */
    expenseDate: date("expense_date").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => expenseCategories.id),
    description: text("description"),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    /** Amount in the currency it was paid in. */
    amount: money("amount").notNull(),
    exchangeRate: rate("exchange_rate").notNull().default("1"),
    amountUsd: money("amount_usd").notNull(),
    /** Paid with cash from the drawer: the withdrawal it created. Null when paid any other way. */
    cashMovementId: uuid("cash_movement_id").references(() => cashMovements.id),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    /** Removed expenses stay for the audit trail and stop counting. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id),
    ...timestamps(),
  },
  (t) => [index("expenses_date_idx").on(t.expenseDate), index("expenses_category_idx").on(t.categoryId)],
);
