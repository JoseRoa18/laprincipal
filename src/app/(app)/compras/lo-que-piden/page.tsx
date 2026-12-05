import { ClipboardPen, MessageCircle } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth-guards";
import { businessDate, formatDate, formatDateTime, formatQty } from "@/lib/format";
import { D } from "@/lib/money";
import { describeRange, parseDateRange } from "@/modules/reporting/domain/date-range";
import { ExportButton } from "@/modules/reporting/ui/export-button";
import { KpiCard } from "@/modules/reporting/ui/kpi-card";
import { PeriodFilter } from "@/modules/reporting/ui/period-filter";
import { getRequestsReport } from "@/modules/requests/infrastructure/queries";
import { RequestDeleteButton } from "@/modules/requests/ui/request-delete-button";
import { whatsappPhone } from "@/modules/sales/application/labels";
import { getCompanySettings } from "@/modules/settings/infrastructure/settings";

export const metadata = { title: "Lo que piden y no hay" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProductRequestsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireRole("admin", "warehouse");
  const isAdmin = user.role === "admin";
  const params = await searchParams;
  const today = businessDate();
  const range = parseDateRange(params, today, "last_30");
  const [report, company] = await Promise.all([getRequestsReport(range), getCompanySettings()]);

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/compras", label: "Volver a compras" }}
        title="Lo que piden y no hay"
        description={`Repuestos que los clientes pidieron y no había · ${describeRange(range)}`}
        actions={isAdmin ? <ExportButton report="requests" params={{ from: range.from, to: range.to, preset: range.preset === "custom" ? undefined : range.preset }} disabled={report.total === 0} /> : null}
      />

      <PeriodFilter range={range} today={today} />

      {report.total === 0 ? (
        <EmptyState
          icon={ClipboardPen}
          title="Aún no hay nada anotado en este período"
          description="Cuando un cliente pida algo que no hay, toca “No lo tenemos” en Vender o en Consultar precio. Aquí sale qué es lo que más piden, para decidir qué traer."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Veces que pidieron" value={report.total} hint="Anotaciones en el período" />
            <KpiCard label="Repuestos distintos" value={report.items} />
            <KpiCard label="No están en el catálogo" value={report.notInCatalog} hint="Productos que la tienda no maneja todavía" />
            <KpiCard label="Del catálogo, agotados" value={report.outOfStock} hint="Se manejan, pero no había" />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Lo más pedido</CardTitle>
              <CardDescription>Lo mismo escrito con otras mayúsculas o acentos cuenta junto. Lo que más veces pidieron va primero.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Repuesto</TableHead>
                    <TableHead className="text-right">Veces</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Unidades</TableHead>
                    <TableHead className="hidden md:table-cell">Última vez</TableHead>
                    <TableHead className="text-right">Hay ahora</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.ranking.map((r) => (
                    <TableRow key={r.key}>
                      <TableCell className="whitespace-normal">
                        {r.productId ? (
                          <Link href={`/productos/${r.productId}`} className="font-medium underline-offset-4 hover:underline">
                            {r.label}
                          </Link>
                        ) : (
                          <span className="font-medium">{r.label}</span>
                        )}
                        <div className="text-muted-foreground text-xs">{r.productId ? r.sku : "No está en el catálogo"}</div>
                      </TableCell>
                      <TableCell className="text-right text-base font-semibold tabular-nums">{r.times}</TableCell>
                      <TableCell className="hidden text-right tabular-nums md:table-cell">{formatQty(r.units, 3)}</TableCell>
                      <TableCell className="hidden tabular-nums md:table-cell">{formatDate(r.lastAt)}</TableCell>
                      <TableCell className="text-right">
                        {r.stock === null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : D(r.stock).gt(0) ? (
                          <Badge variant="outline">Ya hay {formatQty(r.stock, r.unitDecimals)}</Badge>
                        ) : (
                          <Badge variant="secondary">Agotado</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Anotaciones</CardTitle>
              <CardDescription>
                {report.total > report.recent.length ? `Las ${report.recent.length} más recientes de ${report.total}.` : "De la más reciente a la más antigua."}
                {isAdmin ? " Con el cliente, cuando se anotó, para avisarle al llegar la mercancía." : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Pidieron</TableHead>
                    <TableHead className="text-right">Cant.</TableHead>
                    {isAdmin ? <TableHead className="hidden md:table-cell">Cliente</TableHead> : null}
                    <TableHead className="hidden lg:table-cell">Anotó</TableHead>
                    {isAdmin ? <TableHead className="w-10" /> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.recent.map((r) => {
                    const wa = isAdmin ? whatsappPhone(r.customerPhone) : null;
                    const customer = isAdmin && r.customerName ? (
                      <>
                        {r.customerName}
                        {r.customerPhone ? (
                          <span className="text-muted-foreground block text-xs">
                            {wa ? (
                              <a
                                href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${r.customerName}, le escribimos de ${company.name}: ya llegó ${r.description}.`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-foreground inline-flex items-center gap-1 underline underline-offset-4"
                              >
                                <MessageCircle className="size-3.5" aria-hidden="true" />
                                {r.customerPhone}
                              </a>
                            ) : (
                              r.customerPhone
                            )}
                          </span>
                        ) : null}
                      </>
                    ) : null;
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="tabular-nums">{formatDateTime(r.createdAt)}</TableCell>
                        <TableCell className="whitespace-normal">
                          <div className="font-medium">{r.description}</div>
                          {r.sku ? <div className="text-muted-foreground text-xs">{r.sku}</div> : null}
                          {r.notes ? <div className="text-muted-foreground text-xs">{r.notes}</div> : null}
                          {customer ? <div className="mt-1 text-xs md:hidden">{customer}</div> : null}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatQty(r.quantity, 3)}</TableCell>
                        {isAdmin ? <TableCell className="hidden whitespace-normal md:table-cell">{customer ?? <span className="text-muted-foreground">—</span>}</TableCell> : null}
                        <TableCell className="hidden lg:table-cell">{r.createdByName}</TableCell>
                        {isAdmin ? (
                          <TableCell className="text-right">
                            <RequestDeleteButton id={r.id} label={r.description} />
                          </TableCell>
                        ) : null}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
