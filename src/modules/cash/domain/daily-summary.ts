import { formatDateTime, formatMoney, formatQty } from "@/lib/format";
import { D } from "@/lib/money";

/**
 * The day in one message for the owners: what was sold, whether the cash
 * matches, what was spent, what to buy and what customers asked for that was
 * not there. Pure text building; WhatsApp shows *text* in bold.
 */

export interface DailySummaryData {
  companyName: string;
  sessionNumber: string | null;
  status: "open" | "closed";
  openedAt: Date;
  openedByName: string;
  closedAt: Date | null;
  closedByName: string | null;
  closingNotes: string | null;
  totals: { salesCount: number; paymentsUsd: string; refundsCount: number; refundsUsd: string; netUsd: string };
  /** Collected per payment method, in the method's currency. */
  methods: Array<{ name: string; currencyCode: string; amount: string; amountUsd: string }>;
  /** Cash per currency. `counted` is null while the drawer has not been counted. */
  balances: Array<{ currencyCode: string; expected: string; counted: string | null; difference: string | null; justification: string | null }>;
  /** Cash put in or taken out, oldest first. */
  movements: Array<{ type: "in" | "out"; currencyCode: string; amount: string; reason: string }>;
  expenses: { totalUsd: string; byCategory: Array<{ name: string; amountUsd: string }> };
  toBuy: { buyNow: number; soon: number; top: Array<{ name: string; stock: string; unitDecimals: number }> };
  requests: { total: number; top: Array<{ label: string; times: number }> };
}

const MAX_MOVEMENTS = 6;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function cashLine(b: DailySummaryData["balances"][number]): string {
  const code = b.currencyCode;
  if (b.counted === null) return `${code}: se esperan ${formatMoney(b.expected, code)} (sin contar)`;
  const difference = D(b.difference ?? D(b.counted).minus(D(b.expected)));
  if (difference.isZero()) return `${code}: ${formatMoney(b.counted, code)} · cuadra`;
  const verb = difference.isNegative() ? "faltan" : "sobran";
  const why = b.justification?.trim() ? `. Motivo: ${b.justification.trim()}` : "";
  return `${code}: ${formatMoney(b.counted, code)} · ${verb} ${formatMoney(difference.abs(), code)} (se esperaban ${formatMoney(b.expected, code)})${why}`;
}

export function buildDailySummaryMessage(d: DailySummaryData): string {
  const lines: string[] = [];
  const closed = d.status === "closed";

  lines.push(`*${d.companyName} · ${closed ? "Cierre de caja" : "Corte parcial de caja"} ${d.sessionNumber ?? ""}*`.replace(/\s+\*$/, "*"));
  lines.push(`Abrió ${d.openedByName} el ${formatDateTime(d.openedAt)}`);
  lines.push(closed && d.closedAt ? `Cerró ${d.closedByName ?? "—"} el ${formatDateTime(d.closedAt)}` : "La caja sigue abierta");

  lines.push("", "*Ventas*");
  if (d.totals.salesCount === 0) {
    lines.push("Sin ventas cobradas");
  } else {
    lines.push(`${plural(d.totals.salesCount, "venta", "ventas")} · ${formatMoney(d.totals.paymentsUsd, "USD")}`);
    if (d.totals.refundsCount > 0) {
      lines.push(`Devoluciones: ${d.totals.refundsCount} · ${formatMoney(d.totals.refundsUsd, "USD")}`);
      lines.push(`Neto cobrado: ${formatMoney(d.totals.netUsd, "USD")}`);
    }
  }

  const methods = d.methods.filter((m) => !D(m.amount).isZero());
  if (methods.length > 0) {
    lines.push("", "*Cobrado por método*");
    for (const m of methods) {
      const usd = m.currencyCode === "USD" ? "" : ` (${formatMoney(m.amountUsd, "USD")})`;
      lines.push(`${m.name}: ${formatMoney(m.amount, m.currencyCode)}${usd}`);
    }
  }

  if (d.balances.length > 0) {
    lines.push("", closed ? "*Efectivo contado*" : "*Efectivo en caja*");
    for (const b of d.balances) lines.push(cashLine(b));
  }

  if (d.movements.length > 0) {
    lines.push("", "*Retiros e ingresos*");
    for (const m of d.movements.slice(0, MAX_MOVEMENTS)) {
      lines.push(`${m.type === "out" ? "Retiro" : "Ingreso"} ${formatMoney(m.amount, m.currencyCode)} · ${m.reason}`);
    }
    if (d.movements.length > MAX_MOVEMENTS) lines.push(`… y ${d.movements.length - MAX_MOVEMENTS} más`);
  }

  if (D(d.expenses.totalUsd).gt(0)) {
    lines.push("", `*Gastos del día:* ${formatMoney(d.expenses.totalUsd, "USD")}`);
    lines.push(d.expenses.byCategory.map((c) => `${c.name} ${formatMoney(c.amountUsd, "USD")}`).join(" · "));
  }

  lines.push("", "*Por comprar*");
  if (d.toBuy.buyNow === 0 && d.toBuy.soon === 0) {
    lines.push("Nada por debajo del mínimo");
  } else {
    lines.push(`${d.toBuy.buyNow} en “Comprar ya” y ${d.toBuy.soon} en “Pronto”`);
    for (const p of d.toBuy.top) lines.push(`- ${p.name} (quedan ${formatQty(p.stock, p.unitDecimals)})`);
    if (d.toBuy.buyNow > d.toBuy.top.length) lines.push(`… y ${d.toBuy.buyNow - d.toBuy.top.length} más en “Comprar ya”`);
  }

  if (d.requests.total > 0) {
    lines.push("", `*Pidieron y no había* (${plural(d.requests.total, "vez", "veces")})`);
    for (const r of d.requests.top) lines.push(`- ${r.label}${r.times > 1 ? ` (${r.times} veces)` : ""}`);
  }

  if (d.closingNotes?.trim()) lines.push("", `Nota del cierre: ${d.closingNotes.trim()}`);

  return lines.join("\n");
}

/** Same text without the WhatsApp bold marks, for e-mail or plain notes. */
export function plainSummary(message: string): string {
  return message.replace(/\*/g, "");
}
