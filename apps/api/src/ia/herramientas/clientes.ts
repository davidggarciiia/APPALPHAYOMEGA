import {
  CambiosDeUsuarioSchema,
  CorreoDeUsuarioSchema,
  CrearUsuarioSchema,
  ETIQUETA_DE_ZONA,
  faseDeSemana,
  type EstadoConsentimiento,
  type EstadoUsuario,
  type FichaDeUsuario,
  type ListadoMolestias,
  type ListadoResultados,
  type ListadoSesiones,
  type ListadoUsuarios,
  type PlanVigente,
  type PlanVigenteRespuesta,
  type ResultadoDeEnvio,
  type ResumenSemanal,
  type UsuarioCreado,
} from "@alpha-omega/shared"
import { z } from "zod"

import { lunesDeSemana, sumarDias } from "../../agenda/fechas.js"
import { ErrorDeHerramienta, ErrorDeLaApi, herramienta, validar } from "../herramienta.js"
import {
  consulta,
  diaDe,
  Fecha,
  IdCliente,
  leerCliente,
  recortar,
  sinVacios,
} from "./ayuda-seguimiento.js"
import { molestiaLeida, resumenDeResultado, sesionDeAgenda } from "./sesiones-lectura.js"
import { fechaConDia, nombreCompleto } from "./texto-entreno.js"

const SOLO_ENTRENADOR = ["entrenador"] as const
const EXPLICACION: Record<EstadoUsuario, string> = {
  activo: "activo",
  pendiente: "pendiente: aún no ha abierto el enlace de activación y no puede entrar",
  desactivado: "desactivado: no puede entrar; su histórico se conserva",
}

type DelResumen = ResumenSemanal["clientes"][number]

/** Los mismos motivos que la pantalla de inicio del entrenador. */
function motivosDe(c: DelResumen, semana: string, hoy: string) {
  const actual = semana === lunesDeSemana(hoy)
  const desdeMiercoles = hoy >= sumarDias(semana, 2)
  const urgentes: string[] = c.molestiasAbiertas.map(
    (m) => `Molestia abierta: ${ETIQUETA_DE_ZONA[m.zona]}, ${m.intensidad}/10 (${m.nivel})`,
  )
  if (actual && c.sesionesPrevistas === 0 && c.sesionesEnviadas === 0)
    urgentes.push("No tiene entrenos esta semana")
  for (const e of c.ejercicios.filter((e) => e.estado === "Baja"))
    urgentes.push(`Baja en ${e.nombre}`)
  const otros: string[] = []
  if (c.sesionesPrevistas > 0 && c.sesionesEnviadas === 0)
    otros.push("No ha enviado ningún entreno esta semana")
  if (actual && c.sesionesPrevistas > 0 && c.planHasta && c.planHasta < sumarDias(semana, 7))
    otros.push(`Su plan acaba esta semana (último entreno, ${fechaConDia(c.planHasta)})`)
  return {
    motivos: [...urgentes, ...otros],
    atencion: urgentes.length > 0 || (otros.length > 0 && desdeMiercoles),
  }
}

