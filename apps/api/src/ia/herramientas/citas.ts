import { randomUUID } from "node:crypto"
import {
  AbrirHuecosSchema,
  AceptarSolicitudEntrenoSchema,
  AsignarReservaSchema,
  CambiarHorarioReservaSchema,
  RechazarSolicitudEntrenoSchema,
  type HuecoDisponibilidad,
  type ListadoHuecos,
  type ListadoReservas,
  type ListadoSolicitudesEntreno,
  type Reserva,
  type SaldoBonos,
  type SolicitudConCliente,
} from "@alpha-omega/shared"
import { z } from "zod"

import { sumarDias } from "../../agenda/fechas.js"
import { inicioEnMadrid } from "../../disponibilidad/horario.js"
import {
  ErrorDeHerramienta,
  herramienta,
  validar,
  type ContextoIa,
  type Herramienta,
} from "../herramienta.js"
import {
  Fecha,
  Hora,
  IdCliente,
  SoloComprobar,
  consulta,
  horaCompleta,
  leerCliente,
  leerPersonas,
  momentoDe,
  nombreDelDia,
  recortar,
  sinVacios,
} from "./ayuda-seguimiento.js"
import { CON_BONO, leerSaldo, sesiones, sesionesDe } from "./bonos.js"
import { conTilde, siguientePaso } from "./textos-seguimiento.js"

/**
 * Las citas se nombran por su día y su hora, no por un identificador: es lo que la persona lee
 * antes de confirmar. Nunca hay dos a la vez, porque la API no admite huecos que se pisen.
 */

const SOLO_ENTRENADOR = ["entrenador"] as const
const SERVICIO = { ...CON_BONO, seguimiento: "seguimiento" } as const
type NombreDeServicio = keyof typeof SERVICIO
const SERVICIOS = Object.keys(SERVICIO) as [NombreDeServicio, ...NombreDeServicio[]]
const leerServicio = (servicio: Reserva["servicio"]): NombreDeServicio =>
  SERVICIOS.find((nombre) => SERVICIO[nombre] === servicio)!

const cuando = ({ fecha, horaInicio }: { fecha: string; horaInicio: string }): string =>
  `${conTilde(nombreDelDia(fecha))} ${fecha} a las ${horaInicio}`

const FechaDeCita = Fecha.describe("Día de la cita")
const HoraDeCita = Hora.describe("Hora de inicio HH:MM, de Madrid")

async function todas<T, C extends "huecos" | "reservas">(
  contexto: ContextoIa,
  ruta: string,
  campo: C,
  desde: string,
  hasta: string,
): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const pagina = await contexto.pedir<{ total: number } & Record<C, T[]>>(
      "GET",
      `${ruta}${consulta({ desde, hasta, limite: 100, desplazamiento: filas.length })}`,
    )
    filas.push(...pagina[campo])
    if (pagina[campo].length === 0 || filas.length >= pagina.total) return filas
  }
}

async function buscarCita(contexto: ContextoIa, fecha: string, hora: string): Promise<Reserva> {
  const { reservas } = await contexto.pedir<ListadoReservas>(
    "GET",
    `/reservas${consulta({ desde: fecha, hasta: fecha })}`,
  )
  const confirmadas = reservas.filter((r) => r.estado === "confirmada")
  const cita = confirmadas.find((r) => r.horaInicio === horaCompleta(hora))
  if (cita) return cita
  throw new ErrorDeHerramienta(
    `No hay ninguna cita el ${cuando({ fecha, horaInicio: hora })}. ` +
      (confirmadas.length
        ? `Ese día hay citas a las ${confirmadas.map((r) => r.horaInicio).join(", ")}.`
        : "Ese día no hay ninguna cita."),
  )
}

// ─── Herramientas ───

const MAX_FILAS = 80

