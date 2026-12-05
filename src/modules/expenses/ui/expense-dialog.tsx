"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { createExpenseAction } from "@/app/(app)/gastos/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { callAction, toastActionError } from "@/lib/action-client";
import { formatMoney } from "@/lib/format";
import { AmountInput } from "@/modules/cash/ui/amount-input";
import { applyFieldErrors } from "@/modules/core/ui/form-errors";
import { expenseFormSchema, type ExpenseForm } from "../domain/forms";

export interface ExpenseDialogProps {
  categories: Array<{ id: string; name: string }>;
  /** Every active currency. */
  currencies: Array<{ code: string; symbol: string }>;
  /** The open cash session, when there is one: the expense can be paid from it. */
  drawer: { number: string | null; currencies: string[] } | null;
  /** Today's business day (yyyy-MM-dd), computed on the server. */
  today: string;
}

const PAID_OPTION = "has-checked:border-primary has-checked:bg-primary/5 flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-disabled:cursor-not-allowed has-disabled:opacity-60";

export function ExpenseDialog({ categories, currencies, drawer, today }: ExpenseDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm<ExpenseForm>({
    resolver: zodResolver(expenseFormSchema),
    // How it was paid has no default on purpose: a wrong guess either invents a withdrawal or hides one.
    defaultValues: { categoryId: "", expenseDate: today, currencyCode: currencies[0]?.code ?? "USD", amount: "", description: "" },
  });
  const paidFrom = useWatch({ control, name: "paidFrom" });
  const currencyCode = useWatch({ control, name: "currencyCode" });
  const fromDrawer = paidFrom === "drawer";
  const currencyOptions = fromDrawer && drawer ? currencies.filter((c) => drawer.currencies.includes(c.code)) : currencies;
  const symbol = currencies.find((c) => c.code === currencyCode)?.symbol ?? "";

  const paidField = register("paidFrom", {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.value !== "drawer" || !drawer) return;
      // Cash leaves the drawer today, in a currency the drawer holds.
      setValue("expenseDate", today);
      if (!drawer.currencies.includes(getValues("currencyCode"))) setValue("currencyCode", drawer.currencies[0] ?? "USD");
    },
  });

  const onSubmit = handleSubmit((data) => {
    startTransition(async () => {
      const result = await callAction(() => createExpenseAction(data));
      if (result.ok) {
        toast.success(`Gasto registrado: ${formatMoney(result.data.amountUsd, "USD")}`);
        reset();
        setOpen(false);
        router.refresh();
      } else {
        applyFieldErrors(result, setError);
        toastActionError(result.error);
      }
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button size="lg" />}>
        <Plus data-icon="inline-start" />
        Registrar gasto
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>Registrar gasto</DialogTitle>
            <DialogDescription>Dinero que el negocio gastó y que no es mercancía: alquiler, sueldos, servicios, fletes…</DialogDescription>
          </DialogHeader>

          <Field data-invalid={Boolean(errors.categoryId) || undefined}>
            <FieldLabel htmlFor="expense-category">Tipo de gasto</FieldLabel>
            <NativeSelect id="expense-category" className="w-full [&>select]:h-11 [&>select]:text-base" aria-invalid={Boolean(errors.categoryId) || undefined} {...register("categoryId")}>
              <NativeSelectOption value="">Elige…</NativeSelectOption>
              {categories.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldError errors={[errors.categoryId]} />
          </Field>

          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium">¿Con qué se pagó?</legend>
            <label className={PAID_OPTION}>
              <input type="radio" value="drawer" disabled={!drawer} className="accent-primary mt-1 size-4 shrink-0" {...paidField} />
              <span>
                <span className="block font-medium">Con efectivo de la caja</span>
                <span className="text-muted-foreground block text-sm">
                  {drawer ? `Sale de la caja ${drawer.number ?? ""} como un retiro, hoy.` : "La caja está cerrada: no se puede sacar efectivo de ella."}
                </span>
              </span>
            </label>
            <label className={PAID_OPTION}>
              <input type="radio" value="other" className="accent-primary mt-1 size-4 shrink-0" {...paidField} />
              <span>
                <span className="block font-medium">Con otro medio</span>
                <span className="text-muted-foreground block text-sm">Transferencia, pago móvil, Zelle o dinero que no estaba en la caja.</span>
              </span>
            </label>
            <FieldError errors={[errors.paidFrom]} />
          </fieldset>

          <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-3">
            <Field data-invalid={Boolean(errors.currencyCode) || undefined}>
              <FieldLabel htmlFor="expense-currency">Moneda</FieldLabel>
              <NativeSelect id="expense-currency" className="w-full [&>select]:h-11" aria-invalid={Boolean(errors.currencyCode) || undefined} {...register("currencyCode")}>
                {currencyOptions.map((c) => (
                  <NativeSelectOption key={c.code} value={c.code}>
                    {c.code}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field data-invalid={Boolean(errors.amount) || undefined}>
              <FieldLabel htmlFor="expense-amount">Monto</FieldLabel>
              <AmountInput id="expense-amount" symbol={symbol} aria-invalid={Boolean(errors.amount)} {...register("amount")} />
              <FieldError errors={[errors.amount]} />
            </Field>
          </div>
          <FieldError errors={[errors.currencyCode]} />

          {fromDrawer ? null : (
            <Field data-invalid={Boolean(errors.expenseDate) || undefined}>
              <FieldLabel htmlFor="expense-date">Fecha del gasto</FieldLabel>
              <Input id="expense-date" type="date" max={today} className="h-11 w-full text-base sm:w-48" aria-invalid={Boolean(errors.expenseDate) || undefined} {...register("expenseDate")} />
              <FieldDescription>En bolívares o pesos se convierte a dólares con la tasa de ese día.</FieldDescription>
              <FieldError errors={[errors.expenseDate]} />
            </Field>
          )}

          <Field data-invalid={Boolean(errors.description) || undefined}>
            <FieldLabel htmlFor="expense-description">Detalle (opcional)</FieldLabel>
            <Input id="expense-description" placeholder="Ej. Alquiler de diciembre" className="h-11 text-base" aria-invalid={Boolean(errors.description) || undefined} {...register("description")} />
            <FieldError errors={[errors.description]} />
          </Field>

          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Guardando..." : "Registrar gasto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
