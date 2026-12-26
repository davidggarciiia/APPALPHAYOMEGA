import { ZONA_AGENDA, type ComidaRegistrada, type DietaPublicada } from "@alpha-omega/shared"
import { subtituloDeComida, tipoDelDia } from "./hoy-modelo"

export type RegistroComidasDia = {
  fecha: string
  estado: "anterior" | "sinMenu" | "consulta" | "desconocido" | "disponible"
  tipo: string | null
  esperadas: number
  hechas: number
  anteriores: number
  platos: { id: string; nombre: string; detalle: string; hecha: boolean }[]
}

const calendario = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_AGENDA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** La API conserva registros históricos. El plan de hoy no sirve para
 * calcular lo que se esperaba antes de su publicación. */
export function registroPeriodo(
  dieta: DietaPublicada | null,
  comidas: ComidaRegistrada[] | null,
  fechas: string[],
): RegistroComidasDia[] {
  const fechaPublicada = dieta && calendario.formatToParts(new Date(dieta.publicadaEn))
  const publicada =
    fechaPublicada &&
    ["year", "month", "day"]
      .map((parte) => fechaPublicada.find((p) => p.type === parte)!.value)
      .join("-")
  return fechas.map((fecha): RegistroComidasDia => {
    const antes = !!publicada && fecha < publicada
    const tipo = dieta && !antes ? tipoDelDia(dieta.documento, fecha) : null
    const registros = comidas?.filter((c) => c.fecha === fecha) ?? []
    const anteriores = registros.filter((c) => c.dietaId !== dieta?.id).length
    const base = {
      fecha,
      anteriores,
      tipo: tipo?.nombre ?? null,
      hechas: 0,
      esperadas: 0,
      platos: [],
    }
    if (!comidas) return { ...base, estado: "desconocido" }
    if (antes) return { ...base, estado: "anterior" }
    if (!tipo?.comidas.length) return { ...base, estado: "sinMenu" }
    if (dieta?.documento.registroComidas === false) return { ...base, estado: "consulta" }
    const platos = tipo.comidas.map((comida) => {
      const registro = registros.find((r) => r.dietaId === dieta?.id && r.comidaId === comida.id)
      return {
        id: comida.id,
        nombre: comida.nombre,
        hecha: !!registro,
        detalle: registro ? subtituloDeComida(comida, registro) : "Sin registrar",
      }
    })
    return {
      ...base,
      estado: "disponible",
      platos,
      hechas: platos.filter((c) => c.hecha).length,
      esperadas: platos.length,
    }
  })
}

export function resumenDeRegistro(
  dias: RegistroComidasDia[],
): { hechas: number; esperadas: number; completos: number; conMenu: number } | null {
  if (dias.some((d) => d.estado === "desconocido")) return null
  return dias.reduce(
    (ac, dia) => {
      if (!dia.esperadas) return ac
      ac.hechas += dia.hechas
      ac.esperadas += dia.esperadas
      ac.conMenu++
      if (dia.hechas === dia.esperadas) ac.completos++
      return ac
    },
    { hechas: 0, esperadas: 0, completos: 0, conMenu: 0 },
  )
}
