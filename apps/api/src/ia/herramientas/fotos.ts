import {
  CrearSolicitudFotosSchema,
  vistasPendientes,
  type BandejaFotos,
  type ListadoSolicitudesFotos,
  type SolicitudFotos,
} from "@alpha-omega/shared"
import { z } from "zod"

import { ErrorDeHerramienta, herramienta, validar, type Herramienta } from "../herramienta.js"
import {
  Fecha,
  IdCliente,
  SoloComprobar,
  diaDe,
  faltaConsentimiento,
  leerCliente,
  operacionDe,
  persona,
  recortar,
  sinVacios,
} from "./ayuda-seguimiento.js"
import { siguientePaso } from "./textos-seguimiento.js"

/** Aquí nunca sale una foto ni nada que permita abrirla: solo si hay, de qué vista y desde cuándo. */

const SOLO_ENTRENADOR = ["entrenador"] as const
const VISTA = {
  frente: "frente",
  espalda: "espalda",
  perfil_izquierdo: "perfilIzquierdo",
  perfil_derecho: "perfilDerecho",
} as const
const VISTAS = Object.keys(VISTA) as (keyof typeof VISTA)[]
const nombreDeVista = (vista: string): string =>
  VISTAS.find((nombre) => VISTA[nombre] === vista)?.replace("_", " ") ?? vista

const ruta = (clienteId: string): string => `/seguimiento/clientes/${clienteId}/solicitudes-fotos`

const ESTADO = {
  pendiente: "pedida, el cliente aún no ha subido ninguna",
  recibida: "recibida, por revisar en la app",
  revisada: "revisada",
} as const

const leerSolicitud = (solicitud: SolicitudFotos): Record<string, unknown> =>
  sinVacios({
    pedida: diaDe(solicitud.creadaEn),
    estado: ESTADO[solicitud.estado],
    vistas: solicitud.vistas.map(nombreDeVista),
    faltan:
      solicitud.estado === "revisada"
        ? []
        : vistasPendientes(solicitud.vistas, solicitud.medios).map(nombreDeVista),
    fecha_limite: solicitud.fechaLimite,
    mensaje_que_se_le_puso: solicitud.mensaje,
  })

const verFotosPendientes = herramienta({
  nombre: "ver_fotos_pendientes",
  titulo: "Ver qué fotos faltan o están por revisar",
  descripcion:
    "Dice qué clientes tienen fotos de evolución por revisar y a quién se le han pedido y aún no las ha subido. Con un cliente, el detalle de sus peticiones. No da las imágenes ni enlaces: las fotos solo se miran y se marcan como revisadas en la app.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente.optional().describe("Omítelo para verlo de todos los clientes"),
  }),
  async hacer(contexto, { cliente_id }) {
    if (cliente_id !== undefined) {
      const cliente = await leerCliente(contexto, cliente_id)
      const { solicitudes, directas } = await contexto.pedir<ListadoSolicitudesFotos>(
        "GET",
        `${ruta(cliente_id)}?directas=1`,
      )
      const { visibles, aviso } = recortar(solicitudes.map(leerSolicitud), 10)
      const sueltas = directas?.fotos.length ?? 0
      return sinVacios({
        cliente: cliente.nombre,
        peticiones: visibles.length ? visibles : "No se le ha pedido ninguna foto.",
        aviso,
        subidas_por_su_cuenta_sin_revisar: sueltas
          ? `${directas?.hayMas ? "más de " : ""}${sueltas}`
          : null,
      })
    }
    const { clientes } = await contexto.pedir<BandejaFotos>("GET", "/seguimiento/bandeja-fotos")
    const nombre = (c: (typeof clientes)[number]) =>
      persona({ ...c, id: c.clienteId, estado: "activo" }).nombre
    const porRevisar = recortar(
      clientes.filter((c) => c.recibidas + (c.directas ?? 0) > 0),
      40,
    )
    const esperando = recortar(
      clientes.filter((c) => c.pendientes > 0),
      40,
    )
    return sinVacios({
      por_revisar: porRevisar.visibles.length
        ? porRevisar.visibles.map((c) =>
            sinVacios({
              cliente: nombre(c),
              cliente_id: c.clienteId,
              fotos: c.recibidas + (c.directas ?? 0),
              ultima_toma: c.ultimaToma,
            }),
          )
        : "Nada por revisar.",
      aviso_por_revisar: porRevisar.aviso,
      esperando_al_cliente: esperando.visibles.length
        ? esperando.visibles.map((c) =>
            sinVacios({
              cliente: nombre(c),
              cliente_id: c.clienteId,
              fotos_que_faltan: c.pendientes,
              fecha_limite: c.fechaLimite,
              fuera_de_plazo:
                c.fechaLimite !== null && c.fechaLimite < contexto.hoy ? true : undefined,
            }),
          )
        : "Nadie tiene fotos pendientes de subir.",
      aviso_esperando: esperando.aviso,
    })
  },
})