const verAgendaCitas = herramienta({
  nombre: "ver_agenda_citas",
  titulo: "Ver citas y huecos",
  descripcion:
    "La agenda de citas presenciales del entrenador: citas confirmadas con su cliente y huecos libres que se pueden reservar, por día y hora. Con un cliente, solo sus citas, también las canceladas. No son los entrenos que el cliente hace por su cuenta.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    desde: Fecha.optional().describe("Si se omite, hoy"),
    hasta: Fecha.optional().describe("Si se omite, seis días después: una semana"),
    cliente_id: IdCliente.optional(),
    ver: z.enum(["todo", "citas", "huecos_libres"]).default("todo"),
  }),
  async hacer(contexto, { cliente_id, ver, ...rango }) {
    const desde = rango.desde ?? contexto.hoy
    const hasta = rango.hasta ?? sumarDias(desde, 6)
    if (hasta < desde || sumarDias(desde, 92) < hasta)
      throw new ErrorDeHerramienta("Elige un periodo en orden y de tres meses como mucho.")
    const periodo = `${desde} a ${hasta}`
    if (cliente_id !== undefined) {
      const cliente = await leerCliente(contexto, cliente_id)
      const suyas = await todas<Reserva, "reservas">(
        contexto,
        `/reservas/clientes/${cliente_id}`,
        "reservas",
        desde,
        hasta,
      )
      const { visibles, aviso } = recortar(suyas, MAX_FILAS)
      return sinVacios({
        cliente: cliente.nombre,
        periodo,
        citas: visibles.length
          ? visibles.map((r) => leerCita(r, contexto.hoy))
          : "No tiene citas en ese periodo.",
        aviso,
      })
    }
    const [huecos, reservas, clientes] = await Promise.all([
      ver === "citas"
        ? []
        : todas<HuecoDisponibilidad, "huecos">(
            contexto,
            "/disponibilidad/huecos",
            "huecos",
            desde,
            hasta,
          ),
      ver === "huecos_libres"
        ? []
        : todas<Reserva, "reservas">(contexto, "/reservas", "reservas", desde, hasta),
      ver === "huecos_libres" ? undefined : leerPersonas(contexto, "cliente"),
    ])
    const citas = recortar(
      reservas.filter((r) => r.estado === "confirmada"),
      MAX_FILAS,
    )
    const libres = recortar(
      huecos.filter((h) => h.estado === "libre"),
      MAX_FILAS,
    )
    return sinVacios({
      periodo,
      citas:
        ver === "huecos_libres"
          ? null
          : citas.visibles.length
            ? citas.visibles.map((r) => ({
                cliente: clientes?.get(r.clienteId)?.nombre ?? "cliente",
                cliente_id: r.clienteId,
                ...leerCita(r, contexto.hoy),
              }))
            : "No hay citas.",
      aviso_citas: citas.aviso,
      huecos_libres:
        ver === "citas"
          ? null
          : libres.visibles.length
            ? libres.visibles.map(
                (h) =>
                  `${cuando(h)}, ${h.duracionMinutos} min, para ${h.servicios.map(leerServicio).join(" o ")}`,
              )
            : "No hay huecos libres. Se abren con cambiar_huecos.",
      aviso_huecos: libres.aviso,
    })
  },
})

function leerCita(r: Reserva, hoy: string): Record<string, unknown> {
  return sinVacios({
    cuando: cuando(r),
    minutos: r.duracionMinutos,
    servicio: leerServicio(r.servicio),
    estado:
      r.estado === "cancelada"
        ? `cancelada${r.devuelto ? ", con la sesión devuelta" : ", sin devolver la sesión"}`
        : r.asistio === null
          ? r.fecha < hoy
            ? "pasada, sin marcar si vino"
            : "confirmada"
          : r.asistio
            ? "vino"
            : "no vino",
  })
}

