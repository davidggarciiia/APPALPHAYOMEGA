import { CAPITULOS, GUION, trocea } from "../guion.mjs"

export const FPS = 30
/** Cuadros de la portadilla dorada de cada capítulo; la voz arranca cuando ya se está yendo. */
export const CARTA = 50
const ENTRA_VOZ = 41

export type Voz = { motor: string; credito: string; lineas: Record<string, { dur: number; palabras: [number, number][]; cortes: (number | null)[] }> }
export type Palabra = { v: string; de: number; a: number }
export type Trozo = { desde: number; recorte: [number, number] }
export type Escena = {
  id: string
  cap: string
  de: number
  a: number
  /** Primer y último cuadro con voz. */
  voz: [number, number]
  palabras: Palabra[]
  marcas: Record<string, number>
  trozos: Trozo[]
}
export type Capitulo = { id: string; n: string; titulo: string; de: number; a: number }
export type Linea = { escenas: Escena[]; capitulos: Capitulo[]; total: number }
/** Aire de cada escena, en cuadros: antes y después de la voz, y pausas justo antes de una marca. */
export type Aire = Record<string, { antes?: number; despues?: number; pausas?: Record<string, number> }>

/** Convierte la voz medida en la línea de tiempo entera. Todo lo demás se mueve con sus marcas. */
export function linea(voz: Voz, aire: Aire): Linea {
  const escenas: Escena[] = [], capitulos: Capitulo[] = []
  let t = 0
  for (const cap of CAPITULOS as { id: string; n: string; titulo: string }[]) {
    const inicio = t
    if (cap.n) t += ENTRA_VOZ
    for (const g of (GUION as { id: string; cap: string; texto: string }[]).filter((x) => x.cap === cap.id)) {
      const v = voz.lineas[g.id]
      if (!v) throw new Error("Falta la voz de «" + g.id + "»: node voz.mjs")
      const { antes = 5, despues = 12, pausas = {} } = aire[g.id] ?? {}
      const { palabras: guion } = trocea(g.texto) as { palabras: { v: string; marcas: string[] }[] }
      const de = t, v0 = t + antes
      const palabras: Palabra[] = [], marcas: Record<string, number> = {}, trozos: Trozo[] = []
      let hueco = 0, corte = 0
      // Una pausa no parte la frase: se adelanta hasta donde la voz ya respiraba (cuatro palabras como mucho).
      const pausaAntes = guion.map(() => 0)
      guion.forEach((p, i) => {
        const pausa = p.marcas.reduce((s, m) => s + (pausas[m] ?? 0), 0)
        for (let k = i; pausa && k >= Math.max(0, i - 4); k--)
          if (k === 0 || /[.,:;?!]$/.test(guion[k - 1]!.v)) { pausaAntes[k]! += pausa; break }
      })
      guion.forEach((p, i) => {
        const [ini, fin] = v.palabras[i] ?? [v.dur, v.dur]
        const calla = v.cortes[i]
        if (pausaAntes[i] && typeof calla === "number") {
          const c = Math.round(calla * FPS)
          if (c > corte) trozos.push({ desde: v0 + corte + hueco, recorte: [corte, c] })
          corte = c
          hueco += pausaAntes[i]!
        }
        const f = v0 + hueco + Math.round(ini * FPS)
        for (const m of p.marcas) marcas[m] = f
        palabras.push({ v: p.v, de: f, a: v0 + hueco + Math.round(fin * FPS) })
      })
      const largo = Math.ceil(v.dur * FPS)
      trozos.push({ desde: v0 + corte + hueco, recorte: [corte, largo] })
      t = v0 + hueco + largo + despues
      escenas.push({ id: g.id, cap: cap.id, de, a: t, voz: [v0, v0 + hueco + largo], palabras, marcas, trozos })
    }
    capitulos.push({ ...cap, de: inicio, a: t })
  }
  return { escenas, capitulos, total: t }
}

/** «peso», «peso+10», «ini-4», «fin»: un instante de la escena en cuadros absolutos. */
export function cuando(e: Escena, x: string | number): number {
  if (typeof x === "number") return e.de + x
  const m = /^([a-z]+)([+-]\d+)?$/.exec(x)
  if (!m?.[1]) throw new Error("Instante mal escrito: " + x)
  const base = m[1] === "ini" ? e.de : m[1] === "fin" ? e.a : e.marcas[m[1]]
  if (base === undefined) throw new Error(`«${e.id}» no tiene la marca «${m[1]}»`)
  return base + Number(m[2] ?? 0)
}
