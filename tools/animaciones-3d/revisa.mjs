// node revisa.mjs 0-460 [salida.json]: comprueba cada ejercicio a lo largo del ciclo (alcance, suelo, saltos, consola).
import { writeFileSync } from "node:fs"
import { abrir } from "./navegador.mjs"
const [rango, salida] = process.argv.slice(2)
const lista = rango.split(",").flatMap((x) => { const [p, q] = x.split("-").map(Number); return q ? Array.from({ length: q - p + 1 }, (_, i) => p + i) : [p] })
const { pag, cerrar } = await abrir()
try {
  const res = await pag.evaluate((l) => {
    const P = Object.keys(motor.P), fuera = []
    for (const i of l) {
      const r = { i, en: (catalogo[i].en ?? catalogo[i].nombre).slice(0, 48), avisos: [] }
      const e0 = console.error, w0 = console.warn
      console.error = console.warn = (...a) => r.avisos.push("consola: " + a.join(" ").slice(0, 90))
      try {
        const d = TABLA[i](), ref = reflejar(i, d)
        rep.cargar(d, 0, ref)
        const n = Math.max(24, Math.round(d.ciclo * 24)), ant = {}, prim = {}
        let peor = 0, donde = "", bajo = 9, qb = "", salto = 0, qs = "", tb = 0, ts = 0, tp = 0
        for (let k = 0; k <= n; k++) {
          const t = (k % n) / n
          motor.aplicar(d.pose(t)); rep.mover(motor, d.pose(t).u ?? 0, t)
          for (const a of motor.avisos) { const c = parseFloat(a.match(/([\d.]+) cm/)?.[1] ?? 99); if (c > peor) { peor = c; donde = a; tp = t } }
          for (const p of P) {
            const q = motor.P[p]
            if (!isFinite(q.x + q.y + q.z)) r.avisos.push("NaN en " + p + " t=" + t.toFixed(2))
            if (q.y < bajo) { bajo = q.y; qb = p; tb = t }
            if (ant[p]) { const s = q.distanceTo(ant[p]); if (s > salto) { salto = s; qs = p; ts = t } }
            ant[p] = q.clone()
          }
        }
        Object.assign(r, { peor, donde, tp, bajo, qb, tb, salto, qs, ts, ciclo: d.ciclo, fin: d.fin, continuo: d.continuo, estatico: d.estatico, aprox: d.aprox })
        if (!(d.fin > 0 && d.fin < 1)) r.avisos.push("fin " + d.fin)
      } catch (e) { r.avisos.push("ERROR " + e.message) }
      console.error = e0; console.warn = w0
      r.avisos = [...new Set(r.avisos)].slice(0, 4)
      fuera.push(r)
    }
    return fuera
  }, lista)
  if (salida) writeFileSync(salida, JSON.stringify(res))
  const f = (x) => (x ?? 0).toFixed(2)
  for (const r of res) {
    const m = [...r.avisos]
    if (r.peor > 3) m.push(`${r.donde} (t ${f(r.tp)})`)
    if (r.bajo < 0.012) m.push(`suelo ${r.qb} ${(r.bajo * 100).toFixed(1)} cm (t ${f(r.tb)})`)
    if (r.salto > 0.17) m.push(`salto ${r.qs} ${(r.salto * 100).toFixed(0)} cm (t ${f(r.ts)})`)
    if (m.length) console.log(r.i, r.en, "|", m.join(" | "))
  }
} finally { await cerrar() }
