"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { recordProductRequestAction } from "@/app/(app)/vender/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { callAction, toastActionError } from "@/lib/action-client";
import { productRequestSchema, type MissingRequest } from "../domain/forms";

/**
 * "No lo tenemos": notes a spare part a customer asked for. Opens with what
 * was typed in the search (or the out-of-stock product) already filled in, so
 * it takes two taps while the customer is still at the counter.
 */
export function MissingRequestDialog({
  request,
  onClose,
  customer,
}: {
  /** null: closed. */
  request: MissingRequest | null;
  onClose: () => void;
  /** The customer being attended, when there is one: saved with the note to call them back. */
  customer?: { id: string; name: string } | null;
}) {
  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        {request ? <RequestForm key={`${request.productId ?? ""}:${request.description}`} request={request} customer={customer ?? null} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RequestForm({ request, customer, onClose }: { request: MissingRequest; customer: { id: string; name: string } | null; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [description, setDescription] = useState(request.description);
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fromCatalog = Boolean(request.productId);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = productRequestSchema.safeParse({ description, quantity, notes, productId: request.productId ?? null, customerId: customer?.id ?? null });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? "_")] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    startTransition(async () => {
      const result = await callAction(() => recordProductRequestAction(parsed.data));
      if (result.ok) {
        toast.success(`Anotado: ${result.data.description}`);
        onClose();
      } else {
        const fields = result.error.details?.fields;
        if (fields && typeof fields === "object") setErrors(fields as Record<string, string>);
        toastActionError(result.error);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <DialogHeader>
        <DialogTitle>Anotar lo que pidieron y no hay</DialogTitle>
        <DialogDescription>Queda en la lista de Compras para decidir qué traer. No reserva ni vende nada.</DialogDescription>
      </DialogHeader>

      {fromCatalog ? (
        <div className="bg-muted/50 rounded-lg p-3">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Producto agotado</p>
          <p className="font-medium">{request.description}</p>
        </div>
      ) : (
        <Field data-invalid={Boolean(errors.description) || undefined}>
          <FieldLabel htmlFor="request-description">¿Qué pidió el cliente?</FieldLabel>
          <Input
            id="request-description"
            autoFocus
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej. Capacitor 35 uF 440 V"
            className="h-11 text-base"
            maxLength={200}
            aria-invalid={Boolean(errors.description) || undefined}
          />
          <FieldError>{errors.description}</FieldError>
        </Field>
      )}

      <Field data-invalid={Boolean(errors.quantity) || undefined} className="w-32">
        <FieldLabel htmlFor="request-quantity">Cantidad</FieldLabel>
        <Input
          id="request-quantity"
          inputMode="decimal"
          autoComplete="off"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          onFocus={(e) => e.target.select()}
          className="h-11 text-center text-lg tabular-nums"
          aria-invalid={Boolean(errors.quantity) || undefined}
        />
        <FieldError>{errors.quantity}</FieldError>
      </Field>

      <Field data-invalid={Boolean(errors.notes) || undefined}>
        <FieldLabel htmlFor="request-notes">Nota (opcional)</FieldLabel>
        <Input
          id="request-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Marca, modelo del equipo o un teléfono para avisar"
          className="h-11 text-base"
          maxLength={300}
          aria-invalid={Boolean(errors.notes) || undefined}
        />
        <FieldError>{errors.notes}</FieldError>
        {customer ? <FieldDescription>Queda a nombre de {customer.name}, para avisarle cuando llegue.</FieldDescription> : null}
      </Field>

      <DialogFooter>
        <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Anotando..." : "Anotar"}
        </Button>
      </DialogFooter>
    </form>
  );
}
