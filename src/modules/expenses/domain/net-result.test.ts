import { describe, expect, it } from "vitest";
import { drawerReason } from "./forms";
import { computeNetResult } from "./net-result";

describe("computeNetResult", () => {
  it("takes cost and expenses off the revenue without tax", () => {
    const r = computeNetResult({
      salesTotal: "1160",
      revenue: "1000",
      cost: "600",
      expenses: [
        { categoryId: "a", name: "Fletes", count: 2, amountUsd: "50" },
        { categoryId: "b", name: "Alquiler", count: 1, amountUsd: "150" },
      ],
    });
    expect(r.tax).toBe("160.0000");
    expect(r.grossMargin).toBe("400.0000");
    expect(r.grossMarginPct).toBe(40);
    expect(r.totalExpenses).toBe("200.0000");
    expect(r.netProfit).toBe("200.0000");
    expect(r.netMarginPct).toBe(20);
    // Biggest expense first, with its share of the total.
    expect(r.expenses.map((e) => [e.name, e.share])).toEqual([
      ["Alquiler", 75],
      ["Fletes", 25],
    ]);
  });

  it("shows a loss when the expenses are bigger than the margin", () => {
    const r = computeNetResult({ salesTotal: "100", revenue: "100", cost: "70", expenses: [{ categoryId: "a", name: "Alquiler", count: 1, amountUsd: "80" }] });
    expect(r.netProfit).toBe("-50.0000");
    expect(r.netMarginPct).toBe(-50);
  });

  it("has no percentages without sales", () => {
    const r = computeNetResult({ salesTotal: 0, revenue: 0, cost: 0, expenses: [{ categoryId: "a", name: "Alquiler", count: 1, amountUsd: "80" }] });
    expect(r.grossMarginPct).toBeNull();
    expect(r.netMarginPct).toBeNull();
    expect(r.netProfit).toBe("-80.0000");
    expect(computeNetResult({ salesTotal: 0, revenue: 0, cost: 0, expenses: [] }).totalExpenses).toBe("0.0000");
  });
});

describe("drawerReason", () => {
  it("names the expense type and the detail, within the 200 characters of a cash movement", () => {
    expect(drawerReason("Alquiler")).toBe("Gasto · Alquiler");
    expect(drawerReason("Fletes y transporte", "  moto a San Cristóbal ")).toBe("Gasto · Fletes y transporte: moto a San Cristóbal");
    expect(drawerReason("Otros gastos", "x".repeat(300))).toHaveLength(200);
  });
});
