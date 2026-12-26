import type { MedioFoto, SolicitarSubida } from "@alpha-omega/shared"
import type { ApiMedios } from "./medios-api"
import { liberarFoto, type FotoPreparada } from "./preparar-foto"

/** Reintentar al salir si el móvil no deja borrar una copia temporal. */
export function soltarCopia(uri: string, porLiberar: Set<string>): void {
  if (liberarFoto(uri) === "fallo") porLiberar.add(uri)
  else porLiberar.delete(uri)
}

/** Tanto la visita como la solicitud reintentan con la misma operación y un enlace nuevo. */
export async function subirFoto(
  api: Pick<ApiMedios, "solicitarSubida" | "confirmar">,
  datos: Omit<SolicitarSubida, "tipoMime" | "bytes">,
  foto: FotoPreparada,
  cancelacion: AbortController,
  alConfirmar: () => void,
): Promise<MedioFoto> {
  const { signal } = cancelacion
  const limite = setTimeout(() => cancelacion.abort(), 30_000)
  try {
    const { medio, subida } = await api.solicitarSubida({
      ...datos,
      tipoMime: foto.tipoMime,
      bytes: foto.bytes,
    })
    if (signal.aborted) throw new Error("Subida cancelada")
    if (subida) {
      const archivo = await (await fetch(foto.uri, { signal })).blob()
      try {
        const respuesta = await fetch(subida.url, {
          method: subida.metodo,
          headers: subida.cabeceras,
          body: archivo,
          signal,
        })
        if (!respuesta.ok) throw new Error("No se pudo subir el archivo")
      } finally {
        ;(archivo as Blob & { close?: () => void }).close?.()
      }
    }
    if (signal.aborted) throw new Error("Subida cancelada")
    alConfirmar()
    return await api.confirmar(medio.id)
  } finally {
    clearTimeout(limite)
  }
}
