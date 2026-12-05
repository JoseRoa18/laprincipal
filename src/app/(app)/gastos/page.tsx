import { HandCoins, Tags } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth-guards";
import { businessDate, formatMoney, formatPct } from "@/lib/format";
import { sum } from "@/lib/money";
import { getOpenCashSession } from "@/modules/cash/application/session";
import { listSessionCurrencies } from "@/modules/cash/application/session-summary";
import { listCurrencies } from "@/modules/currency/infrastructure/rates";
import { getExpensesSummary, listExpenseCategories, listExpenses } from "@/modules/expenses/infrastructure/queries";
import { ExpenseDeleteButton } from "@/modules/expenses/ui/expense-delete-button";
import { ExpenseDialog } from "@/modules/expenses/ui/expense-dialog";
import { describeRange, formatDay, parseDateRange, rangeQuery } from "@/modules/reporting/domain/date-range";
import { ExportButton } from "@/modules/reporting/ui/export-button";
import { KpiCard } from "@/modules/reporting/ui/kpi-card";
import { ParamSelect } from "@/modules/reporting/ui/param-select";
import { PeriodFilter } from "@/modules/reporting/ui/period-filter";
import { ShareBar } from "@/modules/reporting/ui/share-bar";

export const metadata = { title: "Gastos" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const LIST_LIMIT = 300;

export default async function ExpensesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("admin");
  const params = await searchParams;
  const today = businessDate();
  const range = parseDateRange(params, today);
  const categoryParam = Array.isArray(params.tipo) ? params.tipo[0] : params.tipo;

  const [categories, currencies, session] = await Promise.all([listExpenseCategories(), listCurrencies(), getOpenCashSession()]);
  const categoryId = categories.some((c) => c.id === categoryParam) ? categoryParam : undefined;
  const [summary, list, drawerCurrencies] = await Promise.all([
    getExpensesSummary(range),
    listExpenses(range, { categoryId, limit: LIST_LIMIT }),
    session ? listSessionCurrencies(session.id) : Promise.resolve([]),
  ]);

  const activeCategories = categories.filter((c) => c.isActive);
  const top = summary.byCategory[0];
  const filteredName = categories.find((c) => c.id === categoryId)?.name;
  const listTotalUsd = sum(list.rows.map((r) => r.amountUsd));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gastos"
        description={`Lo que el negocio gasta y no es mercancía · ${describeRange(range)}`}
        actions={
          <>
            <Button variant="outline" render={<Link href="/gastos/tipos" />}>
              <Tags data-icon="inline-start" />
              Tipos de gasto
            </Button>
            <ExportButton report="expenses" params={{ from: range.from, to: range.to, tipo: categoryId }} disabled={summary.count === 0} />
            {activeCategories.length > 0 ? (
              <ExpenseDialog
                categories={activeCategories.map((c) => ({ id: c.id, name: c.name }))}
                currencies={currencies.map((c) => ({ code: c.code, symbol: c.symbol }))}
                drawer={session ? { number: session.number, currencies: drawerCurrencies.map((c) => c.code) } : null}
                today={today}
              />
            ) : null}
          </>
        }
      />

      <PeriodFilter range={range} today={today} />

      {activeCategories.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="No hay tipos de gasto activos"
          description="Activa o crea al menos un tipo (Alquiler, Sueldos, Fletes…) para poder registrar gastos."
          action={<Button render={<Link href="/gastos/tipos" />}>Ir a tipos de gasto</Button>}
        />
      ) : summary.count === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="Aún no hay gastos en este período"
          description="Registra aquí el alquiler, los sueldos, los servicios y los fletes. Con eso el reporte de ganancia neta dice cuánto queda de verdad."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Total gastado" value={<Money value={summary.totalUsd} />} hint={`${summary.count} ${summary.count === 1 ? "gasto" : "gastos"} en el período`} />
            <KpiCard label="Mayor gasto" value={top ? <Money value={top.amountUsd} /> : "—"} hint={top ? `${top.name} · ${formatPct(top.share)} del total` : undefined} />
            <KpiCard label="Pagado con la caja" value={<Money value={summary.drawerUsd} />} hint="Salió como retiro de efectivo" />
            <KpiCard
              label="Ganancia neta"
              value={
                <Link href={`/reportes/resultado?${rangeQuery(range)}`} className="text-base font-medium underline underline-offset-4">
                  Ver el reporte
                </Link>
              }
              hint="Margen de las ventas menos estos gastos"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Por tipo de gasto</CardTitle>
              <CardDescription>Todo en dólares, con la tasa del día de cada gasto.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Gastos</TableHead>
                    <TableHead className="hidden w-1/3 md:table-cell">Parte del total</TableHead>
                    <TableHead className="text-right">%</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.byCategory.map((c) => (
                    <TableRow key={c.categoryId}>
                      <TableCell className="font-medium whitespace-normal">
                        <Link href={`/gastos?${rangeQuery(range, { tipo: c.categoryId })}`} className="underline-offset-4 hover:underline">
                          {c.name}
                        </Link>
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{c.count}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <ShareBar pct={c.share} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatPct(c.share)}</TableCell>
                      <TableCell className="text-right">
                        <Money value={c.amountUsd} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total</TableCell>
                    <TableCell className="hidden text-right tabular-nums md:table-cell">{summary.count}</TableCell>
                    <TableCell className="hidden md:table-cell" />
                    <TableCell className="text-right tabular-nums">{formatPct(100)}</TableCell>
                    <TableCell className="text-right">
                      <Money value={summary.totalUsd} />
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Detalle</CardTitle>
              <CardDescription>
                {filteredName ? `Solo ${filteredName}. ` : ""}
                {list.total > list.rows.length ? `Se muestran los ${list.rows.length} más recientes de ${list.total}; el Excel los trae todos.` : "Del más reciente al más antiguo."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <ParamSelect param="tipo" label="Tipo" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
              {list.rows.length === 0 ? (
                <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">No hay gastos de ese tipo en este período.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Gasto</TableHead>
                      <TableHead className="hidden md:table-cell">Pagado con</TableHead>
                      <TableHead className="hidden lg:table-cell">Registró</TableHead>
                      <TableHead className="text-right">Monto</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.rows.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="tabular-nums">{formatDay(e.expenseDate)}</TableCell>
                        <TableCell className="whitespace-normal">
                          <div className="font-medium">{e.categoryName}</div>
                          {e.description ? <div className="text-muted-foreground text-xs">{e.description}</div> : null}
                          <div className="text-muted-foreground text-xs md:hidden">{e.paidFromDrawer ? `Caja ${e.sessionNumber ?? ""}` : "Otro medio"}</div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {e.paidFromDrawer ? <Badge variant="secondary">Caja {e.sessionNumber ?? ""}</Badge> : <Badge variant="outline">Otro medio</Badge>}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">{e.createdByName}</TableCell>
                        <TableCell className="text-right">
                          <Money value={e.amountUsd} />
                          {e.currencyCode !== "USD" ? <div className="text-muted-foreground text-xs tabular-nums">{formatMoney(e.amount, e.currencyCode)}</div> : null}
                        </TableCell>
                        <TableCell className="text-right">
                          <ExpenseDeleteButton
                            id={e.id}
                            label={`${e.categoryName} del ${formatDay(e.expenseDate)} por ${formatMoney(e.amount, e.currencyCode)}`}
                            paidFromDrawer={e.paidFromDrawer}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  {list.total <= list.rows.length ? (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={2}>Total{filteredName ? ` de ${filteredName}` : ""}</TableCell>
                        <TableCell className="hidden md:table-cell" />
                        <TableCell className="hidden lg:table-cell" />
                        <TableCell className="text-right">
                          <Money value={listTotalUsd} />
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    </TableFooter>
                  ) : null}
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
