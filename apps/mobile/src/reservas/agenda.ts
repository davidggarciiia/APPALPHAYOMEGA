import type {
  HuecoDisponibilidad,
  Reserva,
  ResumenUsuario,
  SaldoBonos,
  ServicioConBono,
} from "@alpha-omega/shared"
import { lunesDeSemana, sumarDias } from "../entrenamiento/fechas"
import type { ApiReservas, PeriodoAgenda } from "./api"

export type Servicio = Reserva["servicio"]
const SERVICIO: Record<Servicio, string> = {
  entrenoPersonal: "Entreno personal",
  masajeDeportivo: "Masaje deportivo",
  seguimiento: "Seguimiento",
}
export const nombreServicio = (id: Servicio): string => SERVICIO[id]
/** Dentro de una frase: «cita de masaje deportivo». */
export const servicioEnFrase = (id: Servicio): string => SERVICIO[id].toLowerCase()
export const nombreCliente = (persona: ResumenUsuario): string =>
  [persona.nombre, persona.apellidos].filter(Boolean).join(" ")
export const creditosDe = (saldo: SaldoBonos, servicio: ServicioConBono): number =>
  saldo.saldos.find((s) => s.servicio === servicio)?.creditos ?? 0
export const creditosTexto = (n: number): string => (n === 1 ? "1 crédito" : n + " créditos")
const formatoMes = new Intl.DateTimeFormat("es-ES", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
})
export const mesTexto = (mes: string): string => formatoMes.format(new Date(mes + "-01T00:00:00Z"))
export const semanaDe = (fecha: string): PeriodoAgenda => {
  const desde = lunesDeSemana(fecha)
  return { desde, hasta: sumarDias(desde, 6) }
}

export function estadoCita(cita: Reserva): string {
  if (cita.estado === "cancelada")
    return cita.devuelto ? "Cancelada · saldo devuelto" : "Cancelada · sin devolución"
  return cita.asistio === null ? "Confirmada" : cita.asistio ? "Asistió" : "No asistió"
}

export type Entrada = { tipo: "cita"; dato: Reserva } | { tipo: "hueco"; dato: HuecoDisponibilidad }

export async function leerAgenda(
  api: ApiReservas,
  desde: string,
  entrenador: boolean,
  clienteId?: string,
): Promise<DatosAgenda> {
  if (!entrenador && !clienteId) throw new Error("Falta titular")
  const periodo = semanaDe(desde)
  const [citas, huecos, clientes, saldo] = await Promise.all([
    api.citas(periodo, clienteId),
    entrenador ? api.huecos(periodo) : [],
    entrenador ? api.clientes() : [],
    clienteId ? api.saldo(clienteId) : null,
  ])
  const entradas: Entrada[] = [
    ...citas.map((dato) => ({ tipo: "cita" as const, dato })),
    ...huecos.filter((h) => h.estado === "libre").map((dato) => ({ tipo: "hueco" as const, dato })),
  ]
  const filas = entradas.filter(
    (e) => e.dato.fecha >= periodo.desde && e.dato.fecha <= periodo.hasta,
  )
  filas.sort(
    (a, b) =>
      a.dato.inicioEn.localeCompare(b.dato.inicioEn) ||
      Number(a.dato.estado === "cancelada") - Number(b.dato.estado === "cancelada") ||
      a.dato.id.localeCompare(b.dato.id),
  )
  const personas = new Map(clientes.map((p) => [p.id, p]))
  return { filas, personas, saldo }
}
export type DatosAgenda = {
  filas: Entrada[]
  personas: Map<string, ResumenUsuario>
  saldo: SaldoBonos | null
}
