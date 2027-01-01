// Reparto de pasos de todo el catálogo con la postura real; con --rehacer lista los vídeos producidos con otro reparto.
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { abrir, RAIZ } from "./navegador.mjs"
const { pag, cerrar } = await abrir()
const r = await pag.evaluate(() => Array.from({ length: 1383 }, (_, i) => reparto(i)))
await cerrar()
writeFileSync(join(RAIZ, "build/animaciones-3d/repartos.json"), JSON.stringify(r))
const reg = join(RAIZ, "build/animaciones-3d/producidos.jsonl"), u = new Map()
if (existsSync(reg)) for (const l of readFileSync(reg, "utf8").trim().split("\n")) { const x = JSON.parse(l); u.set(x.i, x) }
// «Da un paso» pasa a movimiento al montar, así que no cuenta como diferencia.
const dif = [...u.values()].filter((x) => x.clases.some((q, k) => q !== r[x.i].clases[k] && !(q === "completo" && r[x.i].clases[k] === "coloca"))).map((x) => x.i)
console.log(dif.length, "por rehacer:", dif.join(","))
