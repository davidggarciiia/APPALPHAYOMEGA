import {
  copiarComida,
  DIAS_SEMANA,
  nuevoTipo,
  type DietaEditable,
  type GeneradorDeIds,
} from "./editor-modelo"

/** Solo distribuyen días. Los alimentos y los objetivos quedan en manos del profesional. */
export const DISTRIBUCIONES = {
  entreno: {
    nombre: "Entreno y descanso",
    tipos: ["Entreno", "Descanso"],
    semana: [0, 1, 0, 1, 0, 1, 1],
  },
  laborables: {
    nombre: "Entre semana y fin de semana",
    tipos: ["Laborable", "Fin de semana"],
    semana: [0, 0, 0, 0, 0, 1, 1],
  },
  turnos: {
    nombre: "Por turnos",
    tipos: ["Mañana", "Tarde", "Noche"],
    semana: [0, 0, 1, 1, 2, 2, 2],
  },
  diario: {
    nombre: "Un menú por día",
    tipos: DIAS_SEMANA.map((dia) => dia[0]!.toUpperCase() + dia.slice(1)),
    semana: [0, 1, 2, 3, 4, 5, 6],
  },
} as const
export type Distribucion = keyof typeof DISTRIBUCIONES

export function semanaVacia(dieta: DietaEditable): boolean {
  const tipo = dieta.tipos[0]
  return (
    dieta.tipos.length === 1 &&
    tipo !== undefined &&
    tipo.nombre === "Todos los días" &&
    tipo.comidas.length === 0 &&
    Object.values(tipo.objetivo).every((v) => v === "") &&
    tipo.margenKcal === undefined &&
    dieta.semana.every((id) => id === tipo.id)
  )
}

export function distribuirSemana(
  dieta: DietaEditable,
  distribucion: Distribucion,
  ids: GeneradorDeIds,
): DietaEditable {
  if (!semanaVacia(dieta)) return dieta
  const propuesta = DISTRIBUCIONES[distribucion]
  const tipos = propuesta.tipos.map((nombre, n) =>
    n === 0 ? { ...dieta.tipos[0]!, nombre } : nuevoTipo(ids, nombre),
  )
  return { ...dieta, tipos, semana: propuesta.semana.map((n) => tipos[n]!.id) }
}

export function diasDelTipo(
  semana: readonly (string | number | null)[],
  tipo: string | number,
): string {
  const dias = DIAS_SEMANA.filter((_, n) => semana[n] === tipo)
  if (dias.length === 0) return "Sin asignar"
  if (dias.length === 7) return "Todos los días"
  if (dias.length === 1) return dias[0]!
  if (dias.length >= 3 && semana.lastIndexOf(tipo) - semana.indexOf(tipo) === dias.length - 1)
    return `de ${dias[0]} a ${dias.at(-1)}`
  return `${dias.slice(0, -1).join(", ")} y ${dias.at(-1)}`
}

/** Solo copia entre tipos del mismo borrador. Nunca trunca la selección ni sustituye comidas. */
export function copiarEntreTipos(
  dieta: DietaEditable,
  destino: string,
  seleccion: string[],
  ids: GeneradorDeIds,
): DietaEditable {
  const tipo = dieta.tipos.find((t) => t.id === destino)
  const comidas = dieta.tipos
    .filter((t) => t.id !== destino)
    .flatMap((t) => t.comidas)
    .filter((c) => seleccion.includes(c.id))
  if (!tipo || comidas.length === 0 || comidas.length + tipo.comidas.length > 10) return dieta
  const copias = comidas.map((c) => copiarComida(c, ids))
  return {
    ...dieta,
    tipos: dieta.tipos.map((t) =>
      t.id === destino ? { ...t, comidas: [...t.comidas, ...copias] } : t,
    ),
  }
}
