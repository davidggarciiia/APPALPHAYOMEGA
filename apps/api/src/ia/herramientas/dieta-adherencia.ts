import type { Comida, ComidaRegistrada, DocumentoDieta } from "@alpha-omega/shared"

import { diaDe, indiceDelDia, nombreDelDia, sinVacios } from "./ayuda-seguimiento.js"

/** Una dieta y el tiempo que estuvo en vigor. */
export type DietaVigente = {
  id: string
  publicadaEn: string
  archivadaEn: string | null
  documento: DocumentoDieta
}

type Toma = { nombre: string; marcada: boolean; plato: string | null }
type DiaDeComidas = { fecha: string; tipo: string; tomas: Toma[] }
type Recuento = { marcadas: number; previstas: number }

export type Adherencia = {
  /** Días ya cerrados: el de hoy va aparte porque aún quedan comidas. */
  total: Recuento & { dias_completos: number; dias_con_menu: number }
  hoy: Record<string, unknown> | undefined
  dias: Record<string, unknown>[]
  porComida: (Recuento & { comida: string })[]
}

function platoElegido(comida: Comida, { eleccion }: ComidaRegistrada): string | null {
  if (eleccion.tipo === "plato") return eleccion.elegidos.map((e) => e.alimento).join(" + ")
  if (eleccion.tipo === "hecha" || comida.forma !== "alternativas") return null
  const opciones = comida.grupos.flatMap((grupo) => grupo.alternativas)
  return opciones.find(({ id }) => id === eleccion.alternativaId)?.titulo ?? null
}

/** Las que estuvieron en vigor algún rato de ese día, de la más nueva a la más antigua. */
export const dietasDelDia = <T extends Omit<DietaVigente, "documento">>(
  dietas: T[],
  fecha: string,
): T[] =>
  dietas
    .filter(
      ({ publicadaEn, archivadaEn }) =>
        diaDe(publicadaEn) <= fecha && (archivadaEn === null || diaDe(archivadaEn) >= fecha),
    )
    .sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn))

const marcadasDe = (tomas: Toma[]): number => tomas.filter((toma) => toma.marcada).length

function tomasDe(
  documento: DocumentoDieta,
  fecha: string,
  registradas: ComidaRegistrada[],
): DiaDeComidas {
  const tipo = documento.tiposDeDia.find(({ id }) => id === documento.semana[indiceDelDia(fecha)])!
  const comidas = documento.registroComidas === false ? [] : tipo.comidas
  return {
    fecha,
    tipo: tipo.nombre,
    tomas: comidas.map((comida) => {
      const registro = registradas.find((r) => r.fecha === fecha && r.comidaId === comida.id)
      return {
        nombre: comida.nombre,
        marcada: registro !== undefined,
        plato: registro ? platoElegido(comida, registro) : null,
      }
    }),
  }
}

const leerDia = ({ fecha, tipo, tomas }: DiaDeComidas): Record<string, unknown> =>
  sinVacios({
    fecha,
    dia: nombreDelDia(fecha),
    tipo_de_dia: tipo,
    marcadas: `${marcadasDe(tomas)} de ${tomas.length}`,
    eligio: tomas.flatMap((t) => (t.plato ? [`${t.nombre}: ${t.plato}`] : [])),
    sin_marcar: tomas.filter((t) => !t.marcada).map((t) => t.nombre),
  })

/**
 * Comidas marcadas frente a las que tocaban, con la dieta que el cliente tenía cada día. El día
 * en que se cambió de dieta cuenta la que más siguió: las comidas de la mañana son de la anterior.
 */
export function calcularAdherencia(
  dietas: DietaVigente[],
  registradas: ComidaRegistrada[],
  fechas: string[],
  hoy: string,
): Adherencia {
  const dias = fechas.flatMap((fecha) => {
    const [mejor] = dietasDelDia(dietas, fecha)
      .map(({ documento }) => tomasDe(documento, fecha, registradas))
      .sort((a, b) => marcadasDe(b.tomas) - marcadasDe(a.tomas))
    return mejor?.tomas.length ? [mejor] : []
  })
  const cerrados = dias.filter(({ fecha }) => fecha < hoy)
  const deHoy = dias.find(({ fecha }) => fecha === hoy)
  const tomas = cerrados.flatMap((dia) => dia.tomas)
  const nombres = [...new Set(tomas.map((toma) => toma.nombre))]
  return {
    total: {
      marcadas: marcadasDe(tomas),
      previstas: tomas.length,
      dias_completos: cerrados.filter((d) => marcadasDe(d.tomas) === d.tomas.length).length,
      dias_con_menu: cerrados.length,
    },
    hoy: deHoy && leerDia(deHoy),
    dias: cerrados.map(leerDia),
    porComida: nombres.map((comida) => {
      const suyas = tomas.filter((toma) => toma.nombre === comida)
      return { comida, marcadas: marcadasDe(suyas), previstas: suyas.length }
    }),
  }
}