const cambiarHuecos = herramienta({
  nombre: "cambiar_huecos",
  titulo: "Abrir o cerrar huecos en la agenda",
  descripcion:
    "Abre huecos libres en la agenda de citas del entrenador, sueltos o repetidos cada semana, y cierra los que sobren. Los clientes no los ven: sirven para luego asignar una cita con reservar_cita. No admite huecos que se pisen, ni cierra uno con cita: antes hay que cancelarla.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    abrir: z
      .array(
        z.strictObject({
          fecha: Fecha.describe("Primer día del hueco"),
          horas: z
            .array(Hora)
            .min(1)
            .max(16)
            .describe("Horas de inicio de Madrid: [«09:00», «10:00»]"),
        }),
      )
      .max(14)
      .optional(),
    duracion_minutos: z.number().int().min(1).max(480).default(60).describe("De los que se abren"),
    semanas: z
      .number()
      .int()
      .min(1)
      .max(52)
      .default(1)
      .describe("Cuántas semanas seguidas se repite cada hueco. 1: solo ese día"),
    servicios: z
      .array(z.enum(SERVICIOS))
      .min(1)
      .max(2)
      .default(["entreno_personal"])
      .describe(
        "Para qué valen. entreno_personal y masaje_deportivo gastan una sesión de su bono; seguimiento, minutos",
      ),
    cerrar: z
      .array(z.strictObject({ fecha: Fecha, hora: Hora }))
      .max(40)
      .optional()
      .describe("Huecos libres que se cierran, por su día y su hora de inicio"),
  }),
  async hacer(contexto, { abrir = [], cerrar = [], duracion_minutos, semanas, servicios }) {
    const nuevos = abrir.flatMap(({ fecha, horas }) =>
      horas.map((hora) => ({ fecha, horaInicio: horaCompleta(hora) })),
    )
    if (nuevos.length + cerrar.length === 0)
      throw new ErrorDeHerramienta("Di qué huecos se abren o se cierran.")
    if (nuevos.length > 60)
      throw new ErrorDeHerramienta("Son demasiados huecos de una vez: ábrelos en varias tandas.")
    if (nuevos.some(({ fecha }) => fecha < contexto.hoy))
      throw new ErrorDeHerramienta(`No se abren huecos en días pasados: hoy es ${contexto.hoy}.`)

    const hecho: string[] = []
    const sinHacer: string[] = []
    // Uno a uno: la API abre cada hueco por separado y uno que falle no debe frenar a los demás.
    const intentar = async (que: string, accion: () => Promise<unknown>): Promise<void> => {
      try {
        await accion()
        hecho.push(que)
      } catch (error) {
        if (!(error instanceof ErrorDeHerramienta)) throw error
        sinHacer.push(`${que}: ${error.message}`)
      }
    }
    for (const { fecha, hora } of cerrar) {
      const horaInicio = horaCompleta(hora)
      await intentar(`cerrar ${cuando({ fecha, horaInicio })}`, async () => {
        const { huecos } = await contexto.pedir<ListadoHuecos>(
          "GET",
          `/disponibilidad/huecos${consulta({ desde: fecha, hasta: fecha })}`,
        )
        const hueco = huecos.find((h) => h.horaInicio === horaInicio && h.estado !== "cerrado")
        if (!hueco) throw new ErrorDeHerramienta("no hay ningún hueco abierto a esa hora")
        await contexto.pedir("PATCH", `/disponibilidad/huecos/${hueco.id}/cerrar`, {})
      })
    }
    for (const { fecha, horaInicio } of nuevos)
      await intentar(
        `abrir ${cuando({ fecha, horaInicio })}${semanas > 1 ? `, ${semanas} semanas seguidas` : ""}`,
        () =>
          contexto.pedir(
            "POST",
            "/disponibilidad/huecos",
            validar(AbrirHuecosSchema, {
              operacionId: randomUUID(),
              fecha,
              horaInicio,
              duracionMinutos: duracion_minutos,
              semanas,
              servicios: [...new Set(servicios)].map((servicio) => SERVICIO[servicio]),
            }),
          ),
      )
    return sinVacios({ hecho: hecho.length ? hecho : "nada", sin_hacer: sinHacer })
  },
})