const pedirFotos = herramienta({
  nombre: "pedir_fotos",
  titulo: "Pedir fotos de evolución a un cliente",
  descripcion:
    "Pide a un cliente que suba fotos de evolución desde su app, con fecha límite y un mensaje breve si se quiere. Le llega un aviso y no se puede retirar la petición: por defecto solo comprueba; con el visto bueno, repite con solo_comprobar false. Lo habitual es frente, espalda y un perfil.",
  tipo: "delicada",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_id: IdCliente,
    vistas: z
      .array(z.enum(["frente", "espalda", "perfil_izquierdo", "perfil_derecho"]))
      .min(1)
      .max(4),
    fecha_limite: Fecha.optional().describe("Hasta cuándo se le dan. Omitida: sin límite"),
    mensaje: z
      .string()
      .optional()
      .describe("Indicación breve para el cliente, hasta 200 caracteres: «En ayunas y con luz»"),
    solo_comprobar: SoloComprobar,
  }),
  async hacer(contexto, { cliente_id, vistas, fecha_limite, mensaje, solo_comprobar }) {
    if (fecha_limite !== undefined && fecha_limite < contexto.hoy)
      throw new ErrorDeHerramienta(`Esa fecha límite ya ha pasado: hoy es ${contexto.hoy}.`)
    const cliente = await leerCliente(contexto, cliente_id)
    // Siempre en el mismo orden: la petición repetida se reconoce por su contenido.
    const pedidas = VISTAS.filter((vista) => vistas.includes(vista)).map((vista) => VISTA[vista])
    const datos = validar(CrearSolicitudFotosSchema, {
      operacionId: operacionDe(
        "fotos",
        cliente_id,
        contexto.hoy,
        pedidas.join(),
        fecha_limite ?? null,
        mensaje ?? null,
      ),
      vistas: pedidas,
      fechaLimite: fecha_limite ?? null,
      mensaje: mensaje || null,
    })
    const { solicitudes } = await contexto.pedir<ListadoSolicitudesFotos>("GET", ruta(cliente_id))
    const abiertas = solicitudes.filter((s) => s.estado !== "revisada")
    const resumen = {
      cliente: cliente.nombre,
      vistas: pedidas.map(nombreDeVista),
      fecha_limite: fecha_limite ?? "sin límite",
      ...(mensaje && { mensaje }),
    }
    if (solo_comprobar) {
      const consentimiento = await faltaConsentimiento(contexto, cliente)
      return sinVacios({
        pedidas: false,
        ...resumen,
        ya_tiene_abiertas: abiertas.map(leerSolicitud),
        conviene_revisar:
          consentimiento && `Podrá recibir la petición, pero no subir las fotos: ${consentimiento}`,
        siguiente_paso: siguientePaso(),
      })
    }
    const creada = await contexto.pedir<SolicitudFotos>("POST", ruta(cliente_id), datos)
    return {
      pedidas: true,
      ...resumen,
      aviso: solicitudes.some(({ id }) => id === creada.id)
        ? "Hoy ya se le habían pedido estas mismas fotos: no se ha duplicado."
        : "Ha recibido un aviso en su app.",
    }
  },
})

export const HERRAMIENTAS_DE_FOTOS: Herramienta[] = [verFotosPendientes, pedirFotos]
