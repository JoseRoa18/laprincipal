"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { deleteProductRequestAction } from "@/app/(app)/compras/lo-que-piden/actions";
import { ConfirmButton } from "@/components/app/confirm-button";

export function RequestDeleteButton({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  return (
    <ConfirmButton
      title="¿Quitar esta anotación?"
      description={`“${label}” deja de contar en la lista. Úsalo si se anotó por error o si ya se resolvió.`}
      confirmLabel="Quitar"
      destructive
      variant="ghost"
      size="icon-sm"
      action={() => deleteProductRequestAction(id)}
      successMessage="Anotación quitada"
      onSuccess={() => router.refresh()}
    >
      <Trash2 />
      <span className="sr-only">Quitar anotación</span>
    </ConfirmButton>
  );
}
