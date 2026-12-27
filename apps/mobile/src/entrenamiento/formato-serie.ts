import type { Registro, ValoresEjecutados } from "@alpha-omega/shared"
import type { SerieConDistancia } from "./registro-modelo"
import { kg } from "./sesion/modelo"

/** La tabla conserva la unidad y el rango prescrito, con la carga delante. */
export function valoresDeFila(
  serie: SerieConDistancia | ValoresEjecutados | Registro["series"][number],
): string {
  let cantidad: string
  switch (serie.tipoMedicion) {
    case "repeticiones": {
      const maximo = "repeticionesMax" in serie ? serie.repeticionesMax : undefined
      cantidad =
        maximo !== undefined && maximo !== serie.repeticiones
          ? `${serie.repeticiones}–${maximo}`
          : String(serie.repeticiones ?? "—")
      break
    }
    case "tiempo":
      cantidad = `${serie.segundos ?? "—"} s`
      break
    case "distancia":
      cantidad = `${serie.metros ?? "—"} m`
      break
  }
  return serie.pesoKg === null
    ? `${cantidad}${serie.tipoMedicion === "repeticiones" ? " rep" : ""}`
    : `${kg(serie.pesoKg)} × ${cantidad}`
}
