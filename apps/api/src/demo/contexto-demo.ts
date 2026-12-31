import { ZONA_AGENDA } from "@alpha-omega/shared"

import { fechaSql, sumarDias } from "../agenda/fechas.js"
import { inicioEnMadrid } from "../disponibilidad/horario.js"
import type { PrismaService } from "../prisma/prisma.service.js"
import type { ApiDemo, Cuenta } from "./api-demo.js"
import type { Azar } from "./azar.js"

/** Quienes pueden entrar. Javier existe, pero está pendiente de activar. */
export const CLIENTES_ACTIVOS = [
  "lucia",
  "marcos",
  "sara",
  "nerea",
  "pablo",
  "carmen",
  "hugo",
  "elena",
  "ruben",
  "marta",
] as const
export type ClaveActiva = (typeof CLIENTES_ACTIVOS)[number]
export type ClaveCliente = ClaveActiva | "javier"

/** Lo que comparten todas las partes del sembrado. */
export type ContextoDemo = {
  api: ApiDemo
  prisma: PrismaService
  azar: Azar
  /** Hoy en Europe/Madrid, `AAAA-MM-DD`. Todas las fechas salen de aquí. */
  hoy: string
  entrenador: Cuenta
  nutricionista: Cuenta
  clientes: Record<ClaveActiva, Cuenta>
  ids: Record<ClaveCliente, string>
  /** Ejercicios publicados del catálogo por nombre normalizado. */
  ejercicios: Map<string, string>
}

/** `AAAA-MM-DD` de hoy según el reloj de Madrid. */
export function hoyEnMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_AGENDA }).format(new Date())
}

/** El instante en que el reloj de Madrid marca esa hora de ese día. */
export function instante(fecha: string, hora: number, minuto = 0): Date {
  const inicio = inicioEnMadrid(fecha, `${String(hora).padStart(2, "0")}:00`)
  return new Date(inicio.getTime() + minuto * 60_000)
}

/** Una marca de tiempo pasada: nunca después de ahora. */
export function antesDeAhora(momento: Date, margenMin = 5): Date {
  return new Date(Math.min(momento.getTime(), Date.now() - margenMin * 60_000))
}

/** Fecha relativa a hoy: `dia(ctx, -7)` es hace una semana. */
export function dia(ctx: Pick<ContextoDemo, "hoy">, desplazamiento: number): string {
  return sumarDias(ctx.hoy, desplazamiento)
}

/** 1 = lunes … 7 = domingo. */
export function diaDeLaSemana(fecha: string): number {
  return ((fechaSql(fecha).getUTCDay() + 6) % 7) + 1
}

/** Días entre dos fechas de calendario (`b` − `a`). */
export function diasEntre(a: string, b: string): number {
  return Math.round((fechaSql(b).getTime() - fechaSql(a).getTime()) / 86_400_000)
}

/** Unas pocas a la vez: contra una base remota, de una en una se haría eterno. */
export async function enTandas<T>(
  elementos: readonly T[],
  hacer: (elemento: T) => Promise<unknown>,
  tamano = 4,
): Promise<void> {
  for (let i = 0; i < elementos.length; i += tamano)
    await Promise.all(elementos.slice(i, i + tamano).map(hacer))
}
