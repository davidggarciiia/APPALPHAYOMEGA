// node tabla.mjs: cuánto dura cada escena y dónde caen sus marcas
import { tiempos } from "./remotion.mjs"
const l = tiempos(), s = (f) => (f / 30).toFixed(1).padStart(5)
for (const e of l.escenas) console.log(e.id.padEnd(11), s(e.de), s(e.a - e.de), "voz", s(e.voz[1] - e.voz[0]), Object.entries(e.marcas).map(([k, v]) => k + " " + (v - e.de)).join("  "))
console.log("total", s(l.total))