const resumenSemanal = herramienta({
  nombre: "resumen_semanal",
  titulo: "Resumen de la semana",
  descripcion:
    "Cómo va toda la cartera en una semana: quién necesita atención y por qué (molestias abiertas, sin plan, sin enviar entrenos, plan que acaba, cargas que bajan), entrenos enviados frente a previstos, récords y altas sin activar. Empieza por aquí cuando te pregunten «cómo van mis clientes» o «a quién tengo que mirar». Devuelve los ids para las demás herramientas.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    fecha: Fecha.optional().describe(
      "Cualquier día de la semana que interesa, AAAA-MM-DD. Por defecto, la actual.",
    ),
  }),
  async hacer(contexto, { fecha }) {
    const semana = lunesDeSemana(fecha ?? contexto.hoy)
    const [{ clientes }, pendientes] = await Promise.all([
      contexto.pedir<ResumenSemanal>("GET", `/entrenamiento/resumen-semanal?semana=${semana}`),
      contexto.pedir<ListadoUsuarios>("GET", "/usuarios?rol=cliente&estado=pendiente&limite=20"),
    ])
    const filas = clientes.map((c) => {
      const { motivos, atencion } = motivosDe(c, semana, contexto.hoy)
      return {
        atencion,
        fila: sinVacios({
          cliente: nombreCompleto(c),
          cliente_id: c.clienteId,
          entrenos: `${c.sesionesEnviadas} enviados de ${c.sesionesPrevistas} previstos`,
          ultimo_entreno: c.ultimaFechaEnviada,
          motivos,
          records: c.ejercicios
            .filter((e) => e.record && (e.sesionesConMarca ?? 0) > 1)
            .slice(0, 5)
            .map((e) => e.nombre),
        }),
      }
    })
    const atencion = recortar(
      filas.filter((f) => f.atencion).map((f) => f.fila),
      40,
    )
    const resto = recortar(
      filas.filter((f) => !f.atencion).map((f) => f.fila),
      60,
    )
    const activar = recortar(
      pendientes.usuarios.map((u) => ({ cliente: nombreCompleto(u), cliente_id: u.id })),
      20,
      pendientes.total,
    )
    const suma = (dato: "sesionesPrevistas" | "sesionesEnviadas"): number =>
      clientes.reduce((total, c) => total + c[dato], 0)
    return sinVacios({
      semana: `del ${semana} al ${sumarDias(semana, 6)}`,
      clientes_activos: clientes.length,
      entrenos: `${suma("sesionesEnviadas")} enviados de ${suma("sesionesPrevistas")} previstos`,
      necesitan_atencion: atencion.visibles,
      aviso_atencion: atencion.aviso,
      van_bien: resto.visibles,
      aviso_van_bien: resto.aviso,
      pendientes_de_activar: activar.visibles,
      aviso_pendientes: activar.aviso,
    })
  },
})

const buscarClientes = herramienta({
  nombre: "buscar_clientes",
  titulo: "Buscar clientes",
  descripcion:
    "Encuentra clientes por nombre, apellidos o correo y devuelve su id, que piden las demás herramientas. Sin texto, lista a todos. Si hay varias que encajan, pregunta cuál es antes de hacer nada con ella.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    texto: z
      .string()
      .max(80)
      .optional()
      .describe("Nombre, apellidos o correo, enteros o en parte. Las tildes dan igual."),
    estado: z
      .enum(["activo", "pendiente", "desactivado"])
      .optional()
      .describe("Por defecto, todos. pendiente: aún no ha activado su cuenta."),
    desde: z.int().min(0).default(0).describe("Cuántos saltarse, para ver los siguientes."),
  }),
  async hacer(contexto, { texto, estado, desde }) {
    const { usuarios, total } = await contexto.pedir<ListadoUsuarios>(
      "GET",
      `/usuarios${consulta({ rol: "cliente", estado, buscar: texto?.trim() || undefined, limite: 50, desde })}`,
    )
    const { visibles, aviso } = recortar(usuarios, 50, Math.max(0, total - desde))
    return sinVacios({
      encontrados: total,
      clientes: visibles.map((u) => ({
        cliente: nombreCompleto(u),
        cliente_id: u.id,
        estado: u.estado,
        correo: u.email,
      })),
      aviso: aviso && `${aviso} Repite con desde: ${desde + visibles.length}.`,
    })
  },
})

function planEnCorto(plan: PlanVigente, lunes: string) {
  const semana = Math.floor((Date.parse(lunes) - Date.parse(plan.semanaInicial)) / 604_800_000) + 1
  const fase = faseDeSemana(plan.bloque?.fases ?? [], semana)
  return sinVacios({
    nombre: plan.nombre,
    plan_id: plan.id,
    semana: semana >= 1 ? `${semana} de ${plan.semanas}` : `empieza el ${plan.semanaInicial}`,
    acaba: sumarDias(plan.semanaInicial, plan.semanas * 7 - 1),
    fase: fase?.nombre,
    objetivos: plan.bloque?.objetivos,
    pasos_diarios: plan.bloque?.pasosDiarios,
  })
}

