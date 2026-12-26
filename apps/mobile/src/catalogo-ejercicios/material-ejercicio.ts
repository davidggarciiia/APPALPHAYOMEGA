import { normalizar } from "../lib/busqueda"

// Indicación visual, nunca clave de registro ni criterio para copiar marcas.
// Solo se presenta material nombrado por la ficha. Si hay duda se muestra la zona.
const MATERIALES = [
  ["Multipower", /\b(multipower|smith)\b/],
  ["Polea", /\b(poleas?|cables?|crossover)\b/],
  ["Mancuernas", /\b(mancuernas?|dumbbells?|db)\b/],
  ["Kettlebell", /\b(kettlebells?|pesas? rusas?|kb)\b/],
  ["Banda", /\b(bandas?|gomas?|minibands?|elastic bands?)\b/],
  ["Suspensión", /\b(trx|suspension|anillas)\b/],
  ["Máquina", /\b(maquinas?|contractora|lever|machine)\b/],
  ["Barra", /\b(barras?|barbells?)\b/],
  ["Balón", /\b(balon|pelota|fitball|swiss ball)\b/],
  ["Disco", /\b(discos?|plate)\b/],
  ["Banco", /\b(banco|bench)\b/],
] as const

export type Material = (typeof MATERIALES)[number][0]

export function materialDelEjercicio(nombre: string): Material | undefined {
  const texto = normalizar(nombre)
  if (/\b(sin|without)\b/.test(texto)) return undefined
  return MATERIALES.find(([, patron]) => patron.test(texto))?.[0]
}
