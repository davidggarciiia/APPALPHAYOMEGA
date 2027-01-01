import type { ServicioConBono } from "@alpha-omega/shared"

/** Cómo se nombra cada servicio dentro de una frase. */
export const SERVICIO_EN_FRASE: Record<ServicioConBono, { uno: string; varios: string }> = {
  entrenoPersonal: { uno: "entreno personal", varios: "entrenos personales" },
  masajeDeportivo: { uno: "masaje deportivo", varios: "masajes deportivos" },
}