const verCliente = herramienta({
  nombre: "ver_cliente",
  titulo: "Ficha de un cliente",
  descripcion:
    "La ficha de un cliente en una sola llamada: datos de contacto, estado de la cuenta, consentimiento de salud, plan y fase actuales, entrenos de esta semana, últimos cinco entrenos enviados y molestias abiertas. Úsala antes de proponerle un plan o de contestar algo sobre esa persona.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({ cliente_id: IdCliente }),
  async hacer(contexto, { cliente_id: id }) {
    await leerCliente(contexto, id)
    const semana = lunesDeSemana(contexto.hoy)
    const base = `/entrenamiento/clientes/${id}`
    const planDe = (lunes: string): Promise<PlanVigenteRespuesta> =>
      contexto.pedir("GET", `${base}/plan?semana=${lunes}`)
    const [ficha, consentimiento, actual, siguiente, agenda, { resultados }, molestias] =
      await Promise.all([
        contexto.pedir<FichaDeUsuario>("GET", `/usuarios/${id}`),
        contexto.pedir<EstadoConsentimiento>("GET", `/seguimiento/clientes/${id}/consentimiento`),
        planDe(semana),
        planDe(sumarDias(semana, 7)),
        contexto.pedir<ListadoSesiones>("GET", `${base}/sesiones?semana=${semana}`),
        contexto.pedir<ListadoResultados>("GET", `${base}/resultados?limite=5`),
        contexto.pedir<ListadoMolestias>("GET", `${base}/molestias?estado=abierta&limite=20`),
      ])
    return sinVacios({
      cliente: nombreCompleto(ficha),
      cliente_id: id,
      estado: EXPLICACION[ficha.estado],
      correo: ficha.email,
      telefono: ficha.telefono,
      fecha_nacimiento: ficha.fechaNacimiento,
      sexo: ficha.sexo,
      cliente_desde: diaDe(ficha.creadoEn),
      consentimiento_de_salud: consentimiento.vigente
        ? "dado"
        : consentimiento.retiradoEn
          ? "retirado: no se pueden guardar datos de salud nuevos"
          : "sin dar: no se pueden guardar datos de salud",
      plan_actual: actual.plan ? planEnCorto(actual.plan, semana) : "no tiene",
      plan_siguiente:
        siguiente.plan && siguiente.plan.id !== actual.plan?.id
          ? planEnCorto(siguiente.plan, semana)
          : null,
      entrenos_de_esta_semana: agenda.sesiones.map((s) => sesionDeAgenda(s, contexto.hoy)),
      ultimos_entrenos: resultados.map(resumenDeResultado),
      molestias_abiertas: molestias.molestias.map(molestiaLeida),
    })
  },
})

const Contacto = {
  telefono: z.string().optional().describe("Con espacios y prefijo si hace falta."),
  fecha_nacimiento: Fecha.optional().describe("AAAA-MM-DD."),
  sexo: z.enum(["hombre", "mujer"]).optional().describe("Se usa en los cálculos corporales."),
}

const crearCliente = herramienta({
  nombre: "crear_cliente",
  titulo: "Dar de alta un cliente",
  descripcion:
    "Crea la cuenta de un cliente nuevo y le envía un correo con el enlace para activarla. El correo sale al momento, así que confirma antes la dirección con el entrenador. Desde que existe ya se le puede publicar un plan, aunque no la haya activado. Si la persona ya está, no la crees otra vez: búscala con buscar_clientes.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    nombre: z.string().describe("Solo el nombre."),
    apellidos: z.string().optional().describe("Uno o dos."),
    correo: z.string().describe("Correo de la persona. No lo inventes: pídelo."),
    ...Contacto,
  }),
  async hacer(contexto, e) {
    const alta = validar(CrearUsuarioSchema, {
      nombre: e.nombre,
      apellidos: e.apellidos,
      email: e.correo,
      rol: "cliente",
    })
    const datos = validar(CambiosDeUsuarioSchema, {
      telefono: e.telefono,
      fechaNacimiento: e.fecha_nacimiento,
      sexo: e.sexo,
    })
    const creado = await contexto.pedir<UsuarioCreado>("POST", "/usuarios", alta)
    let sinGuardar: string | undefined
    if (Object.values(datos).some((dato) => dato !== undefined))
      try {
        await contexto.pedir("PATCH", `/usuarios/${creado.id}`, datos)
      } catch (error) {
        // La cuenta ya existe: fallar aquí haría creer que no se ha creado.
        if (!(error instanceof ErrorDeLaApi)) throw error
        sinGuardar = `Falta guardar teléfono, nacimiento o sexo (${error.message}). Prueba con editar_cliente.`
      }
    return sinVacios({
      hecho: `${nombreCompleto(creado)} ya está en la cartera.`,
      cliente_id: creado.id,
      correo_de_activacion: creado.correoEnviado
        ? `Enviado a ${creado.email}`
        : "NO ha salido. Avisa al entrenador y reenvíalo con cambiar_acceso_cliente.",
      aviso: sinGuardar,
    })
  },
})

