import { describe, expect, it } from "vitest";
import { buildDailySummaryMessage, plainSummary, type DailySummaryData } from "./daily-summary";

const base: DailySummaryData = {
  companyName: "La Principal 2050",
  sessionNumber: "J-000012",
  status: "closed",
  // 08:02 and 18:15 in Caracas (UTC−4).
  openedAt: new Date("2026-12-05T12:02:00Z"),
  openedByName: "María",
  closedAt: new Date("2026-12-05T22:15:00Z"),
  closedByName: "José",
  closingNotes: null,
  totals: { salesCount: 23, paymentsUsd: "1234.5000", refundsCount: 0, refundsUsd: "0.0000", netUsd: "1234.5000" },
  methods: [
    { name: "Efectivo USD", currencyCode: "USD", amount: "500.0000", amountUsd: "500.0000" },
    { name: "Pago Móvil", currencyCode: "VES", amount: "12345.0000", amountUsd: "300.0000" },
    { name: "Zelle", currencyCode: "USD", amount: "0.0000", amountUsd: "0.0000" },
  ],
  balances: [
    { currencyCode: "USD", expected: "520.0000", counted: "520.0000", difference: "0.0000", justification: null },
    { currencyCode: "COP", expected: "104000.0000", counted: "100000.0000", difference: "-4000.0000", justification: "Vuelto mal dado" },
  ],
  movements: [{ type: "out", currencyCode: "USD", amount: "50.0000", reason: "Gasto · Alquiler" }],
  expenses: { totalUsd: "80.0000", byCategory: [{ name: "Alquiler", amountUsd: "50.0000" }, { name: "Fletes y transporte", amountUsd: "30.0000" }] },
  toBuy: { buyNow: 3, soon: 2, top: [{ name: "Compresor 1/4 HP", stock: "0.000", unitDecimals: 0 }, { name: "Gas R134a", stock: "1.500", unitDecimals: 2 }] },
  requests: { total: 4, top: [{ label: "Capacitor 35 uF", times: 3 }, { label: "Termostato Mabe", times: 1 }] },
};

describe("buildDailySummaryMessage", () => {
  it("tells the whole day: sales, cash differences, expenses, what to buy and what was asked for", () => {
    const text = buildDailySummaryMessage(base);
    const lines = text.split("\n");

    expect(lines[0]).toBe("*La Principal 2050 · Cierre de caja J-000012*");
    expect(lines).toContain("Abrió María el 05/12/2026 08:02");
    expect(lines).toContain("Cerró José el 05/12/2026 18:15");
    expect(lines).toContain("23 ventas · $ 1.234,50");
    // No refunds: no refund or net lines.
    expect(text).not.toContain("Devoluciones");
    expect(lines).toContain("Efectivo USD: $ 500,00");
    expect(lines).toContain("Pago Móvil: Bs 12.345,00 ($ 300,00)");
    // A method nobody paid with is left out.
    expect(text).not.toContain("Zelle");
    expect(lines).toContain("USD: $ 520,00 · cuadra");
    expect(lines).toContain("COP: COP 100.000 · faltan COP 4.000 (se esperaban COP 104.000). Motivo: Vuelto mal dado");
    expect(lines).toContain("Retiro $ 50,00 · Gasto · Alquiler");
    expect(lines).toContain("*Gastos del día:* $ 80,00");
    expect(lines).toContain("Alquiler $ 50,00 · Fletes y transporte $ 30,00");
    expect(lines).toContain("3 en “Comprar ya” y 2 en “Pronto”");
    expect(lines).toContain("- Compresor 1/4 HP (quedan 0)");
    expect(lines).toContain("- Gas R134a (quedan 1,5)");
    expect(lines).toContain("… y 1 más en “Comprar ya”");
    expect(lines).toContain("*Pidieron y no había* (4 veces)");
    expect(lines).toContain("- Capacitor 35 uF (3 veces)");
    expect(lines).toContain("- Termostato Mabe");
  });

  it("says when cash is left over, shows refunds and the closing note", () => {
    const text = buildDailySummaryMessage({
      ...base,
      closingNotes: "  Se fue la luz dos horas ",
      totals: { salesCount: 1, paymentsUsd: "100.0000", refundsCount: 1, refundsUsd: "20.0000", netUsd: "80.0000" },
      balances: [{ currencyCode: "USD", expected: "100.0000", counted: "103.0000", difference: "3.0000", justification: null }],
    });
    expect(text).toContain("1 venta · $ 100,00");
    expect(text).toContain("Devoluciones: 1 · $ 20,00");
    expect(text).toContain("Neto cobrado: $ 80,00");
    expect(text).toContain("USD: $ 103,00 · sobran $ 3,00 (se esperaban $ 100,00)");
    expect(text).toContain("Nota del cierre: Se fue la luz dos horas");
  });

  it("works as a partial summary of an open session with nothing to report", () => {
    const text = buildDailySummaryMessage({
      ...base,
      status: "open",
      closedAt: null,
      closedByName: null,
      totals: { salesCount: 0, paymentsUsd: "0", refundsCount: 0, refundsUsd: "0", netUsd: "0" },
      methods: [],
      balances: [{ currencyCode: "USD", expected: "50.0000", counted: null, difference: null, justification: null }],
      movements: [],
      expenses: { totalUsd: "0", byCategory: [] },
      toBuy: { buyNow: 0, soon: 0, top: [] },
      requests: { total: 0, top: [] },
    });
    expect(text.split("\n")[0]).toBe("*La Principal 2050 · Corte parcial de caja J-000012*");
    expect(text).toContain("La caja sigue abierta");
    expect(text).toContain("Sin ventas cobradas");
    expect(text).toContain("USD: se esperan $ 50,00 (sin contar)");
    expect(text).toContain("Nada por debajo del mínimo");
    for (const absent of ["Cobrado por método", "Retiros e ingresos", "Gastos del día", "Pidieron y no había"]) expect(text).not.toContain(absent);
  });

  it("lists at most six cash movements", () => {
    const movements = Array.from({ length: 9 }, (_, i) => ({ type: "out" as const, currencyCode: "USD", amount: "1.0000", reason: `Retiro ${i + 1}` }));
    const text = buildDailySummaryMessage({ ...base, movements });
    expect(text).toContain("· Retiro 6");
    expect(text).not.toContain("· Retiro 7");
    expect(text).toContain("… y 3 más");
  });
});

describe("plainSummary", () => {
  it("drops the WhatsApp bold marks", () => {
    expect(plainSummary("*Ventas*\n3 ventas")).toBe("Ventas\n3 ventas");
  });
});
