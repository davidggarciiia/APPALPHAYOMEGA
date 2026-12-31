import { PLANOS, type Caja, type Toma } from "./escenas.ts"
import { cuando, type Escena, type Linea } from "./tiempo.ts"
import { curva, mezcla, paso } from "./curvas.ts"

export type DatosToma = { cuadros: number; ancho: number; alto: number; mapa: number[]; toques: { cuadro: number; x: number; y: number }[] }
export type Tomas = Record<string, DatosToma>
/** Pantallas dibujadas a mano, sin captura detrás. */
export const DIBUJADAS = ["conversacion"]
/** Alto de la barra del navegador en las páginas web, en px CSS. */
export const BARRA_WEB = 56

export type Tramo = {
  /** null = no hay móvil a la vista. */
  id: string | null
  de: number
  anclas: [number, number][]
  llega: Toma["llega"]
  web?: string
  quien?: string
  toques: { t: number; x: number; y: number }[]
  /** Primera del capítulo: lo anterior quedó tapado por la portadilla. */
  primera: boolean
}
export type Foco = { de: number; a: number; caja: Caja; r: number }
export type Pista = { tramos: Tramo[]; camara: { t: number; z: number; y: number; dura: number }[]; focos: Foco[] }

const ultimo = (d: DatosToma | undefined): number => (d ? d.cuadros - 1 : 0)

/** Cuadro de la toma que se ve en el instante `t`. */
export function cuadroEn(tramo: Tramo, t: number, tomas: Tomas): number {
  const fin = ultimo(tomas[tramo.id ?? ""]), an = tramo.anclas
  const primera = an[0], final = an[an.length - 1]
  if (!primera || !final) return 0
  if (t <= primera[0]) return Math.max(0, primera[1] - (primera[0] - t))
  if (t >= final[0]) return Math.min(fin, final[1] + (t - final[0]))
  for (let i = 0; i < an.length - 1; i++) {
    const [t0, f0] = an[i]!, [t1, f1] = an[i + 1]!
    if (t >= t1) continue
    const dt = t1 - t0, df = f1 - f0
    return df >= dt ? Math.round(f0 + ((t - t0) * df) / dt) : Math.min(f0 + (t - t0), Math.max(f0, f1 - 1))
  }
  return fin
}

/** Instante en el que se ve un cuadro: para poner el dedo donde la captura tocó. */
function instanteDe(an: [number, number][], c: number): number {
  const primera = an[0]!, final = an[an.length - 1]!
  if (c <= primera[1]) return primera[0] - (primera[1] - c)
  if (c >= final[1]) return final[0] + (c - final[1])
  for (let i = 0; i < an.length - 1; i++) {
    const [t0, f0] = an[i]!, [t1, f1] = an[i + 1]!
    if (c >= f1) continue
    const dt = t1 - t0, df = f1 - f0
    return Math.round(df >= dt ? t0 + ((c - f0) * dt) / df : t0 + (c - f0))
  }
  return final[0]
}

export function compila(l: Linea, tomas: Tomas): Pista {
  const tramos: Tramo[] = [], camara: Pista["camara"] = [], focos: Foco[] = []
  let cap = ""
  for (const e of l.escenas) {
    const p = PLANOS[e.id]
    if (!p) throw new Error("Falta el plano de «" + e.id + "»")
    const primera = cap !== e.cap && !!l.capitulos.find((c) => c.id === e.cap)?.n
    cap = e.cap
    if (p.pieza) tramos.push({ id: null, de: e.de, anclas: [], llega: undefined, toques: [], primera })
    p.tomas?.forEach((x, i) => {
      if (!tomas[x.id] && !DIBUJADAS.includes(x.id)) throw new Error("Falta la toma «" + x.id + "»")
      const anclas = x.anclas.map(([en, c]) => [cuando(e, en), c] as [number, number])
      const a0 = anclas[0]!
      const de = x.de !== undefined ? cuando(e, x.de) : i === 0 ? e.de : a0[0] - a0[1]
      const crudos = [...(tomas[x.id]?.toques ?? []), ...(x.toque ? [{ cuadro: x.toque[0], x: x.toque[1], y: x.toque[2] }] : [])]
      tramos.push({ id: x.id, de, anclas, llega: x.llega, web: x.web, quien: x.quien, primera: primera && i === 0 && !p.pieza, toques: crudos.map((q) => ({ t: instanteDe(anclas, q.cuadro), x: q.x, y: q.y })) })
    })
    p.camara?.forEach(([en, z, y, dura]) => {
      const web = tramoEn(tramos, cuando(e, en))?.web ? BARRA_WEB : 0
      camara.push({ t: cuando(e, en), z, y: z < 1.2 ? y : y + web, dura: dura ?? (en === "ini" && p.tomas?.[0]?.llega === "cambio" ? 0 : 24) })
    })
    p.focos?.forEach((f) => focos.push({ de: cuando(e, f.en), a: cuando(e, f.a), caja: f.caja, r: f.r ?? 16 }))
  }
  // Un toque solo cuenta mientras su toma está a la vista.
  tramos.forEach((s, i) => { const hasta = tramos[i + 1]?.de ?? l.total; s.toques = s.toques.filter((q) => q.t >= s.de && q.t < hasta) })
  return { tramos, camara, focos }
}

export function tramoEn(tramos: Tramo[], t: number): Tramo | undefined {
  let s: Tramo | undefined
  for (const x of tramos) if (x.de <= t) s = x
  return s
}

export function camaraEn(p: Pista, t: number): { z: number; y: number } {
  const valor = (i: number, t: number): { z: number; y: number } => {
    const k = p.camara[i]
    if (!k) return { z: 1.1, y: 400 }
    if (t < k.t) return valor(i - 1, t)
    const u = k.dura ? paso(t, k.t, k.t + k.dura, curva.va) : 1
    if (u >= 1) return { z: k.z, y: k.y }
    const a = valor(i - 1, k.t)
    return { z: mezcla(a.z, k.z, u), y: mezcla(a.y, k.y, u) }
  }
  let i = p.camara.length - 1
  while (i >= 0 && p.camara[i]!.t > t) i--
  const v = valor(i, t)
  // Nunca se ve más allá del marco: el móvil ocupa siempre la altura.
  const alto = 500 / v.z, min = alto - 53, max = 853 - alto
  return { z: v.z, y: min > max ? 400 : Math.min(max, Math.max(min, v.y)) }
}

/** Recuadro del instante: si el siguiente viene pegado, el mismo recuadro viaja hasta él. */
export function focoEn(focos: Foco[], t: number): { x: number; y: number; w: number; h: number; r: number; o: number } | null {
  const i = focos.findLastIndex((f) => f.de - 2 <= t), f = focos[i]
  if (!f) return null
  const previo = focos[i - 1], luego = focos[i + 1]
  const viene = previo && f.de - previo.a <= 12, sigue = luego && luego.de - f.a <= 12
  const u = viene ? paso(t, f.de - 2, f.de + 13, curva.va) : 1, de = viene ? previo : f
  const o = (viene ? 1 : paso(t, f.de - 2, f.de + 9)) * (sigue ? 1 : 1 - paso(t, f.a, f.a + 8, curva.va))
  if (o <= 0) return null
  const [x, y, w, h] = f.caja.map((v, k) => mezcla(de.caja[k]!, v, u)) as Caja
  return { x, y, w, h, r: mezcla(de.r, f.r, u), o }
}

export const escenaEn = (l: Linea, t: number): Escena => {
  let s = l.escenas[0]!
  for (const e of l.escenas) if (e.de <= t) s = e
  return s
}
