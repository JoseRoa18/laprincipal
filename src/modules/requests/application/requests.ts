import { and, eq, isNull } from "drizzle-orm";
import { db, type DbOrTx } from "@/db/client";
import { customers, productRequests, products } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { D, toQtyDb } from "@/lib/money";
import { writeAudit } from "@/modules/core/application/audit";
import { inTransaction } from "@/modules/inventory/application/transaction";
import { requestMatchKey } from "../domain/forms";

export type ProductRequestRow = typeof productRequests.$inferSelect;

export interface RecordRequestInput {
  userId: string;
  description: string;
  /** Plain numeric string. */
  quantity: string;
  notes?: string | null;
  productId?: string | null;
  customerId?: string | null;
}

/** Notes that a customer asked for something the store did not have. */
export async function recordProductRequest(input: RecordRequestInput, dbx: DbOrTx = db): Promise<ProductRequestRow> {
  const quantity = D(input.quantity);
  if (!quantity.isFinite() || quantity.lte(0)) throw new AppError("VALIDATION", "La cantidad debe ser mayor que cero.", { fields: { quantity: "Debe ser mayor que cero" } });

  let description = input.description.trim();
  let productId: string | null = null;
  if (input.productId) {
    const [product] = await dbx
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(and(eq(products.id, input.productId), isNull(products.deletedAt)))
      .limit(1);
    if (!product) throw new AppError("NOT_FOUND", "El producto ya no existe. Anota el pedido escribiendo qué es.");
    productId = product.id;
    // The catalog name, so the ranking never splits one product in two spellings.
    description = product.name;
  }
  if (description.length < 3) throw new AppError("VALIDATION", "Escribe qué pidió el cliente.", { fields: { description: "Escribe qué pidió" } });

  // A customer that no longer exists never blocks the note: it is saved without them.
  let customerId: string | null = null;
  if (input.customerId) {
    const [customer] = await dbx.select({ id: customers.id }).from(customers).where(eq(customers.id, input.customerId)).limit(1);
    customerId = customer?.id ?? null;
  }

  const [row] = await dbx
    .insert(productRequests)
    .values({
      description: description.slice(0, 200),
      matchKey: requestMatchKey(description).slice(0, 200),
      productId,
      quantity: toQtyDb(quantity),
      customerId,
      notes: input.notes?.trim() || null,
      createdBy: input.userId,
    })
    .returning();
  return row;
}

/** Removes a note taken by mistake (or already solved). Leaves a trace in the audit log. */
export async function deleteProductRequest(input: { requestId: string; userId: string }, dbx: DbOrTx = db): Promise<{ id: string }> {
  return inTransaction(dbx, async (tx) => {
    const [row] = await tx.delete(productRequests).where(eq(productRequests.id, input.requestId)).returning();
    if (!row) throw new AppError("NOT_FOUND", "La anotación no existe o ya fue quitada.");
    await writeAudit(tx, { userId: input.userId, action: "product_request.delete", entityType: "product_request", entityId: row.id, before: row });
    return { id: row.id };
  });
}