const editarCliente = herramienta({
  nombre: "editar_cliente",
  titulo: "Corregir los datos de un cliente",
  descripcion:
    "Corrige nombre, apellidos, teléfono, fecha de nacimiento o sexo de un cliente. El correo solo se puede cambiar mientras no haya activado la cuenta. Envía solo lo que cambia. No avisa al cliente.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    nombre: z.string().optional().describe("Solo el nombre."),
    apellidos: z.string().optional().describe("Uno o dos."),
    correo: z.string().optional().describe("Solo si la cuenta sigue pendiente de activar."),
    ...Contacto,
  }),
  async hacer(contexto, { cliente_id: id, correo, fecha_nacimiento, ...resto }) {
    const cambios = validar(CambiosDeUsuarioSchema, { ...resto, fechaNacimiento: fecha_nacimiento })
    const hayCambios = Object.values(cambios).some((dato) => dato !== undefined)
    if (!hayCambios && correo === undefined)
      throw new ErrorDeHerramienta("No has dicho qué dato cambiar.")
    const cliente = await leerCliente(contexto, id)
    if (correo !== undefined) {
      const datos = validar(CorreoDeUsuarioSchema, { email: correo })
      if (cliente.estado !== "pendiente")
        throw new ErrorDeHerramienta(
          `${cliente.nombre} ya activó su cuenta: su correo no se puede cambiar desde aquí. No se ha guardado nada.`,
        )
      await contexto.pedir("PATCH", `/usuarios/${id}/correo`, datos)
    }
    const ficha = hayCambios
      ? await contexto.pedir<FichaDeUsuario>("PATCH", `/usuarios/${id}`, cambios)
      : await contexto.pedir<FichaDeUsuario>("GET", `/usuarios/${id}`)
    return sinVacios({
      hecho: "Datos guardados.",
      cliente: nombreCompleto(ficha),
      cliente_id: id,
      correo: ficha.email,
      telefono: ficha.telefono,
      fecha_nacimiento: ficha.fechaNacimiento,
      sexo: ficha.sexo,
      aviso:
        correo !== undefined
          ? "El enlace de activación anterior ya no vale. Envía otro con cambiar_acceso_cliente (reenviar_activacion)."
          : undefined,
    })
  },
})

const cambiarAcceso = herramienta({
  nombre: "cambiar_acceso_cliente",
  titulo: "Activación, baja y vuelta de un cliente",
  descripcion:
    "Decide si un cliente puede entrar en la app. reenviar_activacion: le manda otro correo con el enlace (el anterior deja de valer); solo si está pendiente. desactivar: da de baja, le cierra la sesión al momento y no borra nada. reactivar: deshace la baja. Confirma siempre antes con el entrenador diciendo el nombre completo.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    accion: z.enum(["reenviar_activacion", "desactivar", "reactivar"]).describe("Qué hacer."),
  }),
  async hacer(contexto, { cliente_id: id, accion }) {
    const cliente = await leerCliente(contexto, id)
    if (accion === "reenviar_activacion") {
      if (cliente.estado !== "pendiente")
        throw new ErrorDeHerramienta(
          `${cliente.nombre} está ${cliente.estado}: solo se reenvía a quien está pendiente de activar.`,
        )
      const { usuario, correoEnviado } = await contexto.pedir<ResultadoDeEnvio>(
        "POST",
        `/usuarios/${id}/reenviar-activacion`,
      )
      return {
        cliente: cliente.nombre,
        hecho: correoEnviado
          ? `Enlace nuevo enviado a ${usuario.email}. El anterior ya no vale.`
          : "El correo NO ha salido y el enlace anterior ya no vale. Vuelve a intentarlo en unos minutos.",
      }
    }
    const ficha = await contexto.pedir<FichaDeUsuario>("POST", `/usuarios/${id}/${accion}`)
    return sinVacios({
      cliente: cliente.nombre,
      estado: EXPLICACION[ficha.estado],
      aviso:
        accion === "reactivar" && ficha.estado === "pendiente"
          ? "Nunca llegó a activar la cuenta: mándale un enlace nuevo con reenviar_activacion."
          : undefined,
    })
  },
})

export const HERRAMIENTAS_DE_CLIENTES = [
  resumenSemanal,
  buscarClientes,
  verCliente,
  crearCliente,
  editarCliente,
  cambiarAcceso,
]
