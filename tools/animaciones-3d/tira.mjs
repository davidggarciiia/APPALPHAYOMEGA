// Fotogramas del montaje sin producir el vídeo: node tira.mjs salida.jpg índices [fotogramas=12|f1,f2…] [columnas=6] [ancho=300]
import { writeFileSync } from "node:fs"
import { abrir } from "./navegador.mjs"
const [, , sal, l, n = "12", col = 6, w = 300] = process.argv
const { pag, cerrar } = await abrir()
for (const i of l.split(",").map(Number)) {
  const r = await pag.evaluate((...a) => window.tira(...a), i, n.includes(",") ? n.split(",").map(Number) : +n, +col, +w)
  writeFileSync(sal.replace(/\.jpg$/, `-${i}.jpg`), Buffer.from(r.url.split(",")[1], "base64"))
  console.log(i, r.total, "fotogramas", (r.total / 30).toFixed(1) + " s", r.avisos.join("; "), JSON.stringify(r.planos))
}
await cerrar()
