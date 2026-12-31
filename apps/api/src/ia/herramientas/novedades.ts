import {
  MarcarBandejaSchema,
  type NovedadesLeidas,
  type PaginaNotificacionesEntrenador,
  type TipoNovedadEntrenamiento,
} from "@alpha-omega/shared"
import { z } from "zod"

import { herramienta, validar, type ContextoIa } from "../herramienta.js"
import { consulta, momentoDe, recortar, sinVacios } from "./ayuda-seguimiento.js"

const SOLO_ENTRENADOR = ["entrenador"] as const
const MAX_CLIENTES = 60
type Buzon = PaginaNotificacionesEntrenador["clientes"][number]

const QUE_PASO: Record<TipoNovedadEntrenamiento, string> = {
  entrenamiento_enviado: "Ha enviado el entreno",
  sesion_revisada: "Sesión revisada",
  comentario: "Ha comentado el entreno",
  molestia: "Ha avisado de una molestia en",
  molestia_atendida: "Molestia atendida en",
  fecha_cambiada: "Ha cambiado de día",
  plan_publicado: "Plan publicado",
  sesion_ajustada: "Sesión ajustada",
}

async function leerBuzones(contexto: ContextoIa): Promise<Buzon[]> {
  const buzones: Buzon[] = []
  let despues: string | undefined
  do {
    const pagina = await contexto.pedir<PaginaNotificacionesEntrenador>(
      "GET",
      `/notificaciones/entrenador${consulta({ despues })}`,
    )
    buzones.push(...pagina.clientes)
    despues = pagina.siguiente ?? undefined
  } while (despues)
  return buzones
}

const sinLeer = ({ entrenamiento, seguimiento }: Buzon): number =>
  entrenamiento.sinLeer + seguimiento.sinLeer

/** El último aviso de cualquier canal: la API los da del más reciente al más antiguo. */
function ultimoAviso({ entrenamiento, seguimiento }: Buzon): string {
  const fechas = [entrenamiento.novedades[0]?.creadaEn, seguimiento.avisos[0]?.creadoEn]
  return fechas.reduce<string>((ultima, f) => (f && f > ultima ? f : ultima), "")
}

const verNovedades = herramienta({
  nombre: "ver_novedades",
  titulo: "Ver las notificaciones",
  descripcion:
    "Las notificaciones del entrenador que siguen sin leer, por cliente: entrenos enviados, comentarios, molestias, cambios de día y fotos recibidas. Úsala con «¿qué hay de nuevo?». Los textos de los comentarios están en ver_sesion, y las molestias, en ver_molestias. Leerlas aquí no las marca como leídas.",
  tipo: "lectura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    tambien_leidas: z
      .boolean()
      .default(false)
      .describe("true: incluye las últimas ya leídas de cada cliente."),
  }),
  async hacer(contexto, { tambien_leidas }) {
    const consultado = new Date().toISOString()
    const buzones = (await leerBuzones(contexto))
      .filter((b) => tambien_leidas || sinLeer(b) > 0)
      .sort((a, b) => ultimoAviso(b).localeCompare(ultimoAviso(a)))
    const { visibles, aviso } = recortar(buzones, MAX_CLIENTES)
    return sinVacios({
      resumen: buzones.some((b) => sinLeer(b) > 0) ? null : "No hay notificaciones sin leer.",
      clientes: visibles.map((b) => {
        const novedades = b.entrenamiento.novedades.filter((n) => tambien_leidas || !n.leidaEn)
        const fotos = b.seguimiento.avisos.filter((a) => a.vigente && !a.leidoEn)
        const ocultas = b.entrenamiento.sinLeer - novedades.filter((n) => !n.leidaEn).length
        return sinVacios({
          cliente: b.nombre,
          cliente_id: b.id,
          novedades: novedades.map((n) =>
            sinVacios({
              cuando: momentoDe(n.creadaEn),
              que: `${QUE_PASO[n.tipo]} «${n.sesionNombre}»`,
              sesion_id: n.sesionId,
              leida: tambien_leidas && n.leidaEn ? true : null,
            }),
          ),
          fotos_sin_revisar: fotos[0] && `Recibidas el ${momentoDe(fotos[0].creadoEn)}`,
          aviso: ocultas > 0 ? `Tiene ${ocultas} más sin leer, anteriores a estas.` : null,
        })
      }),
      aviso,
      consultado_en: consultado,
    })
  },
})

const marcarNovedadesLeidas = herramienta({
  nombre: "marcar_novedades_leidas",
  titulo: "Marcar notificaciones como leídas",
  descripcion:
    "Marca como leídas las notificaciones de unos clientes. Solo cuando el entrenador lo pida y ya se las hayas contado. Si a alguno le ha llegado algo después de consultarlas, sus notificaciones se quedan sin leer y te lo dice.",
  tipo: "escritura",
  roles: SOLO_ENTRENADOR,
  entrada: z.strictObject({
    cliente_ids: z.array(z.uuid()).min(1).max(MAX_CLIENTES).describe("Los de ver_novedades."),
    consultado_en: z.iso
      .datetime()
      .describe("El consultado_en que devolvió ver_novedades, tal cual."),
  }),
  async hacer(contexto, { cliente_ids, consultado_en }) {
    const pedidos = new Set(cliente_ids)
    const buzones = (await leerBuzones(contexto)).filter((b) => pedidos.has(b.id) && sinLeer(b) > 0)
    const nuevos = buzones.filter((b) => ultimoAviso(b) > consultado_en)
    const vistos = buzones.filter((b) => !nuevos.includes(b))
    let leidas = 0
    if (vistos.length > 0) {
      const datos = validar(MarcarBandejaSchema, {
        clientes: vistos.map(({ id, entrenamiento, seguimiento }) => ({
          id,
          entrenamiento:
            entrenamiento.sinLeer > 0
              ? { ultimaId: entrenamiento.novedades[0]!.id, total: entrenamiento.total }
              : null,
          fotos:
            seguimiento.sinLeer > 0
              ? { ultimaId: seguimiento.avisos[0]!.id, total: seguimiento.avisos.length }
              : null,
        })),
      })
      ;({ leidas } = await contexto.pedir<NovedadesLeidas>(
        "POST",
        "/notificaciones/entrenador/lecturas",
        datos,
      ))
    }
    return sinVacios({
      hecho: leidas > 0 ? `Marcadas como leídas: ${leidas}.` : "No había nada que marcar.",
      sin_marcar_por_tener_algo_nuevo: nuevos.map((b) => ({ cliente: b.nombre, cliente_id: b.id })),
    })
  },
})

export const HERRAMIENTAS_DE_NOVEDADES = [verNovedades, marcarNovedadesLeidas]
