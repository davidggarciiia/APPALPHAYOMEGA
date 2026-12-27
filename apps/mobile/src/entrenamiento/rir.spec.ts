import { rirLegible } from "./rir"

it.each([
  [0, "0", "0"],
  [1, "1", "1"],
  [4, "4", "4"],
  [5, "5+", "5 o más"],
  [undefined, "—", "sin registrar"],
  [null, "—", "sin registrar"],
] as const)("presenta RIR %s sin perder su significado", (rir, texto, voz) => {
  expect(rirLegible(rir)).toBe(texto)
  expect(rirLegible(rir, "voz")).toBe(voz)
})
