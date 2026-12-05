import { z } from "zod";
import { parseLocalizedNumber } from "@/lib/format";
import { D } from "@/lib/money";
import { normalizeSearch } from "@/modules/catalog/domain/search-text";

/**
 * A spare part a customer asked for and the store did not have. With
 * `productId` it is in the catalog and was out of stock; without it, the
 * description is all there is.
 */
export const productRequestSchema = z.object({
  description: z.string().trim().min(3, "Escribe qué pidió el cliente").max(200, "Máximo 200 caracteres"),
  quantity: z
    .string()
    .trim()
    .refine((v) => parseLocalizedNumber(v) !== null, "Escribe la cantidad")
    .refine((v) => D(parseLocalizedNumber(v) ?? 0).gt(0), "La cantidad debe ser mayor que cero")
    .refine((v) => D(parseLocalizedNumber(v) ?? 0).lte(100_000), "Cantidad demasiado grande"),
  notes: z.string().trim().max(300, "Máximo 300 caracteres").optional(),
  productId: z.uuid("Producto inválido").nullish(),
  customerId: z.uuid("Cliente inválido").nullish(),
});
export type ProductRequestForm = z.input<typeof productRequestSchema>;

/** What the search box hands to the "no lo tenemos" dialog. */
export interface MissingRequest {
  /** What was typed in the search, or the product's name. */
  description: string;
  /** Set when the product exists in the catalog and is out of stock. */
  productId?: string;
}

/**
 * Key that groups the same request written in different ways: capitals,
 * accents and extra spaces do not count ("Capacitor  35 µF" = "capacitor 35 µf").
 */
export function requestMatchKey(description: string): string {
  return normalizeSearch(description);
}
