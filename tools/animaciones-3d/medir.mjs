import { abrir } from "./navegador.mjs"
const { pag, cerrar } = await abrir()
console.log(await pag.evaluate(() => {
  const L = []
  ent.raiz.updateMatrixWorld(true)
  const v = V()
  for (const [n, b] of Object.entries(ent.huesos)) { b.getWorldPosition(v); L.push(n + " " + v.toArray().map((x) => x.toFixed(3)).join(",")) }
  // Secciones: extremos delantero y trasero por altura, cerca del eje.
  const mallas = []; ent.raiz.traverse((o) => { if (o.isMesh && !/tubo|Gorra/.test(o.name)) mallas.push(o) })
  const sec = (y0, y1, x0, x1) => { let a = [9, -9, 9, -9]; for (const m of mallas) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); m.localToWorld(v); const ax = Math.abs(v.x); if (v.y > y0 && v.y < y1 && ax >= x0 && ax < x1) a = [Math.min(a[0], v.z), Math.max(a[1], v.z), Math.min(a[2], v.y), Math.max(a[3], v.y)] } } return a.map((x) => x.toFixed(3)).join(" ") }
  for (const [n, ...r] of [["cabeza", 1.65, 1.72, 0, 0.1], ["cuello", 1.54, 1.57, 0, 0.05], ["esp alta", 1.38, 1.45, 0, 0.15], ["esp media", 1.2, 1.26, 0, 0.12], ["cintura", 1.08, 1.12, 0, 0.12], ["gluteo", 0.88, 0.98, 0, 0.17], ["entrepierna", 0.7, 0.86, 0, 0.02], ["muslo", 0.7, 0.75, 0.05, 0.25], ["rodilla", 0.52, 0.55, 0.05, 0.3], ["gemelo", 0.33, 0.38, 0.05, 0.3], ["pie", 0, 0.03, 0.05, 0.35], ["todo", -1, 3, 0, 3]]) L.push("SEC " + n + " z/z/y/y " + sec(...r))
  return L.join("\n")
}))
await cerrar()
