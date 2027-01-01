import { randomUUID } from "node:crypto"

import type { FranjaEntreno, ListadoHuecos, ServicioConBono } from "@alpha-omega/shared"

import { dia, diaDeLaSemana, type ClaveActiva, type ContextoDemo } from "./contexto-demo.js"
import { APERTURAS_DEMO } from "./seguridad-demo.js"

/** Tres semanas de agenda desde mañana: día (1 = lunes), hora y quién la tiene cogida. */
const HUECOS: { diaSemana: number; hora: string; cliente?: ClaveActiva }[] = [
  { diaSemana: 1, hora: "09:00", cliente: "marcos" },
  { diaSemana: 2, hora: "10:00" },
  { diaSemana: 2, hora: "18:00", cliente: "lucia" },
  { diaSemana: 4, hora: "10:00", cliente: "carmen" },
  { diaSemana: 4, hora: "19:00" },
  { diaSemana: 5, hora: "09:00" },
  { diaSemana: 6, hora: "10:00", cliente: "sara" },
  { diaSemana: 6, hora: "11:00" },
]
/** Quien pide una cita y espera respuesta. La clienta principal no: así se puede enseñar. */
const SOLICITUDES: {
  cliente: ClaveActiva
  enDias: number
  franja: FranjaEntreno
  nota?: string
  servicio?: ServicioConBono
}[] = [
  { cliente: "marcos", enDias: 3, franja: "tarde", nota: "Salgo de trabajar a las seis y media." },
  { cliente: "sara", enDias: 5, franja: "manana" },
  {
    cliente: "carmen",
    enDias: 4,
    franja: "mediodia",
    nota: "Mejor después de comer.",
    servicio: "masajeDeportivo",
  },
]
const BONOS: Record<ServicioConBono, Partial<Record<ClaveActiva, number>>> = {
  entrenoPersonal: { lucia: 5, marcos: 8, carmen: 10, sara: 4 },
  masajeDeportivo: { lucia: 2, carmen: 1 },
}

/**
 * Citas presenciales y bonos. La agenda es la del entrenador, que es real: si ya tiene huecos
 * propios por delante, no se toca.
 */
export async function sembrarCitas({
  api,
  prisma,
  entrenador,
  clientes,
  ids,
  hoy,
}: ContextoDemo): Promise<string> {
  for (const [servicio, cargas] of Object.entries(BONOS))
    for (const [cliente, creditos] of Object.entries(cargas))
      await api.pedir(entrenador, "POST", `/bonos/clientes/${ids[cliente as ClaveActiva]}/cargas`, {
        operacionId: randomUUID(),
        servicio,
        creditos,
        nota: "Bono de sesiones",
      })
  for (const { cliente, enDias, franja, nota, servicio } of SOLICITUDES)
    await api.pedir(clientes[cliente], "POST", "/solicitudes-entreno", {
      operacionId: randomUUID(),
      servicio: servicio ?? "entrenoPersonal",
      fecha: dia({ hoy }, enDias),
      franja,
      nota: nota ?? null,
    })
  const propios = await prisma.huecoDisponibilidad.count({
    where: {
      entrenadorId: entrenador.id,
      estado: { not: "cerrado" },
      inicioEn: { gt: new Date() },
    },
  })
  if (propios > 0) return "ninguna, el entrenador ya tiene su agenda abierta"
  let citas = 0
  for (const [i, { diaSemana, hora, cliente }] of HUECOS.entries()) {
    const manana = dia({ hoy }, 1)
    const fecha = dia({ hoy }, 1 + ((diaSemana - diaDeLaSemana(manana) + 7) % 7))
    const { huecos } = await api.pedir<ListadoHuecos>(
      entrenador,
      "POST",
      "/disponibilidad/huecos",
      {
        operacionId: APERTURAS_DEMO[i],
        fecha,
        horaInicio: hora,
        duracionMinutos: 60,
        semanas: 3,
        servicios: ["entrenoPersonal", "masajeDeportivo"],
      },
    )
    if (!cliente) continue
    await api.pedir(entrenador, "POST", "/reservas", {
      operacionId: randomUUID(),
      huecoId: huecos[0]!.id,
      clienteId: ids[cliente],
      servicio: "entrenoPersonal",
    })
    citas++
  }
  return `${citas}, con ${HUECOS.length * 3 - citas} huecos libres y ${SOLICITUDES.length} solicitudes`
}