const reservarCita = herramienta({
  nombre: "reservar_cita",
  titulo: "Reservar una cita a un cliente",
  descripcion:
    "Asigna a un cliente un hueco libre de la agenda. Le llega un aviso y se le descuenta del bono: una sesión si es entreno personal o masaje deportivo, o los minutos si es seguimiento. El hueco tiene que existir (ver_agenda_citas, cambiar_huecos) y el cliente tener saldo (ver_bono). Por defecto solo comprueba; con el visto bueno, repite con solo_comprobar false.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    fecha: FechaDeCita,
    hora: HoraDeCita,
    servicio: z.enum(SERVICIOS).default("entreno_personal"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, fecha, hora, servicio, solo_comprobar }) {
    if (fecha < contexto.hoy)
      throw new ErrorDeHerramienta(`Ese día ya ha pasado: hoy es ${contexto.hoy}.`)
    const cliente = await leerCliente(contexto, cliente_id)
    const [{ huecos }, saldo] = await Promise.all([
      contexto.pedir<ListadoHuecos>(
        "GET",
        `/disponibilidad/huecos${consulta({ desde: fecha, hasta: fecha })}`,
      ),
      contexto.pedir<SaldoBonos>("GET", `/bonos/clientes/${cliente_id}`),
    ])
    const conBono = servicio !== "seguimiento"
    const creditos = sesionesDe(saldo, SERVICIO[servicio])
    const abiertos = huecos.filter((h) => h.estado !== "cerrado")
    const hueco = abiertos.find((h) => h.horaInicio === horaCompleta(hora))
    const libres = abiertos.filter((h) => h.estado === "libre").map((h) => h.horaInicio)
    if (!hueco || hueco.estado !== "libre")
      throw new ErrorDeHerramienta(
        `${hueco ? "Ese hueco ya tiene una cita" : `No hay ningún hueco abierto el ${fecha} a las ${hora}`}. ` +
          (libres.length
            ? `Ese día quedan libres: ${libres.join(", ")}.`
            : "Ese día no queda ninguno libre; se abren con cambiar_huecos.") +
          (conBono && creditos < 1
            ? " Además, no le quedan sesiones en el bono: se añaden con cambiar_bono."
            : ""),
      )
    const delMes = saldo.seguimiento.mes === fecha.slice(0, 7)
    const impedimento = !hueco.servicios.includes(SERVICIO[servicio])
      ? `Ese hueco solo vale para ${hueco.servicios.map(leerServicio).join(" o ")}.`
      : cliente.estado === "desactivado"
        ? "El cliente está dado de baja."
        : conBono && creditos < 1
          ? "No le quedan sesiones en el bono. Se añaden con cambiar_bono."
          : !conBono && !saldo.seguimiento.activo
            ? "No tiene activo el seguimiento mensual. Se activa con cambiar_bono."
            : !conBono && delMes && saldo.seguimiento.minutosDisponibles < hueco.duracionMinutos
              ? "No le quedan minutos de seguimiento este mes."
              : undefined
    const resumen = {
      cliente: cliente.nombre,
      cuando: cuando(hueco),
      minutos: hueco.duracionMinutos,
      servicio,
      gasta: conBono ? sesiones(1) : `${hueco.duracionMinutos} min de seguimiento`,
    }
    if (solo_comprobar)
      return sinVacios({
        reservada: false,
        ...resumen,
        saldo_ahora: leerSaldo(saldo),
        impedimento,
        siguiente_paso: siguientePaso(impedimento),
      })
    if (impedimento) throw new ErrorDeHerramienta(`No se ha reservado. ${impedimento}`)
    await contexto.pedir(
      "POST",
      "/reservas",
      validar(AsignarReservaSchema, {
        operacionId: randomUUID(),
        huecoId: hueco.id,
        clienteId: cliente_id,
        servicio: SERVICIO[servicio],
      }),
    )
    return {
      reservada: true,
      ...resumen,
      saldo_ahora: leerSaldo(
        await contexto.pedir<SaldoBonos>("GET", `/bonos/clientes/${cliente_id}`),
      ),
      aviso: "El cliente ha recibido el aviso en su app.",
    }
  },
})

