import {
  SECCIONES_DE_SESION,
  type AsignarPlan,
  type Ejercicio,
  type EjercicioEnRutina,
  type PatronRutina,
  type SesionEnRutina,
} from "@alpha-omega/shared"
import { objetivoDeSerie, textoRir } from "../../entrenamiento/sesion/modelo"
import { decimalDeFase } from "../../entrenamiento/plan/ajustes-fase"

export type Tecnica = Pick<
  Ejercicio,
  "grupoPrincipal" | "pasos" | "instrucciones" | "evita" | "consejos"
>

export type RutinaPdf = {
  fichas?: Record<string, Tecnica>
  nombre: string
  patron: PatronRutina
  nombres: Record<string, string>
  plan?: Pick<AsignarPlan, "semanas" | "semanaInicial" | "bloque"> & { cliente: string }
}

const TITULOS = {
  calentamiento: "Calentamiento",
  principal: "Parte principal",
  circuito: "Circuito",
  final: "Vuelta a la calma",
}

export function seccionesDeSesion(sesion: SesionEnRutina): {
  seccion: (typeof SECCIONES_DE_SESION)[number]
  titulo: string
  minutos: string
  detalle: string
  ejercicios: EjercicioEnRutina[]
}[] {
  const tiempos = {
    calentamiento: sesion.partes?.calentamiento,
    principal: sesion.partes?.fuerza,
    circuito: sesion.partes?.cardio,
    final: sesion.partes?.calma,
  }
  return SECCIONES_DE_SESION.flatMap((seccion) => {
    const ejercicios = sesion.ejercicios.filter((e) => (e.seccion ?? "principal") === seccion)
    const tiempo = tiempos[seccion]
    if (!ejercicios.length && !tiempo) return []
    const circuito = seccion === "circuito" ? sesion.circuito : undefined
    return [
      {
        seccion,
        titulo: [TITULOS[seccion], circuito?.nombre].filter(Boolean).join(" · "),
        minutos: tiempo ? (/\d$/.test(tiempo) ? tiempo + " min" : tiempo) : "",
        detalle: circuito
          ? [
              circuito.vueltas === 1 ? "1 vuelta" : `${circuito.vueltas} vueltas`,
              circuito.descanso && `${circuito.descanso} entre vueltas`,
            ]
              .filter(Boolean)
              .join(" · ")
          : "",
        ejercicios,
      },
    ]
  })
}

export function filaDeEjercicio(
  e: EjercicioEnRutina,
  nombres: RutinaPdf["nombres"],
  vueltas?: number,
): {
  celdas: string[]
  notas: string[]
} {
  const nombre = nombres[e.ejercicioId]
  if (!nombre) throw new Error("Falta el nombre de un ejercicio.")
  const kg = (peso: number): string => `${decimalDeFase(peso)} kg`
  const series = e.series.map((s) => ({
    objetivo: objetivoDeSerie(s) + (s.tipoMedicion === "repeticiones" ? " rep" : ""),
    carga: s.pesoKg !== null ? kg(s.pesoKg) : e.calibrar ? "Calibrar" : "-",
  }))
  const primera = series[0]!
  const distintas = series.some((s) => s.objetivo !== primera.objetivo || s.carga !== primera.carga)
  // Una serie por vuelta. No multiplicar de nuevo por el número de vueltas.
  const porVuelta = e.seccion === "circuito" && vueltas === series.length
  const cantidad = porVuelta ? "" : `${series.length} × `
  const notas = [
    e.nota,
    e.indicaciones,
    e.alternativas?.length ? "Alternativas · " + e.alternativas.join(" / ") : "",
  ]
  if (distintas) {
    // Conserva en orden cada combinación de peso y objetivo de las plantillas del editor.
    notas.unshift(
      series
        .map((s, i) => `${i + 1}. ${s.objetivo}${s.carga !== "-" ? " · " + s.carga : ""}`)
        .join("   /   "),
    )
  }
  return {
    celdas: [
      nombre,
      e.dosis || (distintas ? `${series.length} series` : cantidad + primera.objetivo),
      textoRir(e.rir)?.slice(4) ?? "-",
      e.descanso ?? "-",
      distintas ? "Ver detalle" : primera.carga,
      e.subidaKg ? "+" + kg(e.subidaKg) : "-",
    ],
    notas: notas.filter((n): n is string => !!n),
  }
}
