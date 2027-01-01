import {
  AbrirHuecosSchema,
  AjustarBonoSchema,
  AsignarReservaSchema,
  CambiarHorarioReservaSchema,
  CambiarSeguimientoActivoSchema,
  CancelarReservaSchema,
  CargarBonoSchema,
  ConsultarHuecosSchema,
  ConsultarMovimientosBonoSchema,
  HuecoDisponibilidadSchema,
  ListadoHuecosSchema,
  ListadoMovimientosBonoSchema,
  ListadoReservasSchema,
  MarcarAsistenciaReservaSchema,
  MovimientoBonoSchema,
  ReservaSchema,
  SaldoBonosSchema,
  type ResumenUsuario,
  type Reserva,
  type SaldoBonos,
  type HuecoDisponibilidad,
  type ListadoHuecos,
  type ListadoMovimientosBono,
  type MovimientoBono,
  type AbrirHuecos,
  type AjustarBono,
  type AsignarReserva,
  type CambiarHorarioReserva,
  type CargarBono,
  type ConsultarHuecos,
} from "@alpha-omega/shared"
import { listarUsuarios } from "../lib/api"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export type PeriodoAgenda = Pick<ConsultarHuecos, "desde" | "hasta">
const consulta = (periodo: PeriodoAgenda, desplazamiento: number) => {
  const { desde, hasta, limite } = ConsultarHuecosSchema.parse({ ...periodo, desplazamiento })
  return `?desde=${desde}&hasta=${hasta}&limite=${limite}&desplazamiento=${desplazamiento}`
}

// Una semana con cancelaciones y reasignaciones puede exceder el límite de una página.
async function paginas<T extends { id: string }>(
  leer: (inicio: number) => Promise<{ filas: T[]; total: number }>,
): Promise<T[]> {
  const lista = new Map<string, T>()
  let inicio = 0
  for (;;) {
    const { filas, total } = await leer(inicio)
    for (const fila of filas) lista.set(fila.id, fila)
    inicio += filas.length
    if (inicio >= total && lista.size === total) return Array.from(lista.values())
    if (!filas.length || inicio !== lista.size || inicio > 100000)
      throw new Error("Listado modificado durante la consulta")
  }
}

const titular = (id: string, dato: { clienteId: string }) => {
  if (dato.clienteId !== id) throw new Error("Titular incorrecto")
}
const abonos = (id: string) => "/bonos/clientes/" + encodeURIComponent(id)
const enviar = (datos: unknown, method: "POST" | "PATCH" = "POST") => ({
  method,
  body: JSON.stringify(datos),
})

