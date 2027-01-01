import { Platform, type ImageSourcePropType } from "react-native"
import { normalizar } from "../lib/busqueda"
import { estampaPropia } from "./estampas-propias"
import { ESTAMPAS } from "./indice-estampas"

/**
 * Un fotograma del vídeo 3D de cada ejercicio del catálogo: la postura, el material y el
 * músculo son los suyos. Las dibuja tools/animaciones-3d/estampas.mjs en public/ejercicios.
 */

/** FNV-1a de 32 bits. El nombre del archivo sale del nombre del ejercicio: no hay tabla que cargar. */
export function claveDeEstampa(nombre: string): string {
  const texto = normalizar(nombre)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36).padStart(7, "0")
}

const conocidas = new Set(ESTAMPAS.split(" "))

// Nombres completos de la misma variante, comprobados en los dos tamaños.
// La ficha y el vídeo se resuelven por separado.
const equivalencias = new Map([
  ["sentadilla con peso corporal", "Sentadilla en cuclillas (potty squat)"],
  ["puente de glúteos con minibanda", "Elevación de cadera con banda elástica"],
])

/** De la más cercana a la más lejana. El APK lleva las pequeñas dentro; las grandes se bajan. */
export function estampasDe(nombre: string, mini: boolean): ImageSourcePropType[] {
  const incluida = estampaPropia(nombre, mini)
  if (incluida !== undefined) return [incluida]
  const propia = claveDeEstampa(nombre)
  const equivalente = equivalencias.get(nombre.trim().toLowerCase())
  const clave = equivalente && !conocidas.has(propia) ? claveDeEstampa(equivalente) : propia
  if (!conocidas.has(clave)) return []
  const ruta = (tamano: "mini" | "grande"): string => `/ejercicios/${tamano}/${clave}.webp`
  if (Platform.OS === "web") return [{ uri: ruta(mini ? "mini" : "grande") }]
  const web = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, "")
  const dentro = { uri: `asset:/ejercicios/${clave}.webp` }
  const fuera = web ? [{ uri: web + ruta(mini ? "mini" : "grande") }] : []
  return mini ? [dentro, ...fuera] : [...fuera, dentro]
}
