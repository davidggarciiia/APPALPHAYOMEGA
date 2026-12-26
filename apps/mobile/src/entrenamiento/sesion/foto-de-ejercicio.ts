import { normalizar } from "../../lib/busqueda"
import equivalencias from "./nombres-foto.json"

// Se enlazan nombres completos, nunca fragmentos. Una variante con otra máquina,
// postura o agarre conserva el icono del material o el mapa de la zona muscular.
export type FotoActividad = keyof typeof equivalencias
export const fotosDeActividad = Object.keys(equivalencias) as FotoActividad[]

const clave = (texto: string): string =>
  normalizar(texto)
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
const indice = new Map<string, FotoActividad>()
for (const id of fotosDeActividad) {
  for (const nombre of equivalencias[id]) indice.set(clave(nombre), id)
}

export function fotoDeEjercicio(nombre: string): FotoActividad | undefined {
  return indice.get(clave(nombre))
}
