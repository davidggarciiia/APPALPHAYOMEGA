import { randomUUID } from "node:crypto"
import {
  AjustarBonoSchema,
  CargarBonoSchema,
  type ListadoMovimientosBono,
  type MovimientoBono,
  type SaldoBonos,
  type ServicioConBono,
} from "@alpha-omega/shared"
import { z } from "zod"

import { ErrorDeHerramienta, herramienta, validar, type Herramienta } from "../herramienta.js"
import {
  IdCliente,
  leerCliente,
  momentoDe,
  operacionDe,
  recortar,
  sinVacios,
  SoloComprobar,
} from "./ayuda-seguimiento.js"

const SOLO_ENTRENADOR = ["entrenador"] as const

const ruta = (clienteId: string, resto = ""): string => `/bonos/clientes/${clienteId}${resto}`

export const sesiones = (cuantas: number): string =>
  `${cuantas} ${Math.abs(cuantas) === 1 ? "sesión" : "sesiones"}`

/** Los servicios que gastan una sesión de su bono, con el nombre que usan las herramientas. */
export const CON_BONO = {
  entreno_personal: "entrenoPersonal",
  masaje_deportivo: "masajeDeportivo",
} as const satisfies Record<string, ServicioConBono>

export const sesionesDe = ({ saldos }: SaldoBonos, servicio: string): number =>
  saldos.find((s) => s.servicio === servicio)?.creditos ?? 0

const disponibles = (cuantas: number): string =>
  `${sesiones(cuantas)} ${Math.abs(cuantas) === 1 ? "disponible" : "disponibles"}`

export const leerSaldo = (saldo: SaldoBonos): Record<string, unknown> => ({
  ...Object.fromEntries(
    Object.entries(CON_BONO).map(([nombre, id]) => [nombre, disponibles(sesionesDe(saldo, id))]),
  ),
  seguimiento_mensual: saldo.seguimiento.activo
    ? `activo: quedan ${saldo.seguimiento.minutosDisponibles} de 120 min en ${saldo.seguimiento.mes}`
    : "no lo tiene activo",
})

const TIPO = {
  carga: "carga",
  consumo: "cita",
  devolucion: "devolución",
  ajuste: "corrección",
} as const

function leerMovimiento({ tipo, servicio, cantidad, nota, creadoEn }: MovimientoBono): string {
  const cuanto = servicio === "seguimiento" ? `${cantidad} min` : sesiones(cantidad)
  return [
    momentoDe(creadoEn),
    TIPO[tipo],
    `${cantidad > 0 ? "+" : ""}${cuanto}${servicio === "masajeDeportivo" ? " de masaje" : ""}`,
    ...(nota ? [nota] : []),
  ].join(" · ")
}

const verBono = herramienta({
  nombre: "ver_bono",
  titulo: "Ver el bono de un cliente",
  descripcion:
    "Cuántas sesiones de entreno personal y de masaje deportivo le quedan a un cliente, si tiene activo el seguimiento mensual y los últimos movimientos: cargas, citas, devoluciones y correcciones.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    movimientos: z.number().int().min(1).max(50).default(10).describe("Cuántos enseñar"),
  }),
  async hacer(contexto, { cliente_id, movimientos: cuantos }) {
    const cliente = await leerCliente(contexto, cliente_id)
    // Consultar el saldo concede el cupo del mes: después, los movimientos ya lo incluyen.
    const saldo = await contexto.pedir<SaldoBonos>("GET", ruta(cliente_id))
    const { movimientos, total } = await contexto.pedir<ListadoMovimientosBono>(
      "GET",
      ruta(cliente_id, `/movimientos?limite=${cuantos}`),
    )
    const { visibles, aviso } = recortar(movimientos, cuantos, total)
    return sinVacios({
      cliente: cliente.nombre,
      ...leerSaldo(saldo),
      movimientos: visibles.length ? visibles.map(leerMovimiento) : "Todavía no hay movimientos.",
      aviso,
    })
  },
})

const REPETICION_MS = 10 * 60_000

