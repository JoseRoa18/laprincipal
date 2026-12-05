import { Scale } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth-guards";
import { businessDate, formatMoney, formatPct } from "@/lib/format";
import { D } from "@/lib/money";
import { describeRange, parseDateRange, rangeQuery } from "@/modules/reporting/domain/date-range";
import { getNetResultReport } from "@/modules/reporting/infrastructure/net-result-report";
import { ExportButton } from "@/modules/reporting/ui/export-button";
import { KpiCard } from "@/modules/reporting/ui/kpi-card";
import { PeriodFilter } from "@/modules/reporting/ui/period-filter";

export const metadata = { title: "Ganancia neta" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function Line({ label, value, strong, minus, hint }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; minus?: boolean; hint?: string }) {
  return (
    <TableRow className={strong ? "bg-muted/40 font-semibold" : undefined}>
      <TableCell className="whitespace-normal">
        <span className={strong ? undefined : "pl-3"}>
          {minus ? <span className="text-muted-foreground mr-1.5">−</span> : null}
          {label}
        </span>
        {hint ? <span className="text-muted-foreground ml-2 text-xs font-normal">{hint}</span> : null}
      </TableCell>
      <TableCell className="text-right">{value}</TableCell>
    </TableRow>
  );
}

export default async function NetResultPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("admin");
  const params = await searchParams;
  const today = businessDate();
  const range = parseDateRange(params, today);
  const report = await getNetResultReport(range);
  const hasData = !D(report.salesTotal).isZero() || report.expenseCount > 0;
  const query = rangeQuery(range);
  const loss = D(report.netProfit).isNegative();

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/reportes", label: "Volver a reportes" }}
        title="Ganancia neta"
        description={`Lo que queda después del costo de la mercancía y de los gastos · ${describeRange(range)}`}
        actions={
          <>
            <Button variant="outline" render={<Link href={`/gastos?${query}`} />}>
              Ver gastos
            </Button>
            <ExportButton report="net_result" params={{ from: range.from, to: range.to }} disabled={!hasData} />
          </>
        }
      />

      <PeriodFilter range={range} today={today} />

      {!hasData ? (
        <EmptyState
          icon={Scale}
          title="Aún no hay ventas ni gastos en este período"
          description="Cambia el período, o registra los gastos del negocio en Gastos para ver cuánto queda."
          action={<Button render={<Link href="/gastos" />}>Ir a gastos</Button>}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Ingresos sin IVA" value={<Money value={report.revenue} />} hint="Lo cobrado menos el IVA incluido" />
            <KpiCard
              label="Margen bruto"
              value={<Money value={report.grossMargin} colored />}
              hint={report.grossMarginPct === null ? "Sin ventas en el período" : `${formatPct(report.grossMarginPct)} de los ingresos`}
            />
            <KpiCard label="Gastos" value={<Money value={report.totalExpenses} />} hint={`${report.expenseCount} ${report.expenseCount === 1 ? "gasto registrado" : "gastos registrados"}`} />
            <KpiCard
              label={loss ? "Pérdida neta" : "Ganancia neta"}
              value={<Money value={report.netProfit} colored />}
              hint={report.netMarginPct === null ? "Margen bruto menos gastos" : `${formatPct(report.netMarginPct)} de los ingresos`}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Cómo se llega a la ganancia</CardTitle>
              <CardDescription>Todo en dólares. Las devoluciones ya están descontadas.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableBody>
                  <Line label="Ventas del período" hint="con IVA" value={<Money value={report.salesTotal} />} />
                  <Line minus label="IVA incluido en los precios" value={<Money value={report.tax} />} />
                  <Line strong label="Ingresos sin IVA" value={<Money value={report.revenue} />} />
                  <Line minus label="Costo de lo vendido" hint="costo promedio al momento de cada venta" value={<Money value={report.cost} />} />
                  <Line
                    strong
                    label="Margen bruto"
                    hint={report.grossMarginPct === null ? undefined : formatPct(report.grossMarginPct)}
                    value={<Money value={report.grossMargin} colored />}
                  />
                  {report.expenses.length === 0 ? (
                    <Line minus label="Gastos" hint="ninguno registrado en el período" value={<Money value={0} />} />
                  ) : (
                    report.expenses.map((e) => (
                      <Line
                        key={e.categoryId}
                        minus
                        label={
                          <Link href={`/gastos?${rangeQuery(range, { tipo: e.categoryId })}`} className="underline-offset-4 hover:underline">
                            {e.name}
                          </Link>
                        }
                        hint={`${e.count} ${e.count === 1 ? "gasto" : "gastos"}`}
                        value={<Money value={e.amountUsd} />}
                      />
                    ))
                  )}
                  {report.expenses.length > 1 ? <Line strong label="Total de gastos" value={<Money value={report.totalExpenses} />} /> : null}
                  <TableRow className="bg-muted/60 text-base font-semibold">
                    <TableCell>
                      {loss ? "Pérdida neta" : "Ganancia neta"}
                      {report.netMarginPct === null ? null : <span className="text-muted-foreground ml-2 text-xs font-normal">{formatPct(report.netMarginPct)} de los ingresos</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={report.netProfit} colored />
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Qué cuenta y qué no</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm">
                <li>La mercancía que compras no es un gasto aquí: cuenta como costo cuando la pieza se vende.</li>
                <li>Un producto vendido sin costo registrado cuenta con costo 0, así que su ganancia se ve más alta de lo real.</li>
                <li>Solo cuentan los gastos anotados en Gastos. Un retiro de caja sin tipo de gasto (un depósito, cambio) no es un gasto.</li>
                {D(report.adjustmentsNet).isZero() ? null : (
                  <li>
                    Los ajustes de inventario del período suman {formatMoney(report.adjustmentsNet, "USD", { signed: true })} a costo y no están restados aquí, porque incluyen correcciones de
                    conteo y cargas de inventario. Míralos en{" "}
                    <Link href={`/reportes/ajustes?${query}`} className="text-foreground underline underline-offset-4">
                      Ajustes y mermas
                    </Link>
                    .
                  </li>
                )}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
