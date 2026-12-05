import { PageHeader } from "@/components/app/page-header";
import { requireRole } from "@/lib/auth-guards";
import { listExpenseCategories } from "@/modules/expenses/infrastructure/queries";
import { ExpenseCategoriesTable } from "@/modules/expenses/ui/expense-categories-table";

export const metadata = { title: "Tipos de gasto" };

export default async function ExpenseCategoriesPage() {
  await requireRole("admin");
  const categories = await listExpenseCategories();

  return (
    <div className="space-y-4">
      <PageHeader back={{ href: "/gastos", label: "Volver a gastos" }} title="Tipos de gasto" description="En qué se va el dinero del negocio: alquiler, sueldos, servicios, fletes…" />
      <ExpenseCategoriesTable categories={categories} />
    </div>
  );
}
