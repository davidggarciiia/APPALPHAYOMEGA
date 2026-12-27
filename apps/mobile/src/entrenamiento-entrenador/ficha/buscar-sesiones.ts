import { type EjercicioPrescrito, type ListadoResultados } from "@alpha-omega/shared"
import { fechaLegible } from "../../entrenamiento/fechas"
import { normalizar } from "../../lib/busqueda"
import { serieLegible } from "./progresion-modelo"
import { serieDelEjercicio } from "../marca-revision"

export type Sesion = ListadoResultados["resultados"][number]
export type Coincidencia = { ejercicio: EjercicioPrescrito; otras: number }

const clave = (texto: string) => normalizar(texto).replace(/[,.]+/g, " ").trim()

/** Solo las sesiones recibidas. Nunca se consulta el catálogo al escribir. */
type SesionIndexada = {
  sesion: Sesion
  texto: string
  ejercicios: { ejercicio: EjercicioPrescrito; texto: string }[]
}

export function indiceDeSesiones(resultados: Sesion[]): SesionIndexada[] {
  return resultados.map((sesion) => {
    const fecha = sesion.agenda.fechaActual
    const prescripcion = sesion.resultado.prescripcion
    return {
      sesion,
      texto: clave(
        `${prescripcion.nombre} ${fechaLegible(fecha)} ${fecha.split("-").reverse().join("/")} ${fecha}`,
      ),
      ejercicios: prescripcion.ejercicios.map((ejercicio) => ({
        ejercicio,
        texto: clave(ejercicio.nombre),
      })),
    }
  })
}

export function buscarSesiones(
  indice: SesionIndexada[],
  texto: string,
): { sesiones: Sesion[]; coincidencias: Map<string, Coincidencia> } {
  const partes = clave(texto).split(/\s+/).filter(Boolean)
  const sesiones: Sesion[] = []
  const coincidencias = new Map<string, Coincidencia>()
  for (const fila of indice) {
    const pendientes = partes.filter((parte) => !fila.texto.includes(parte))
    if (pendientes.length) {
      // Los términos del movimiento deben coincidir en un único ejercicio.
      const encontrados = fila.ejercicios.filter((e) =>
        pendientes.every((p) => e.texto.includes(p)),
      )
      if (!encontrados[0]) continue
      coincidencias.set(fila.sesion.agenda.id, {
        ejercicio: encontrados[0].ejercicio,
        otras: encontrados.length - 1,
      })
    }
    sesiones.push(fila.sesion)
  }
  return { sesiones, coincidencias }
}

/** Relaciona los valores reales por ID de serie. No usa los kilos prescritos como marca. */
export function marcaDeSesion(sesion: Sesion, ejercicio: EjercicioPrescrito): string {
  const marca = serieDelEjercicio(sesion.resultado, ejercicio)
  if (!marca) return "Sin series registradas"
  const rir = marca.rir
  return `${serieLegible(marca, true)}${rir != null ? ` · RIR ${rir === 5 ? "5+" : rir}` : ""}`
}