const cambiarBono = herramienta({
  nombre: "cambiar_bono",
  titulo: "Añadir sesiones o corregir un bono",
  descripcion:
    "Añade sesiones de entreno personal o de masaje deportivo al bono de un cliente, corrige el saldo restando, o activa y desactiva su seguimiento mensual de 120 minutos. No cobra nada: solo apunta las sesiones. Las que se gastan en citas se descuentan solas al reservar, no las restes aquí. Un movimiento no se borra; se compensa con otro.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    sesiones: z
      .number()
      .int()
      .min(-1000)
      .max(1000)
      .optional()
      .describe("Positivo: se añaden. Negativo: corrección que resta, y exige motivo"),
    servicio: z
      .enum(Object.keys(CON_BONO) as [keyof typeof CON_BONO])
      .default("entreno_personal")
      .describe("De qué son las sesiones. Cada servicio tiene su saldo"),
    motivo: z
      .string()
      .optional()
      .describe("Nota del movimiento, que también ve el cliente: «Bono de 10 de enero»"),
    seguimiento_mensual: z.boolean().optional().describe("true lo activa, false lo desactiva"),
    repetir: z
      .boolean()
      .default(false)
      .describe("true solo si de verdad se quiere apuntar otra vez lo mismo que hace un momento"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, motivo, seguimiento_mensual, repetir, ...entrada }) {
    const cantidad = entrada.sesiones ?? 0
    const servicio = CON_BONO[entrada.servicio]
    if (cantidad === 0 && seguimiento_mensual === undefined)
      throw new ErrorDeHerramienta("Di cuántas sesiones se añaden o si cambia el seguimiento.")
    if (cantidad < 0 && !motivo?.trim())
      throw new ErrorDeHerramienta("Restar sesiones necesita un motivo: pregúntalo.")
    const cliente = await leerCliente(contexto, cliente_id)
    const cambios = {
      cliente: cliente.nombre,
      ...(cantidad !== 0 && {
        servicio: entrada.servicio,
        movimiento: `${cantidad > 0 ? "+" : ""}${sesiones(cantidad)}`,
      }),
      ...(motivo && { motivo }),
      ...(seguimiento_mensual !== undefined && {
        seguimiento_mensual: seguimiento_mensual ? "se activa" : "se desactiva",
      }),
    }
    if (entrada.solo_comprobar)
      return {
        guardado: false,
        ...cambios,
        ahora_tiene: leerSaldo(await contexto.pedir<SaldoBonos>("GET", ruta(cliente_id))),
        siguiente_paso: "Si la persona lo aprueba, repite con solo_comprobar: false.",
      }
    if (cantidad !== 0) {
      const { movimientos } = await contexto.pedir<ListadoMovimientosBono>(
        "GET",
        ruta(cliente_id, "/movimientos?limite=20"),
      )
      const igual = movimientos.find(
        (m) =>
          m.tipo === (cantidad > 0 ? "carga" : "ajuste") &&
          m.servicio === servicio &&
          m.cantidad === cantidad &&
          Date.now() - Date.parse(m.creadoEn) < REPETICION_MS,
      )
      if (igual && !repetir)
        throw new ErrorDeHerramienta(
          `No se ha apuntado nada: hace un momento ya se le apuntó lo mismo a ${cliente.nombre} (${leerMovimiento(igual)}). Si es otro movimiento distinto, repite con repetir true.`,
        )
      // Dos llamadas iguales a la vez ven el mismo último movimiento: la API apunta solo una.
      const operacionId = repetir
        ? randomUUID()
        : operacionDe(
            "bono",
            cliente_id,
            servicio,
            cantidad,
            motivo ?? null,
            movimientos[0]?.id ?? null,
          )
      const comun = { operacionId, servicio, creditos: cantidad }
      if (cantidad > 0)
        await contexto.pedir(
          "POST",
          ruta(cliente_id, "/cargas"),
          validar(CargarBonoSchema, { ...comun, nota: motivo?.trim() || null }),
        )
      else
        await contexto.pedir(
          "POST",
          ruta(cliente_id, "/ajustes"),
          validar(AjustarBonoSchema, { ...comun, motivo }),
        )
    }
    if (seguimiento_mensual !== undefined)
      await contexto.pedir("PATCH", ruta(cliente_id, "/seguimiento"), {
        activo: seguimiento_mensual,
      })
    return {
      guardado: true,
      ...cambios,
      ahora: leerSaldo(await contexto.pedir<SaldoBonos>("GET", ruta(cliente_id))),
    }
  },
})

export const HERRAMIENTAS_DE_BONOS: Herramienta[] = [verBono, cambiarBono]
