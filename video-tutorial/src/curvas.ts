import { Easing, interpolate } from "remotion"

export const curva = {
  llega: Easing.bezier(0.16, 1, 0.3, 1),
  va: Easing.bezier(0.65, 0, 0.35, 1),
  sale: Easing.bezier(0.7, 0, 0.84, 0),
} as const

/** De 0 a 1 entre dos cuadros, con la curva de la casa. */
export const paso = (f: number, de: number, a: number, c: (t: number) => number = curva.llega): number =>
  interpolate(f, [de, a], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: c })
export const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t
