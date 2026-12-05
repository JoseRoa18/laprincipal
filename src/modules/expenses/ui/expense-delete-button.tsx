"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { deleteExpenseAction } from "@/app/(app)/gastos/actions";
import { ConfirmButton } from "@/components/app/confirm-button";

export function ExpenseDeleteButton({ id, label, paidFromDrawer }: { id: string; label: string; paidFromDrawer: boolean }) {
  const router = useRouter();
  return (
    <ConfirmButton
      title="¿Eliminar este gasto?"
      description={
        paidFromDrawer
          ? `${label}. Deja de contar en los reportes. Si la caja con la que se pagó sigue abierta, el efectivo vuelve a ella como un ingreso; si ya se cerró, ese cierre no cambia.`
          : `${label}. Deja de contar en los reportes y queda registrado en la auditoría.`
      }
      confirmLabel="Eliminar"
      destructive
      variant="ghost"
      size="icon-sm"
      action={() => deleteExpenseAction(id)}
      successMessage="Gasto eliminado"
      onSuccess={() => router.refresh()}
    >
      <Trash2 />
      <span className="sr-only">Eliminar gasto</span>
    </ConfirmButton>
  );
}
