import { describe, expect, it } from "vitest";
import { productRequestSchema, requestMatchKey } from "./forms";

describe("requestMatchKey", () => {
  it("counts the same request together whatever the capitals, accents or spaces", () => {
    const key = requestMatchKey("Termostato Nevera  Mabe");
    expect(key).toBe("termostato nevera mabe");
    expect(requestMatchKey("  termostato nevera MABE ")).toBe(key);
    expect(requestMatchKey("Térmostato nevera mabe")).toBe(key);
    expect(requestMatchKey("Termostato nevera LG")).not.toBe(key);
  });
});

describe("productRequestSchema", () => {
  it("accepts a typed request with the quantity as the seller writes it", () => {
    const r = productRequestSchema.safeParse({ description: " Capacitor 35 uF ", quantity: "2" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.description).toBe("Capacitor 35 uF");
    expect(productRequestSchema.safeParse({ description: "Gas R600", quantity: "1,5" }).success).toBe(true);
  });

  it("rejects an empty description or a quantity that is not above zero", () => {
    expect(productRequestSchema.safeParse({ description: "ab", quantity: "1" }).success).toBe(false);
    expect(productRequestSchema.safeParse({ description: "Capacitor", quantity: "0" }).success).toBe(false);
    expect(productRequestSchema.safeParse({ description: "Capacitor", quantity: "" }).success).toBe(false);
    expect(productRequestSchema.safeParse({ description: "Capacitor", quantity: "1", productId: "no-es-un-id" }).success).toBe(false);
  });
});
