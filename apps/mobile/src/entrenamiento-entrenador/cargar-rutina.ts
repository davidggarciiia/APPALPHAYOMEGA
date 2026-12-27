import { MAX_FICHAS_POR_LOTE, type Ejercicio, type PatronRutina } from "@alpha-omega/shared"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { desdeSesion, type SesionEditable } from "./editor-modelo"

export async function fichasDelPatron(
  patron: PatronRutina,
  catalogo: Pick<ApiDeCatalogo, "leer" | "lote">,
  disponibles: Record<string, Ejercicio> = {},
  signal?: AbortSignal,
): Promise<{
  nombres: Record<string, string>
  retirados: string[]
  fichas: Record<string, Ejercicio>
}> {
  const ids = [...new Set(patron.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicioId)))]
  const faltan = ids.filter((id) => !disponibles[id])
  const fichas = { ...disponibles }
  let lote = catalogo.lote
  for (let i = 0; i < faltan.length;) {
    if (signal?.aborted) throw new Error("Carga cancelada.")
    if (lote) {
      const grupo = faltan.slice(i, i + MAX_FICHAS_POR_LOTE)
      const pagina = await (signal ? lote(grupo, signal) : lote(grupo))
      if (signal?.aborted) throw new Error("Carga cancelada.")
      if (pagina) {
        for (const e of pagina) fichas[e.id] = e
        i += MAX_FICHAS_POR_LOTE
        continue
      }
      // El servidor anterior no dispone de esta ruta. Un solo intento por rutina.
      lote = undefined
    }
    const pagina = await Promise.all(
      faltan.slice(i, i + 10).map((id) => (signal ? catalogo.leer(id, signal) : catalogo.leer(id))),
    )
    if (signal?.aborted) throw new Error("Carga cancelada.")
    for (const e of pagina) fichas[e.id] = e
    i += 10
  }
  const ejercicios = ids.map((id) => {
    const ficha = fichas[id]
    if (!ficha || ficha.id !== id) throw new Error("Falta un ejercicio de la rutina.")
    return ficha
  })
  return {
    fichas: Object.fromEntries(ejercicios.map((e) => [e.id, e])),
    nombres: Object.fromEntries(ejercicios.map((e) => [e.id, e.nombre])),
    retirados: ejercicios.filter((e) => e.estado === "retirado").map((e) => e.nombre),
  }
}

export async function cargarRutina(
  patron: PatronRutina,
  catalogo: ApiDeCatalogo,
  signal?: AbortSignal,
): Promise<{ sesiones: SesionEditable[]; retirados: string[] }> {
  const { nombres, retirados, fichas } = await fichasDelPatron(patron, catalogo, {}, signal)
  return { sesiones: patron.sesiones.map((s) => desdeSesion(s, nombres, fichas)), retirados }
}
