"use client";

import { Copy, Mail, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { plainSummary } from "../domain/daily-summary";

/**
 * The day's summary ready to send to the owners. WhatsApp opens with the text
 * written and asks who to send it to (a person or the owners' group); nothing
 * is sent until the user presses send there.
 */
export function DailySummaryCard({ message, subject, partial }: { message: string; subject: string; partial: boolean }) {
  const plain = plainSummary(message);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Resumen copiado. Pégalo donde quieras enviarlo.");
    } catch {
      toast.error("No se pudo copiar. Abre “Ver el mensaje” y cópialo a mano.");
    }
  }

  return (
    <Card className="no-print">
      <CardHeader>
        <CardTitle>{partial ? "Resumen parcial para los dueños" : "Resumen del día para los dueños"}</CardTitle>
        <CardDescription>
          Ventas, diferencias de caja, gastos, productos por comprar y lo que pidieron y no había, en un solo mensaje.
          {partial ? " La caja sigue abierta: los números todavía pueden cambiar." : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button size="lg" render={<a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" />}>
            <MessageCircle data-icon="inline-start" />
            Enviar por WhatsApp
          </Button>
          <Button size="lg" variant="outline" render={<a href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plain)}`} />}>
            <Mail data-icon="inline-start" />
            Enviar por correo
          </Button>
          <Button size="lg" variant="outline" onClick={copy}>
            <Copy data-icon="inline-start" />
            Copiar
          </Button>
        </div>
        <details className="rounded-lg border">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium select-none">Ver el mensaje</summary>
          <pre className="text-muted-foreground border-t px-3 py-2 font-sans text-sm whitespace-pre-wrap">{plain}</pre>
        </details>
      </CardContent>
    </Card>
  );
}