const cancelarCita = herramienta({
  nombre: "cancelar_cita",
  titulo: "Cancelar una cita",
  descripcion:
    "Cancela una cita confirmada. Le llega un aviso al cliente y el hueco vuelve a quedar libre. Hay que decidir si se le devuelve la sesión: si la persona no lo ha dicho, pregúntalo, porque después no se puede cambiar. Por defecto solo comprueba y dice de quién es la cita; con el visto bueno, repite con solo_comprobar false.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    fecha: FechaDeCita,
    hora: HoraDeCita,
    devolver_sesion: z
      .boolean()
      .describe("true: recupera la sesión o los minutos. false: los pierde"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { fecha, hora, devolver_sesion, solo_comprobar }) {
    const cita = await buscarCita(contexto, fecha, hora)
    const cliente = await leerCliente(contexto, cita.clienteId)
    if (!solo_comprobar)
      await contexto.pedir("PATCH", `/reservas/${cita.id}/cancelacion`, {
        devolver: devolver_sesion,
      })
    return sinVacios({
      cancelada: !solo_comprobar,
      cliente: cliente.nombre,
      cuando: cuando(cita),
      reservada_el: momentoDe(cita.creadaEn),
      bono: `${devolver_sesion ? "se le devuelve" : "pierde"} ${cita.servicio === "seguimiento" ? `${cita.cantidadConsumida} min de seguimiento` : sesiones(cita.cantidadConsumida)}`,
      conviene_revisar:
        cita.asistio === true ? "Esta cita consta como hecha: el cliente vino." : null,
      siguiente_paso: solo_comprobar ? siguientePaso() : null,
    })
  },
})

const marcarAsistencia = herramienta({
  nombre: "marcar_asistencia",
  titulo: "Marcar si el cliente vino a la cita",
  descripcion:
    "Apunta si el cliente vino o no a una cita de hoy o de días pasados. Se puede volver a cambiar. No toca el bono: la sesión ya se gastó al reservar; para devolverla hay que cancelar la cita.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    fecha: FechaDeCita,
    hora: HoraDeCita,
    asistio: z.boolean().describe("true: vino. false: no vino"),
  }),
  async hacer(contexto, { fecha, hora, asistio }) {
    if (fecha > contexto.hoy)
      throw new ErrorDeHerramienta(`Esa cita aún no ha llegado: hoy es ${contexto.hoy}.`)
    const cita = await buscarCita(contexto, fecha, hora)
    const cliente = await leerCliente(contexto, cita.clienteId)
    await contexto.pedir("PATCH", `/reservas/${cita.id}/asistencia`, { asistio })
    return {
      guardado: true,
      cliente: cliente.nombre,
      cuando: cuando(cita),
      asistencia: asistio ? "vino" : "no vino",
    }
  },
})

const MOMENTO: Record<SolicitudConCliente["franja"], string> = {
  manana: "por la mañana",
  mediodia: "a mediodía",
  tarde: "por la tarde",
  cualquiera: "a cualquier hora",
}

const leerSolicitudes = async (contexto: ContextoIa): Promise<SolicitudConCliente[]> =>
  (await contexto.pedir<ListadoSolicitudesEntreno>("GET", "/solicitudes-entreno")).solicitudes

const prefiere = ({ fecha, franja }: SolicitudConCliente): string =>
  `${conTilde(nombreDelDia(fecha))} ${fecha}, ${MOMENTO[franja]}`

/** Las citas confirmadas que se pisan con un horario, sin contar la que se mueve. */
/** Un cambio de hora puede dejar sin instante una hora que existe cualquier otro día. */
function instante(fecha: string, hora: string): number {
  try {
    return inicioEnMadrid(fecha, hora).getTime()
  } catch (error) {
    throw new ErrorDeHerramienta((error as Error).message)
  }
}

