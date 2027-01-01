import type { ImageSourcePropType } from "react-native"
import { estampasDe } from "../../catalogo-ejercicios/estampas"
import { fotoDeEjercicio } from "./foto-de-ejercicio"
import { fotosPrincipales, miniaturas } from "./recursos-foto"

/** En orden de preferencia: si una no carga, se prueba la siguiente. */
export type ImagenEjercicio = readonly ImageSourcePropType[]

const vistas = new Map<string, ImagenEjercicio | undefined>()

/**
 * Solo imágenes del propio ejercicio. Si no hay ninguna (uno creado por el entrenador) no se
 * sustituye por una foto del material: quien la pide enseña el pictograma o la zona muscular.
 */
export function imagenDeEjercicio(nombre: string, mini = false): ImagenEjercicio | undefined {
  const clave = (mini ? "m" : "g") + nombre
  if (vistas.has(clave)) return vistas.get(clave)
  const foto = fotoDeEjercicio(nombre)
  const imagenes = estampasDe(nombre, mini)
  if (foto) imagenes.push((mini ? miniaturas : fotosPrincipales)[foto])
  const resultado = imagenes.length ? imagenes : undefined
  vistas.set(clave, resultado)
  return resultado
}
