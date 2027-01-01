// Monta todo el catálogo sin dibujarlo y resume duraciones, planos y avisos: node ensayo.mjs desde hasta salida.jsonl
import { appendFileSync, rmSync } from "node:fs"
import { abrir } from "./navegador.mjs"
const [, , a, b, sal] = process.argv
rmSync(sal, { force: true })
const { pag, cerrar } = await abrir()
for (let i = +a; i <= +b; i += 20) {
  const l = await pag.evaluate(async (x, y) => { const l = []; for (let i = x; i <= y; i++) try { l.push(await window.ensayo(i)) } catch (e) { l.push({ i, error: e.message + (e.stack ?? "").split("\n")[1] }) } return l }, i, Math.min(+b, i + 19))
  appendFileSync(sal, l.map((x) => JSON.stringify(x)).join("\n") + "\n")
}
await cerrar()