async function citasQuePisa(
  contexto: ContextoIa,
  { fecha, hora, minutos }: { fecha: string; hora: string; minutos: number },
  salvo?: string,
): Promise<string | undefined> {
  const aMinutos = (texto: string): number =>
    Number(texto.slice(0, 2)) * 60 + Number(texto.slice(3, 5))
  if (instante(fecha, horaCompleta(hora)) <= Date.now()) return "Esa hora ya ha pasado."
  const inicio = aMinutos(horaCompleta(hora))
  const { reservas } = await contexto.pedir<ListadoReservas>(
    "GET",
    `/reservas${consulta({ desde: fecha, hasta: fecha })}`,
  )
  const choque = reservas.find((r) => {
    const suya = aMinutos(r.horaInicio)
    return (
      r.estado === "confirmada" &&
      r.id !== salvo &&
      inicio < suya + r.duracionMinutos &&
      suya < inicio + minutos
    )
  })
  return choque && `A esa hora ya hay otra cita, a las ${choque.horaInicio}.`
}

const verSolicitudes = herramienta({
  nombre: "ver_solicitudes_entreno",
  titulo: "Ver las citas que han pedido los clientes",
  descripcion:
    "Los entrenos personales y masajes deportivos que han pedido los clientes y esperan respuesta: quién, qué servicio, qué día y en qué momento le viene bien, su nota y cuántas sesiones le quedan. Se contestan con responder_solicitud_entreno.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({}),
  async hacer(contexto) {
    const solicitudes = await leerSolicitudes(contexto)
    const { visibles, aviso } = recortar(solicitudes, MAX_FILAS)
    return sinVacios({
      solicitudes: visibles.length
        ? visibles.map((s) =>
            sinVacios({
              solicitud_id: s.id,
              cliente: s.nombre,
              cliente_id: s.clienteId,
              servicio: leerServicio(s.servicio),
              prefiere: prefiere(s),
              nota: s.nota,
              le_quedan: sesiones(s.disponibles),
              pedida_el: momentoDe(s.creadaEn),
            }),
          )
        : "No hay ninguna solicitud pendiente.",
      aviso,
    })
  },
})

const responderSolicitud = herramienta({
  nombre: "responder_solicitud_entreno",
  titulo: "Aceptar o rechazar una cita pedida",
  descripcion:
    "Contesta a una solicitud de ver_solicitudes_entreno. Aceptar crea la cita a la hora que se diga, sin abrir antes un hueco, gasta una sesión del bono y avisa al cliente. Rechazar no gasta nada y le enseña el mensaje. Por defecto solo comprueba; con el visto bueno, repite con solo_comprobar false.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    solicitud_id: z.uuid(),
    respuesta: z.enum(["aceptar", "rechazar"]),
    fecha: Fecha.optional().describe("Al aceptar. Si se omite, el día que pidió"),
    hora: Hora.optional().describe("Obligatoria al aceptar: hora de inicio HH:MM, de Madrid"),
    duracion_minutos: z.number().int().min(1).max(480).default(60),
    mensaje: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .optional()
      .describe("Al rechazar: lo que leerá el cliente, por ejemplo otra propuesta"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, datos) {
    const solicitud = (await leerSolicitudes(contexto)).find((s) => s.id === datos.solicitud_id)
    if (!solicitud)
      throw new ErrorDeHerramienta(
        "Esa solicitud no está pendiente. Mira las que hay con ver_solicitudes_entreno.",
      )
    const resumen = {
      cliente: solicitud.nombre,
      servicio: leerServicio(solicitud.servicio),
      pidio: prefiere(solicitud),
    }
    const ruta = `/solicitudes-entreno/${solicitud.id}`
    if (datos.respuesta === "rechazar") {
      if (!datos.solo_comprobar)
        await contexto.pedir(
          "PATCH",
          `${ruta}/rechazo`,
          validar(RechazarSolicitudEntrenoSchema, { respuesta: datos.mensaje ?? null }),
        )
      return sinVacios({
        rechazada: !datos.solo_comprobar,
        ...resumen,
        leera: datos.mensaje ?? "Solo que ese día no puede ser",
        siguiente_paso: datos.solo_comprobar ? siguientePaso() : null,
      })
    }
    if (!datos.hora) throw new ErrorDeHerramienta("Para aceptar hace falta la hora.")
    const fecha = datos.fecha ?? solicitud.fecha
    if (fecha < contexto.hoy)
      throw new ErrorDeHerramienta(`Ese día ya ha pasado: hoy es ${contexto.hoy}.`)
    const horaInicio = horaCompleta(datos.hora)
    const impedimento =
      solicitud.disponibles < 1
        ? "No le quedan sesiones en el bono. Se añaden con cambiar_bono."
        : await citasQuePisa(contexto, {
            fecha,
            hora: horaInicio,
            minutos: datos.duracion_minutos,
          })
    const cita = {
      ...resumen,
      cuando: cuando({ fecha, horaInicio }),
      minutos: datos.duracion_minutos,
      gasta: sesiones(1),
    }
    if (datos.solo_comprobar)
      return sinVacios({
        aceptada: false,
        ...cita,
        impedimento,
        siguiente_paso: siguientePaso(impedimento),
      })
    if (impedimento) throw new ErrorDeHerramienta(`No se ha aceptado. ${impedimento}`)
    await contexto.pedir(
      "PATCH",
      `${ruta}/aceptacion`,
      validar(AceptarSolicitudEntrenoSchema, {
        fecha,
        horaInicio,
        duracionMinutos: datos.duracion_minutos,
      }),
    )
    return {
      aceptada: true,
      ...cita,
      le_quedan: sesiones(solicitud.disponibles - 1),
      aviso: "El cliente ha recibido el aviso en su app.",
    }
  },
})

