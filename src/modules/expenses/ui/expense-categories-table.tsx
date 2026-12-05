"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Tags } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { createExpenseCategoryAction, setExpenseCategoryActiveAction, updateExpenseCategoryAction } from "@/app/(app)/gastos/actions";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { callAction, toastActionError } from "@/lib/action-client";
import { applyFieldErrors } from "@/modules/core/ui/form-errors";
import { expenseCategorySchema, type ExpenseCategoryData, type ExpenseCategoryInput } from "../domain/forms";

export interface ExpenseCategoryListRow {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

type DialogState = { mode: "create" } | { mode: "edit"; category: ExpenseCategoryListRow };

export function ExpenseCategoriesTable({ categories }: { categories: ExpenseCategoryListRow[] }) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const openCreate = () => setDialog({ mode: "create" });
  const nextSortOrder = categories.filter((c) => c.sortOrder < 99).reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          {categories.length} {categories.length === 1 ? "tipo de gasto" : "tipos de gasto"}
        </p>
        <Button size="lg" onClick={openCreate}>
          <Plus data-icon="inline-start" />
          Nuevo tipo
        </Button>
      </div>

      {categories.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="Todavía no hay tipos de gasto"
          description="Crea tipos como Alquiler, Sueldos o Fletes para poder sumar los gastos por tipo."
          action={<Button onClick={openCreate}>Nuevo tipo</Button>}
        />
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead className="hidden text-right md:table-cell">Orden</TableHead>
                <TableHead>Activo</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => (
                <CategoryRow key={category.id} category={category} onEdit={() => setDialog({ mode: "edit", category })} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {dialog ? (
        <CategoryDialog key={dialog.mode === "edit" ? dialog.category.id : "new"} state={dialog} nextSortOrder={nextSortOrder} onClose={() => setDialog(null)} />
      ) : null}
    </div>
  );
}

function CategoryRow({ category, onEdit }: { category: ExpenseCategoryListRow; onEdit: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [row, setOptimistic] = useOptimistic(category);

  function setActive(checked: boolean) {
    startTransition(async () => {
      setOptimistic({ ...category, isActive: checked });
      const result = await callAction(() => setExpenseCategoryActiveAction(category.id, checked));
      if (result.ok) {
        toast.success(checked ? "Tipo de gasto activado" : "Tipo de gasto desactivado");
        router.refresh();
      } else {
        toastActionError(result.error);
      }
    });
  }

  return (
    <TableRow className={row.isActive ? undefined : "text-muted-foreground"}>
      <TableCell className="font-medium whitespace-normal">{row.name}</TableCell>
      <TableCell className="hidden text-right tabular-nums md:table-cell">{row.sortOrder}</TableCell>
      <TableCell>
        <Switch checked={row.isActive} disabled={pending} onCheckedChange={(checked) => setActive(checked)} aria-label={`${row.name} activo`} />
      </TableCell>
      <TableCell className="text-right">
        <Button variant="outline" size="sm" onClick={onEdit}>
          Editar
        </Button>
      </TableCell>
    </TableRow>
  );
}

function CategoryDialog({ state, nextSortOrder, onClose }: { state: DialogState; nextSortOrder: number; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const editing = state.mode === "edit" ? state.category : null;

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<ExpenseCategoryInput, unknown, ExpenseCategoryData>({
    resolver: zodResolver(expenseCategorySchema),
    defaultValues: editing ? { name: editing.name, sortOrder: editing.sortOrder, isActive: editing.isActive } : { name: "", sortOrder: nextSortOrder, isActive: true },
  });

  const onSubmit = handleSubmit((data) => {
    startTransition(async () => {
      const result = await callAction(() => (editing ? updateExpenseCategoryAction(editing.id, data) : createExpenseCategoryAction(data)));
      if (result.ok) {
        toast.success(editing ? "Tipo de gasto actualizado" : "Tipo de gasto creado");
        onClose();
        router.refresh();
      } else {
        applyFieldErrors(result, setError);
        toastActionError(result.error);
      }
    });
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        <form onSubmit={onSubmit} className="contents" noValidate>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de gasto" : "Nuevo tipo de gasto"}</DialogTitle>
            <DialogDescription>Los gastos se suman por tipo en Gastos y en el reporte de ganancia neta.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-[1fr_auto] gap-3">
            <Field data-invalid={Boolean(errors.name) || undefined}>
              <FieldLabel htmlFor="expense-category-name">Nombre</FieldLabel>
              <Input
                id="expense-category-name"
                autoFocus
                placeholder="Ej. Vigilancia"
                className="h-11 text-base"
                aria-invalid={Boolean(errors.name) || undefined}
                {...register("name")}
              />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field data-invalid={Boolean(errors.sortOrder) || undefined} className="w-24">
              <FieldLabel htmlFor="expense-category-order">Orden</FieldLabel>
              <Input
                id="expense-category-order"
                type="number"
                inputMode="numeric"
                min={0}
                max={9999}
                step={1}
                className="h-11 text-base"
                aria-invalid={Boolean(errors.sortOrder) || undefined}
                {...register("sortOrder")}
              />
              <FieldError errors={[errors.sortOrder]} />
            </Field>
          </div>
          <FieldDescription>El orden define la posición en la lista al registrar un gasto.</FieldDescription>

          {editing ? (
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Field orientation="horizontal">
                  <Switch id="expense-category-active" checked={Boolean(field.value)} onCheckedChange={(checked) => field.onChange(checked)} />
                  <FieldContent>
                    <FieldLabel htmlFor="expense-category-active">Activo</FieldLabel>
                    <FieldDescription>Los tipos inactivos no aparecen al registrar gastos, pero los ya registrados se conservan.</FieldDescription>
                  </FieldContent>
                </Field>
              )}
            />
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Guardando..." : editing ? "Guardar" : "Crear tipo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