export function crearApiReservas(pedir: PeticionAutenticada): ApiReservas {
  return {
    clientes: () =>
      paginas(async (desde) => {
        const { usuarios, total } = await listarUsuarios(pedir, {
          rol: "cliente",
          estado: "activo",
          limite: 200,
          desde,
        })
        return { filas: usuarios, total }
      }),
    citas: (periodo: PeriodoAgenda, clienteId?: string, signal?: AbortSignal) =>
      paginas(async (inicio) => {
        if (signal?.aborted) throw new Error("Consulta de citas cancelada")
        const ruta =
          clienteId === undefined
            ? "/reservas"
            : "/reservas/clientes/" + encodeURIComponent(clienteId)
        const { reservas, total } = await pedir(
          ruta + consulta(periodo, inicio),
          ListadoReservasSchema,
          { signal },
        )
        if (clienteId !== undefined) for (const r of reservas) titular(clienteId, r)
        return { filas: reservas, total }
      }),
    huecos: (periodo: PeriodoAgenda) =>
      paginas(async (inicio) => {
        const { huecos, total } = await pedir(
          "/disponibilidad/huecos" + consulta(periodo, inicio),
          ListadoHuecosSchema,
        )
        return { filas: huecos, total }
      }),
    saldo: async (clienteId: string) => {
      const saldo = await pedir(abonos(clienteId), SaldoBonosSchema)
      titular(clienteId, saldo)
      return saldo
    },
    movimientos: async (clienteId: string, desplazamiento = 0) => {
      const { limite } = ConsultarMovimientosBonoSchema.parse({ limite: 20, desplazamiento })
      const data = await pedir(
        abonos(clienteId) + `/movimientos?limite=${limite}&desplazamiento=${desplazamiento}`,
        ListadoMovimientosBonoSchema,
      )
      for (const m of data.movimientos) titular(clienteId, m)
      return data
    },
    abrir: (datos: AbrirHuecos) =>
      pedir("/disponibilidad/huecos", ListadoHuecosSchema, enviar(AbrirHuecosSchema.parse(datos))),
    cerrar: (id: string) =>
      pedir(
        `/disponibilidad/huecos/${encodeURIComponent(id)}/cerrar`,
        HuecoDisponibilidadSchema,
        enviar({}, "PATCH"),
      ),
    asignar: (datos: AsignarReserva) =>
      pedir("/reservas", ReservaSchema, enviar(AsignarReservaSchema.parse(datos))),
    cancelar: (id: string, devolver: boolean) =>
      pedir(
        `/reservas/${encodeURIComponent(id)}/cancelacion`,
        ReservaSchema,
        enviar(CancelarReservaSchema.parse({ devolver }), "PATCH"),
      ),
    mover: (id: string, horario: CambiarHorarioReserva) =>
      pedir(
        `/reservas/${encodeURIComponent(id)}/horario`,
        ReservaSchema,
        enviar(CambiarHorarioReservaSchema.parse(horario), "PATCH"),
      ),
    asistencia: (id: string, asistio: boolean) =>
      pedir(
        `/reservas/${encodeURIComponent(id)}/asistencia`,
        ReservaSchema,
        enviar(MarcarAsistenciaReservaSchema.parse({ asistio }), "PATCH"),
      ),
    cargar: (clienteId: string, datos: CargarBono) =>
      pedir(
        abonos(clienteId) + "/cargas",
        MovimientoBonoSchema,
        enviar(CargarBonoSchema.parse(datos)),
      ),
    ajustar: (clienteId: string, datos: AjustarBono) =>
      pedir(
        abonos(clienteId) + "/ajustes",
        MovimientoBonoSchema,
        enviar(AjustarBonoSchema.parse(datos)),
      ),
    seguimiento: (clienteId: string, activo: boolean) =>
      pedir(
        abonos(clienteId) + "/seguimiento",
        SaldoBonosSchema,
        enviar(CambiarSeguimientoActivoSchema.parse({ activo }), "PATCH"),
      ),
  }
}
export type ApiReservas = {
  clientes: () => Promise<ResumenUsuario[]>
  citas: (periodo: PeriodoAgenda, clienteId?: string, signal?: AbortSignal) => Promise<Reserva[]>
  huecos: (periodo: PeriodoAgenda) => Promise<HuecoDisponibilidad[]>
  saldo: (clienteId: string) => Promise<SaldoBonos>
  movimientos: (clienteId: string, desplazamiento?: number) => Promise<ListadoMovimientosBono>
  abrir: (datos: AbrirHuecos) => Promise<ListadoHuecos>
  cerrar: (id: string) => Promise<HuecoDisponibilidad>
  asignar: (datos: AsignarReserva) => Promise<Reserva>
  cancelar: (id: string, devolver: boolean) => Promise<Reserva>
  mover: (id: string, horario: CambiarHorarioReserva) => Promise<Reserva>
  asistencia: (id: string, asistio: boolean) => Promise<Reserva>
  cargar: (clienteId: string, datos: CargarBono) => Promise<MovimientoBono>
  ajustar: (clienteId: string, datos: AjustarBono) => Promise<MovimientoBono>
  seguimiento: (clienteId: string, activo: boolean) => Promise<SaldoBonos>
}
