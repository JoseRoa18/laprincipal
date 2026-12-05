import { UsersRound } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth-guards";
import { businessDate, formatPct, formatQty } from "@/lib/format";
import { D } from "@/lib/money";
import { NO_OWNER_PARAM } from "@/modules/catalog/domain/list-filters";
import { describeRange, parseDateRange } from "@/modules/reporting/domain/date-range";
import { getOwnersReport, NO_OWNER, type OwnerRow } from "@/modules/reporting/infrastructure/owners-report";
import { ExportButton } from "@/modules/reporting/ui/export-button";
import { KpiCard } from "@/modules/reporting/ui/kpi-card";
import { ParamSelect } from "@/modules/reporting/ui/param-select";
import { PeriodFilter } from "@/modules/reporting/ui/period-filter";
import { ShareBar } from "@/modules/reporting/ui/share-bar";

export const metadata = { title: "Cuentas por dueño" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PRODUCT_LIMIT = 200;
const ownerKey = (r: { ownerId: string | null }) => r.ownerId ?? NO_OWNER;

function SoldCells({ r }: { r: OwnerRow }) {
  return (
    <>
      <TableCell className="hidden text-right tabular-nums md:table-cell">{formatQty(r.units, 3)}</TableCell>
      <TableCell className="text-right">
        <Money value={r.total} />
      </TableCell>
      <TableCell className="hidden text-right lg:table-cell">
        <Money value={r.tax} />
      </TableCell>
      <TableCell className="hidden text-right md:table-cell">
        <Money value={r.cost} />
      </TableCell>
      <TableCell className="text-right">
        <Money value={r.profit} colored />
      </TableCell>
      <TableCell className="hidden text-right tabular-nums md:table-cell">{r.profitPct === null ? "—" : formatPct(r.profitPct)}</TableCell>
    </>
  );
}

function StockCells({ r }: { r: OwnerRow }) {
  return (
    <>
      <TableCell className="hidden text-right tabular-nums md:table-cell">{r.stockProducts}</TableCell>
      <TableCell className="text-right tabular-nums">{formatQty(r.stockUnits, 3)}</TableCell>
      <TableCell className="text-right">
        <Money value={r.stockCost} />
      </TableCell>
      <TableCell className="hidden text-right md:table-cell">
        <Money value={r.stockPrice} />
      </TableCell>
    </>
  );
}

export default async function OwnersReportPage({ searchParams }: { searchParams: SearchParams }) {
  await requireRole("admin");
  const params = await searchParams;
  const today = businessDate();
  const range = parseDateRange(params, today);
  const ownerParam = Array.isArray(params.dueno) ? params.dueno[0] : params.dueno;
  const base = await getOwnersReport(range, { productLimit: PRODUCT_LIMIT + 1 });
  const owner = base.owners.some((o) => ownerKey(o) === ownerParam) ? ownerParam : undefined;
  const report = owner ? await getOwnersReport(range, { owner, productLimit: PRODUCT_LIMIT + 1 }) : base;

  const products = report.products.slice(0, PRODUCT_LIMIT);
  const truncated = report.products.length > PRODUCT_LIMIT;
  const hasAnything = report.owners.length > 0;
  const soldWithoutCost = D(report.totals.unitsWithoutCost).gt(0);
  const stockWithoutCost = report.totals.stockWithoutCost > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/reportes", label: "Volver a reportes" }}
        title="Cuentas por dueño"
        description={`Lo vendido de la mercancía de cada dueño y lo que le queda · ${describeRange(range)}`}
        actions={<ExportButton report="owners" params={{ from: range.from, to: range.to }} disabled={!hasAnything} />}
      />

      <PeriodFilter range={range} today={today} />

      {!hasAnything ? (
        <EmptyState
          icon={UsersRound}
          title="No hay dueños de mercancía"
          description="Cada producto dice de quién es en su ficha. Cuando haya productos con dueño, aquí salen sus cuentas."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {report.owners.map((o) => (
              <KpiCard
                key={ownerKey(o)}
                label={o.name}
                value={<Money value={o.profit} colored />}
                hint={
                  <>
                    Ganancia del período · vendió <Money value={o.total} /> · le quedan <Money value={o.stockCost} /> en mercancía
                  </>
                }
              />
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Vendido en el período</CardTitle>
              <CardDescription>
                Vendido es lo que pagó el cliente, con IVA. Ganancia es lo vendido sin IVA menos el costo de esas piezas. Las devoluciones ya están descontadas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!report.hasSales ? (
                <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">Aún no hay ventas en este período. Cambia el período para ver lo vendido.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Dueño</TableHead>
                      <TableHead className="hidden w-1/6 lg:table-cell">Parte de lo vendido</TableHead>
                      <TableHead className="hidden text-right md:table-cell">Unidades</TableHead>
                      <TableHead className="text-right">Vendido</TableHead>
                      <TableHead className="hidden text-right lg:table-cell">IVA</TableHead>
                      <TableHead className="hidden text-right md:table-cell">Costo</TableHead>
                      <TableHead className="text-right">Ganancia</TableHead>
                      <TableHead className="hidden text-right md:table-cell">Ganancia %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.owners.map((o) => (
                      <TableRow key={ownerKey(o)}>
                        <TableCell className="font-medium whitespace-normal">
                          {o.name}
                          <div className="text-muted-foreground text-xs font-normal lg:hidden">{formatPct(o.share)} de lo vendido</div>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <div className="flex items-center gap-2">
                            <ShareBar pct={o.share} />
                            <span className="text-muted-foreground w-12 shrink-0 text-right text-xs tabular-nums">{formatPct(o.share)}</span>
                          </div>
                        </TableCell>
                        <SoldCells r={o} />
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell>Total</TableCell>
                      <TableCell className="hidden lg:table-cell" />
                      <SoldCells r={report.totals} />
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
              {soldWithoutCost ? (
                <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
                  {formatQty(report.totals.unitsWithoutCost, 3)} unidades se vendieron sin costo registrado: cuentan con costo 0 y su ganancia se ve más alta de lo real.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Lo que le queda a cada uno</CardTitle>
              <CardDescription>Existencia de hoy, sin importar el período. Al costo promedio y al precio público con IVA.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dueño</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Productos</TableHead>
                    <TableHead className="text-right">Unidades</TableHead>
                    <TableHead className="text-right">Valor al costo</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Valor a precio de venta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.owners.map((o) => (
                    <TableRow key={ownerKey(o)}>
                      <TableCell className="font-medium whitespace-normal">
                        <Link href={`/productos?dueno=${o.ownerId ?? NO_OWNER_PARAM}`} className="underline-offset-4 hover:underline">
                          {o.name}
                        </Link>
                      </TableCell>
                      <StockCells r={o} />
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total</TableCell>
                    <StockCells r={report.totals} />
                  </TableRow>
                </TableFooter>
              </Table>
              {stockWithoutCost ? (
                <p className="text-muted-foreground mt-3 text-sm">
                  {report.totals.stockWithoutCost} {report.totals.stockWithoutCost === 1 ? "producto con existencia no tiene" : "productos con existencia no tienen"} costo registrado: valen 0 en
                  “Valor al costo” hasta que se les ponga.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {base.hasSales ? (
            <Card>
              <CardHeader>
                <CardTitle>Detalle por producto</CardTitle>
                <CardDescription>
                  {truncated ? `Los ${PRODUCT_LIMIT} productos con más ganancia; el Excel los trae todos.` : "Productos vendidos en el período, del que más ganancia dejó al que menos."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <ParamSelect param="dueno" label="Dueño" options={base.owners.map((o) => ({ value: ownerKey(o), label: o.name }))} />
                {products.length === 0 ? (
                  <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">Ese dueño no vendió nada en este período.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead className="hidden md:table-cell">Dueño</TableHead>
                        <TableHead className="hidden text-right md:table-cell">Unidades</TableHead>
                        <TableHead className="text-right">Vendido</TableHead>
                        <TableHead className="hidden text-right md:table-cell">Costo</TableHead>
                        <TableHead className="text-right">Ganancia</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {products.map((p) => (
                        <TableRow key={p.productId}>
                          <TableCell className="whitespace-normal">
                            <Link href={`/productos/${p.productId}`} className="font-medium underline-offset-4 hover:underline">
                              {p.name}
                            </Link>
                            <div className="text-muted-foreground text-xs">
                              {p.sku}
                              <span className="md:hidden"> · {p.ownerName}</span>
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">{p.ownerName}</TableCell>
                          <TableCell className="hidden text-right tabular-nums md:table-cell">{formatQty(p.units, 3)}</TableCell>
                          <TableCell className="text-right">
                            <Money value={p.total} />
                          </TableCell>
                          <TableCell className="hidden text-right md:table-cell">
                            <Money value={p.cost} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Money value={p.profit} colored />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Cómo leer estas cuentas</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm">
                <li>El dueño es el que tiene el producto hoy en su ficha. Si le cambias el dueño a un producto, sus ventas anteriores pasan al nuevo dueño.</li>
                <li>La ganancia de aquí es antes de gastos. Los gastos del negocio (alquiler, sueldos, fletes) no se reparten entre dueños: están en Gastos y en Ganancia neta.</li>
                <li>El total de ganancia coincide con el reporte de Margen bruto del mismo período.</li>
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
