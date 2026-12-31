import {
  ETIQUETA_DE_SINTOMA,
  ETIQUETA_DE_ZONA,
  type ListadoResultados,
  type Molestia,
  type ResultadoEntrenamiento,
  type ResumenSesion,
} from "@alpha-omega/shared"

import { momentoDe, sinVacios } from "./ayuda-seguimiento.js"
import { fechaConDia, NIVEL_DE_MOLESTIA } from "./texto-entreno.js"

export function estadoDeSesion(
  { agenda, enviadoEn }: Pick<ResumenSesion, "agenda" | "enviadoEn">,
  hoy: string,
  empezada: boolean,
): "enviado" | "empezado, sin enviar" | "sin enviar" | "pendiente" {
  if (enviadoEn) return "enviado"
  if (empezada) return "empezado, sin enviar"
  return agenda.fechaActual < hoy ? "sin enviar" : "pendiente"
}

export function sesionDeAgenda(
  sesion: ResumenSesion,
  hoy: string,
  empezadas: ReadonlySet<string>,
): Record<string, unknown> {
  return {
    fecha: fechaConDia(sesion.agenda.fechaActual),
    sesion: sesion.nombre,
    sesion_id: sesion.agenda.id,
    estado: estadoDeSesion(sesion, hoy, empezadas.has(sesion.agenda.id)),
  }
}

export function cumplimiento({ series }: Pick<ResultadoEntrenamiento, "series">): string {
  return `${series.filter((s) => s.hecha).length} de ${series.length}`
}

export function resumenDeResultado({
  agenda,
  resultado,
}: ListadoResultados["resultados"][number]): Record<string, unknown> {
  return sinVacios({
    fecha: fechaConDia(agenda.fechaActual),
    sesion: resultado.prescripcion.nombre,
    sesion_id: agenda.id,
    series_hechas: cumplimiento(resultado),
    esfuerzo: resultado.cierre ? `${resultado.cierre.esfuerzo}/10` : null,
    nota_del_cliente: resultado.notas,
  })
}

export function molestiaLeida(m: Molestia): Record<string, unknown> {
  return sinVacios({
    molestia_id: m.id,
    zona: ETIQUETA_DE_ZONA[m.zona],
    intensidad: `${m.intensidad}/10`,
    nivel: NIVEL_DE_MOLESTIA[m.nivel],
    sintomas: m.sintomas.map((s) => ETIQUETA_DE_SINTOMA[s]),
    ejercicio: m.ejercicio,
    serie: m.serie,
    avisada: momentoDe(m.creadaEn),
    sesion_id: m.sesionId,
    nota_del_cliente: m.nota,
    estado: m.estado,
    tu_respuesta: m.respuesta,
  })
}
