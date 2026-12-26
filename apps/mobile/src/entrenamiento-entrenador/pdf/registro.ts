import type { EjercicioEnRutina } from "@alpha-omega/shared"
import { modoDeRir } from "../../entrenamiento/sesion/campos-serie"
import type { RutinaPdf } from "./modelo"
import {
  CAJA,
  FIN,
  LIMITE,
  MARGEN,
  borde,
  bronce,
  gris,
  lineas,
  numero,
  oro,
  type Pagina,
  type Recursos,
} from "./pagina"

const unidad = { repeticiones: "rep", tiempo: "s", distancia: "m" } as const
const ALTO_SERIE = 29
const CABECERA = 73

export function camposDeRegistro(ejercicio: EjercicioEnRutina): {
  unidad: string
  rir: "serie" | "final" | null
}[] {
  const modo = modoDeRir(ejercicio)
  return ejercicio.series.map((s, i) => ({
    unidad: unidad[s.tipoMedicion],
    rir:
      modo === "cadaSerie"
        ? "serie"
        : modo === "alFinalizarEjercicio" && i === ejercicio.series.length - 1
          ? "final"
          : null,
  }))
}

// Sin hojas extra. Solo incluimos el registro cuando cabe la sesión entera, con el
// mismo número de orden de la pauta, incluso si un ejercicio se repite en dos bloques.
export function registroEnPapel(
  p: Pagina,
  f: Recursos,
  inicio: number,
  ejercicios: EjercicioEnRutina[],
  nombres: RutinaPdf["nombres"],
): void {
  const series = ejercicios.reduce((total, e) => total + e.series.length, 0)
  if (!series || inicio + CABECERA + series * ALTO_SERIE > LIMITE) return
  const grupos = ejercicios.map((e) => {
    const nombre = lineas(nombres[e.ejercicioId]!, f.fuerte, 10, 183)
    const filas = camposDeRegistro(e)
    return { nombre, filas, alto: Math.max(filas.length * ALTO_SERIE, 13 * nombre.length + 14) }
  })
  const fin = inicio + CABECERA + grupos.reduce((s, g) => s + g.alto, 0)
  if (fin > LIMITE) return
  const conRir = grupos.some((g) => g.filas.some((fila) => fila.rir))
  let y = inicio + 17
  p.texto("TU REGISTRO", MARGEN, y + 18, f.titulo, 18)
  p.texto("FECHA", FIN - 127, y + 16, f.fuerte, 9, bronce)
  p.rect(FIN - 90, y + 18, 90, 0.7, gris)
  y += 29
  p.rect(MARGEN, y, CAJA, 24, oro, 0.32)
  for (const [x, texto] of [
    [8, "EJERCICIO"],
    [223, "SERIE"],
    [280, "KG"],
    [354, "RESULTADO"],
    [451, conRir ? "RIR" : ""],
  ] as const) {
    p.texto(texto, MARGEN + x, y + 16, f.fuerte, 9)
  }
  y += 27
  for (const [i, g] of grupos.entries()) {
    p.texto(numero(i + 1), MARGEN + 8, y + 18, f.fuerte, 10, bronce)
    g.nombre.forEach((v, j) => p.texto(v, MARGEN + 31, y + 18 + j * 13, f.fuerte, 10))
    for (const [j, fila] of g.filas.entries()) {
      const base = y + ALTO_SERIE * j + 18
      p.texto(String(j + 1), MARGEN + 233, base, f.fuerte, 10)
      p.rect(MARGEN + 280, base + 2, 49, 0.7, gris)
      p.rect(MARGEN + 354, base + 2, 52, 0.7, gris)
      p.texto(fila.unidad, MARGEN + 412, base, f.texto, 10, gris)
      if (fila.rir) p.rect(MARGEN + 451, base + 2, 32, 0.7, gris)
      if (fila.rir === "final") p.texto("final", MARGEN + 488, base, f.fuerte, 9, bronce)
    }
    y += g.alto
    p.rect(MARGEN, y, CAJA, 0.7, borde)
  }
  if (y + 62 <= LIMITE) {
    p.texto("NOTAS", MARGEN, y + 26, f.fuerte, 9, bronce)
    p.rect(MARGEN + 45, y + 28, CAJA - 45, 0.7, borde)
    p.rect(MARGEN, y + 54, CAJA, 0.7, borde)
  }
}