const moverCita = herramienta({
  nombre: "cambiar_hora_cita",
  titulo: "Cambiar el día o la hora de una cita",
  descripcion:
    "Mueve una cita confirmada a otro día u otra hora. Conserva su duración y no toca el bono; el cliente recibe un aviso. No hace falta abrir un hueco, pero no puede pisar otra cita. Por defecto solo comprueba; con el visto bueno, repite con solo_comprobar false.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    fecha: FechaDeCita.describe("Día que tiene ahora la cita"),
    hora: HoraDeCita.describe("Hora que tiene ahora, HH:MM de Madrid"),
    nueva_fecha: Fecha.optional().describe("Si se omite, el mismo día"),
    nueva_hora: Hora.optional().describe("Si se omite, la misma hora"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { fecha, hora, nueva_fecha, nueva_hora, solo_comprobar }) {
    if (!nueva_fecha && !nueva_hora)
      throw new ErrorDeHerramienta("Di a qué día o a qué hora se cambia.")
    const destino = {
      fecha: nueva_fecha ?? fecha,
      horaInicio: horaCompleta(nueva_hora ?? hora),
    }
    if (destino.fecha < contexto.hoy)
      throw new ErrorDeHerramienta(`Ese día ya ha pasado: hoy es ${contexto.hoy}.`)
    const cita = await buscarCita(contexto, fecha, hora)
    const cliente = await leerCliente(contexto, cita.clienteId)
    const impedimento =
      cita.asistio !== null
        ? "La asistencia de esa cita ya está marcada."
        : cita.mesCupo !== null && cita.mesCupo !== destino.fecha.slice(0, 7)
          ? "Un seguimiento no puede pasar a otro mes: cancélalo y reserva otro."
          : await citasQuePisa(
              contexto,
              { fecha: destino.fecha, hora: destino.horaInicio, minutos: cita.duracionMinutos },
              cita.id,
            )
    const resumen = { cliente: cliente.nombre, antes: cuando(cita), ahora: cuando(destino) }
    if (solo_comprobar)
      return sinVacios({
        cambiada: false,
        ...resumen,
        impedimento,
        siguiente_paso: siguientePaso(impedimento),
      })
    if (impedimento) throw new ErrorDeHerramienta(`No se ha cambiado. ${impedimento}`)
    await contexto.pedir(
      "PATCH",
      `/reservas/${cita.id}/horario`,
      validar(CambiarHorarioReservaSchema, destino),
    )
    return { cambiada: true, ...resumen, aviso: "El cliente ha recibido el aviso en su app." }
  },
})

export const HERRAMIENTAS_DE_CITAS: Herramienta[] = [
  verAgendaCitas,
  cambiarHuecos,
  reservarCita,
  cancelarCita,
  marcarAsistencia,
  verSolicitudes,
  responderSolicitud,
  moverCita,
]
