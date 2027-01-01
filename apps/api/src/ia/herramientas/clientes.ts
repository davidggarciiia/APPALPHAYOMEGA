import {
  CambiosDeUsuarioSchema,
  CorreoDeUsuarioSchema,
  CrearUsuarioSchema,
  ETIQUETA_DE_ZONA,
  faseDeSemana,
  type ConfiguracionSeguimiento,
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
import {
  ErrorDeHerramienta,
  ErrorDeLaApi,
  herramienta,
  validar,
  type ContextoIa,
} from "../herramienta.js"
import {
  consulta,
  diaDe,
  Fecha,
  IdCliente,
  leerCliente,
  recortar,
  sinVacios,
  SOLO_COMPROBADO,
  SoloComprobar,
} from "./ayuda-seguimiento.js"
import { porTandas } from "./ejercicios-por-nombre.js"
import { leerEmpezadas } from "./lecturas-entreno.js"
import { describirCoincidente, finDe, leerPendientes, loQueQueda } from "./planes.js"
import { molestiaLeida, resumenDeResultado, sesionDeAgenda } from "./sesiones-lectura.js"
import {
  contar,
  DIAS,
  fechaConDia,
  NIVEL_DE_MOLESTIA,
  nombreCompleto,
  numero,
} from "./texto-entreno.js"

const SOLO_ENTRENADOR = ["entrenador"] as const
const EXPLICACION: Record<EstadoUsuario, string> = {
  activo: "activo",
  pendiente: "pendiente: aún no ha abierto el enlace de activación y no puede entrar",
  desactivado: "desactivado: no puede entrar; su histórico se conserva",
}

type DelResumen = ResumenSemanal["clientes"][number] & {
  /** Sin enviar, de hoy en adelante: todavía no le falta nada. */
  porHacer: number
  sinConsentimiento: boolean
}

/** El resumen no separa lo que ya tocaba de lo que queda, ni sabe quién retiró su permiso. */
async function completar(
  contexto: ContextoIa,
  c: ResumenSemanal["clientes"][number],
  semana: string,
): Promise<DelResumen> {
  const actual = semana === lunesDeSemana(contexto.hoy)
  const [agenda, salud] = await Promise.all([
    actual && c.sesionesEnviadas < c.sesionesPrevistas
      ? contexto.pedir<ListadoSesiones>(
          "GET",
          `/entrenamiento/clientes/${c.clienteId}/sesiones?semana=${semana}`,
        )
      : null,
    c.molestiasAbiertas.length > 0
      ? contexto.pedir<EstadoConsentimiento>(
          "GET",
          `/seguimiento/clientes/${c.clienteId}/consentimiento`,
        )
      : null,
  ])
  const pendientes = agenda?.sesiones.filter(
    (s) => !s.enviadoEn && s.agenda.fechaActual >= contexto.hoy,
  )
  return {
    ...c,
    porHacer: pendientes?.length ?? 0,
    sinConsentimiento: salud?.vigente === false,
  }
}

function entrenosDe(c: Pick<DelResumen, "sesionesPrevistas" | "sesionesEnviadas" | "porHacer">) {
  if (c.sesionesPrevistas === 0) return "no tiene"
  if (c.porHacer === 0) return `${contar(c.sesionesEnviadas, "enviado")} de ${c.sesionesPrevistas}`
  return `${contar(c.sesionesEnviadas, "enviado")} de ${c.sesionesPrevistas - c.porHacer} hasta hoy, ${c.porHacer} por hacer`
}

/** Los mismos motivos que la pantalla de inicio del entrenador. */
function motivosDe(c: DelResumen, semana: string, hoy: string) {
  const actual = semana === lunesDeSemana(hoy)
  const desdeMiercoles = hoy >= sumarDias(semana, 2)
  const urgentes: string[] = c.molestiasAbiertas.map((m) =>
    c.sinConsentimiento
      ? "Molestia abierta, que no se enseña sin su consentimiento de datos de salud"
      : `Molestia abierta: ${ETIQUETA_DE_ZONA[m.zona]}, ${m.intensidad}/10 (${NIVEL_DE_MOLESTIA[m.nivel]})`,
  )
  if (actual && c.sesionesPrevistas === 0 && c.sesionesEnviadas === 0 && !c.planHasta)
    urgentes.push("No tiene entrenos esta semana")
  for (const e of c.ejercicios.filter((e) => e.estado === "Baja"))
    urgentes.push(`Baja en ${e.nombre}`)
  const otros: string[] = []
  if (c.sesionesPrevistas > c.porHacer && c.sesionesEnviadas === 0)
    otros.push("No ha enviado ninguno de los entrenos que le tocaban")
  if (actual && c.sesionesPrevistas > 0 && c.planHasta && c.planHasta < sumarDias(semana, 7))
    otros.push(`Su plan acaba esta semana (último entreno, ${fechaConDia(c.planHasta)})`)
  return {
    motivos: [...urgentes, ...otros],
    atencion: urgentes.length > 0 || (otros.length > 0 && desdeMiercoles),
  }
}

/** De una semana que no ha empezado solo importa quién tiene entrenos y a quién le faltan. */
function semanaFutura(clientes: ResumenSemanal["clientes"], semana: string) {
  const con = clientes.filter((c) => c.sesionesPrevistas > 0)
  const sin = clientes.filter((c) => c.sesionesPrevistas === 0)
  const listos = recortar(
    con.map((c) =>
      sinVacios({
        cliente: nombreCompleto(c),
        cliente_id: c.clienteId,
        entrenos: c.sesionesPrevistas,
        aviso:
          c.planHasta && c.planHasta < sumarDias(semana, 7)
            ? `Es su última semana con entrenos (el último, ${fechaConDia(c.planHasta)})`
            : null,
      }),
    ),
    60,
  )
  const faltan = recortar(
    sin.map((c) => ({
      cliente: nombreCompleto(c),
      cliente_id: c.clienteId,
      motivo: c.planHasta
        ? "Esa semana no tiene entrenos, pero después sí"
        : "No tiene entrenos desde esa semana: necesita un plan",
    })),
    60,
  )
  return {
    aviso: "Esa semana aún no ha empezado: se ve quién tiene entrenos puestos, no cómo va.",
    sin_entrenos: faltan.visibles,
    aviso_sin_entrenos: faltan.aviso,
    con_entrenos: listos.visibles,
    aviso_con_entrenos: listos.aviso,
  }
}

const resumenSemanal = herramienta({
  nombre: "resumen_semanal",
  titulo: "Resumen de la semana",
  descripcion:
    "Cómo va toda la cartera en una semana: quién necesita atención y por qué (molestias abiertas, sin plan, sin enviar entrenos, plan que acaba, cargas que bajan), entrenos enviados frente a los que ya tocaban, los que quedan por hacer, récords y altas sin activar. De una semana futura dice quién tiene entrenos puestos y a quién le falta un plan. Empieza por aquí cuando te pregunten «cómo van mis clientes» o «a quién tengo que mirar». Devuelve los ids para las demás herramientas.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    fecha: Fecha.optional().describe(
      "Cualquier día de la semana que interesa, AAAA-MM-DD. Por defecto, la actual.",
    ),
  }),
  async hacer(contexto, { fecha }) {
    const semana = lunesDeSemana(fecha ?? contexto.hoy)
    const [resumen, pendientes] = await Promise.all([
      contexto.pedir<ResumenSemanal>("GET", `/entrenamiento/resumen-semanal?semana=${semana}`),
      contexto.pedir<ListadoUsuarios>("GET", "/usuarios?rol=cliente&estado=pendiente&limite=20"),
    ])
    const activar = recortar(
      pendientes.usuarios.map((u) => ({ cliente: nombreCompleto(u), cliente_id: u.id })),
      20,
      pendientes.total,
    )
    const comun = {
      semana: `del ${semana} al ${sumarDias(semana, 6)}`,
      clientes_activos: resumen.clientes.length,
    }
    const porActivar = {
      pendientes_de_activar: activar.visibles,
      aviso_pendientes: activar.aviso,
    }
    if (semana > contexto.hoy)
      return sinVacios({ ...comun, ...semanaFutura(resumen.clientes, semana), ...porActivar })

    const clientes = await porTandas(resumen.clientes, (c) => completar(contexto, c, semana))
    const filas = clientes.map((c) => {
      const { motivos, atencion } = motivosDe(c, semana, contexto.hoy)
      return {
        atencion,
        nombre: nombreCompleto(c),
        conEntrenos: c.sesionesPrevistas > 0,
        fila: sinVacios({
          cliente: nombreCompleto(c),
          cliente_id: c.clienteId,
          entrenos: entrenosDe(c),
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
      filas.filter((f) => !f.atencion && f.conEntrenos).map((f) => f.fila),
      60,
    )
    const suma = (dato: "sesionesPrevistas" | "sesionesEnviadas" | "porHacer"): number =>
      clientes.reduce((total, c) => total + c[dato], 0)
    return sinVacios({
      ...comun,
      entrenos: entrenosDe({
        sesionesPrevistas: suma("sesionesPrevistas"),
        sesionesEnviadas: suma("sesionesEnviadas"),
        porHacer: suma("porHacer"),
      }),
      necesitan_atencion: atencion.visibles,
      aviso_atencion: atencion.aviso,
      van_bien: resto.visibles,
      aviso_van_bien: resto.aviso,
      no_tenian_entrenos: filas.filter((f) => !f.atencion && !f.conEntrenos).map((f) => f.nombre),
      ...porActivar,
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

function planEnCorto(plan: PlanVigente, lunes: string, quedan: string) {
  const semana = Math.floor((Date.parse(lunes) - Date.parse(plan.semanaInicial)) / 604_800_000) + 1
  const fase = faseDeSemana(plan.bloque?.fases ?? [], semana)
  return sinVacios({
    nombre: plan.nombre,
    plan_id: plan.id,
    semana: semana >= 1 ? `${semana} de ${plan.semanas}` : `empieza el ${plan.semanaInicial}`,
    quedan,
    fase: fase?.nombre,
    objetivos: plan.bloque?.objetivos,
    otros_deportes: plan.bloque?.deportes.map(
      (d) => `${d.nombre} (${d.dias.map((dia) => DIAS[dia - 1]).join(", ")})`,
    ),
    pasos_diarios: plan.bloque?.pasosDiarios,
  })
}

function objetivoDePeso({ objetivoPeso: o }: ConfiguracionSeguimiento): string | null {
  if (!o) return null
  const rango = o.rangoKg && `, entre ${numero(o.rangoKg.minimo)} y ${numero(o.rangoKg.maximo)} kg`
  return `${o.direccion}${rango ?? ""}`
}

const verCliente = herramienta({
  nombre: "ver_cliente",
  titulo: "Ficha de un cliente",
  descripcion:
    "La ficha de un cliente en una sola llamada: datos de contacto, estado de la cuenta, consentimiento de salud, plan y fase actuales con lo que queda por hacer, entrenos de esta semana, últimos cinco entrenos enviados y molestias abiertas. Úsala antes de proponerle un plan o de contestar algo sobre esa persona. La app no guarda su nivel ni los días que puede entrenar: pregúntalos.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({ cliente_id: IdCliente }),
  async hacer(contexto, { cliente_id: id }) {
    await leerCliente(contexto, id)
    const semana = lunesDeSemana(contexto.hoy)
    const base = `/entrenamiento/clientes/${id}`
    const planDe = (lunes: string): Promise<PlanVigenteRespuesta> =>
      contexto.pedir("GET", `${base}/plan?semana=${lunes}`)
    const [
      ficha,
      consentimiento,
      actual,
      siguiente,
      agenda,
      { resultados },
      molestias,
      pendientes,
      configuracion,
    ] = await Promise.all([
      contexto.pedir<FichaDeUsuario>("GET", `/usuarios/${id}`),
      contexto.pedir<EstadoConsentimiento>("GET", `/seguimiento/clientes/${id}/consentimiento`),
      planDe(semana),
      planDe(sumarDias(semana, 7)),
      contexto.pedir<ListadoSesiones>("GET", `${base}/sesiones?semana=${semana}`),
      contexto.pedir<ListadoResultados>("GET", `${base}/resultados?limite=5`),
      contexto.pedir<ListadoMolestias>("GET", `${base}/molestias?estado=abierta&limite=20`),
      leerPendientes(contexto, id),
      contexto.pedir<ConfiguracionSeguimiento>("GET", `/seguimiento/clientes/${id}/configuracion`),
    ])
    const empezadas = await leerEmpezadas(contexto, agenda.sesiones)
    const [plan, despues] = [actual.plan, siguiente.plan]
    const cambia = despues !== null && despues.id !== plan?.id
    // Un plan sustituido sigue cubriendo esta semana, pero sus entrenos siguientes ya no existen.
    const domingo = sumarDias(semana, 6)
    const sustituido =
      plan &&
      cambia &&
      finDe(plan) > domingo &&
      !pendientes.some((p) => p.id === plan.id && p.hasta > domingo)
    const objetivos = plan?.bloque?.objetivos.length || despues?.bloque?.objetivos.length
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
      plan_actual: plan
        ? {
            ...planEnCorto(plan, semana, loQueQueda(plan.id, pendientes)),
            ...(sustituido && {
              sustituido: `por «${despues.nombre}» desde el ${despues.semanaInicial}`,
            }),
          }
        : "no tiene",
      plan_siguiente: cambia
        ? planEnCorto(despues, semana, loQueQueda(despues.id, pendientes))
        : null,
      otros_planes: pendientes
        .filter((p) => p.id !== plan?.id && p.id !== despues?.id)
        .map(describirCoincidente),
      objetivo_de_peso: consentimiento.vigente ? objetivoDePeso(configuracion) : null,
      no_consta: `La app no guarda su nivel${objetivos ? "" : ", sus objetivos"} ni los días que puede entrenar: pregúntalos antes de proponerle un plan.`,
      entrenos_de_esta_semana: agenda.sesiones.map((s) =>
        sesionDeAgenda(s, contexto.hoy, empezadas),
      ),
      ultimos_entrenos: resultados.map(resumenDeResultado),
      molestias_abiertas: consentimiento.vigente
        ? molestias.molestias.map(molestiaLeida)
        : "No se enseñan sin su consentimiento de datos de salud.",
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
    solo_comprobar: SoloComprobar,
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
    if (e.solo_comprobar) {
      const { usuarios } = await contexto.pedir<ListadoUsuarios>(
        "GET",
        `/usuarios${consulta({ buscar: alta.email, limite: 1 })}`,
      )
      const yaEsta = usuarios.find((u) => u.email === alta.email)
      if (yaEsta)
        throw new ErrorDeHerramienta(
          `${alta.email} ya es de ${nombreCompleto(yaEsta)} (${yaEsta.estado}). No hace falta otra cuenta.`,
        )
      return sinVacios({
        hecho: SOLO_COMPROBADO,
        cliente: [alta.nombre, alta.apellidos].filter(Boolean).join(" "),
        correo_de_activacion: `Se enviará a ${alta.email}`,
        telefono: datos.telefono,
        fecha_nacimiento: datos.fechaNacimiento,
        sexo: datos.sexo,
      })
    }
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
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id: id, accion, solo_comprobar }) {
    const cliente = await leerCliente(contexto, id)
    if (accion === "reenviar_activacion") {
      if (cliente.estado !== "pendiente")
        throw new ErrorDeHerramienta(
          `${cliente.nombre} está ${cliente.estado}: solo se reenvía a quien está pendiente de activar.`,
        )
      if (solo_comprobar) {
        // La dirección se enseña antes de enviar: quien reciba ese enlace elige la contraseña.
        const { email } = await contexto.pedir<FichaDeUsuario>("GET", `/usuarios/${id}`)
        return {
          cliente: cliente.nombre,
          hecho: SOLO_COMPROBADO,
          pasaria: `Se enviará un enlace nuevo a ${email} y el anterior dejará de valer.`,
        }
      }
      const { usuario, correoEnviado } = await contexto.pedir<ResultadoDeEnvio>(
        "POST",
        `/usuarios/${id}/reenviar-activacion`,
      )
      return {
        cliente: cliente.nombre,
        hecho: correoEnviado
          ? `Enlace nuevo enviado a ${usuario.email}. El anterior ya no vale.`
          : "No se pudo confirmar el envío. El fallo no anula el enlace anterior si seguía vigente. Puedes preparar una invitación por WhatsApp en la ficha.",
      }
    }
    if (solo_comprobar)
      return {
        cliente: cliente.nombre,
        estado: EXPLICACION[cliente.estado],
        hecho: SOLO_COMPROBADO,
        pasaria:
          accion === "desactivar"
            ? "No podrá entrar y se le cerrará la sesión al momento. No se borra nada."
            : "Podrá volver a entrar con su cuenta de siempre.",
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
