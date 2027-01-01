import * as THREE from "three"
import { crearEstudio, cargarEntrenador } from "/src/escena.js"
import * as motorMod from "/src/motor.js"
import { Reproductor } from "/src/reproductor.js"
import * as familias from "/src/todo.js"
import { TABLA } from "/src/tabla.js"
import { TEXTOS, TIPOS } from "/src/ajustes.js"
import { contexto, crearVideos } from "/src/video.js"
import { clasificar } from "/src/guion.js"

const canvas = document.createElement("canvas")
document.body.append(canvas)
const est = crearEstudio(canvas, 720, 960)
const ent = await cargarEntrenador(est, "/modelo.glb")
const motor = new motorMod.Motor(ent)
const rep = new Reproductor(est, motor)
/** Hoja de contactos: cada ejercicio muestra el inicio, la mitad y el final. */
function hoja(defs, { w = 200, h = 230, col = 8, fases = [0, 0.5], vista: o3 } = {}) {
  const W = w * fases.length, filas = Math.ceil(defs.length / col)
  const c = document.createElement("canvas")
  c.width = W * col
  c.height = (h + 16) * filas
  const g = c.getContext("2d")
  g.fillStyle = "#222"
  g.fillRect(0, 0, c.width, c.height)
  g.font = "12px Arial"
  est.renderer.setSize(w * 2, h * 2, false)
  est.camara.aspect = w / h
  est.camara.updateProjectionMatrix()
  rep.region = { x0: 0.02, x1: 0.98, y0: 0.02, y1: 0.98 }
  const avisos = []
  defs.forEach(([n, d, rf], k) => {
    const x = (k % col) * W, y = Math.floor(k / col) * (h + 16)
    try {
      const a = rep.cargar(d, o3 ?? 0, rf)
      if (a.length) avisos.push(n + ": " + a.slice(0, 2).join("; "))
      fases.forEach((f, j) => { rep.dibujar(f * 2 * d.fin); g.drawImage(canvas, x + j * w, y, w, h) })
    } catch (e) { avisos.push(n + " ERROR " + e.message + " " + (e.stack ?? "").split("\n")[1]) }
    g.fillStyle = "#fff"
    g.fillText(n, x + 4, y + h + 12)
  })
  return { url: c.toDataURL("image/jpeg", 0.88), avisos }
}
const catalogo = await (await fetch("/catalogo.json")).json()
/** Lado que nombra primero el texto: si es el derecho, la animación se refleja. */
export function reflejar(i, def) {
  if (def.lado) return def.lado === "d"
  const m = catalogo[i].pasos.join(" ").match(/derech|izquierd/i)
  return !!m && m[0].toLowerCase() === "derech"
}
/** Hoja de contactos de un tramo o de una lista de ejercicios del catálogo. */
function hojaCatalogo(l, o = {}) {
  const defs = [], avisos = []
  for (const i of l) {
    if (!TABLA[i]) { avisos.push(i + " sin definir"); continue }
    try { const d = TABLA[i](); defs.push([i + " " + (catalogo[i].en ?? catalogo[i].nombre).slice(0, 52), d, reflejar(i, d)]) } catch (e) { avisos.push(i + " ERROR " + e.message + (e.stack ?? "").split("\n")[1]) }
  }
  const h = hoja(defs, o)
  h.avisos.unshift(...avisos)
  return h
}
Object.assign(window, { TABLA, catalogo, reflejar, hojaCatalogo })
Object.assign(window, { THREE, est, ent, motor, motorMod, rep, familias, hoja })
/** Ficha con los pasos que se rotulan en el vídeo. */
window.ficha = (i) => ({ ...catalogo[i], tipos: TIPOS[i], pasos: catalogo[i].pasos.map((p, k) => TEXTOS[i]?.[k] ?? p) })
/** Reparto de pasos de una ficha con la postura real de su animación. */
window.reparto = (i) => { const d = TABLA[i](); const x = { ...contexto(d, motor), tipos: TIPOS[i] }; return { x, clases: clasificar(window.ficha(i).pasos, x).map((q) => q.tipo), fases: clasificar(window.ficha(i).pasos, x).map(({ a, b }) => ({ a, b })) } }
let videos
/** Produce un ejercicio y lo entrega al servidor local, que lo guarda con su clave. */
window.producir = async (i, o = {}) => {
  videos ??= await crearVideos({ est, motor, rep, musculos: ent.musculos })
  const t0 = performance.now(), d = TABLA[i](), r = await videos.producir(i, d, reflejar(i, d), window.ficha(i), o)
  for (const [ext, b] of [["mp4", r.mp4], ["jpg", r.poster]]) { const q = await fetch(`/guardar/${catalogo[i].clave}.${ext}`, { method: "POST", body: b }); if (!q.ok) throw new Error("no se pudo guardar " + ext) }
  return { i, clave: catalogo[i].clave, ms: Math.round(performance.now() - t0), cuadros: r.cuadros, unicos: r.unicos, bytes: r.mp4.byteLength, avisos: r.avisos, vista: r.vista, clases: r.clases, per: r.per, aprox: d.aprox }
}
/** Monta sin dibujar: sirve para comprobar todo el catálogo en poco tiempo. */
window.ensayo = async (i) => {
  videos ??= await crearVideos({ est, motor, rep, musculos: ent.musculos })
  const d = TABLA[i](), r = await videos.producir(i, d, reflejar(i, d), window.ficha(i), { solo: () => [] })
  return { i, s: +(r.total / 30).toFixed(1), v: r.vista, guia: r.guia, nan: r.usa, planos: r.planos, clavos: r.clavos, zona: r.zona, avisos: r.avisos }
}
window.tabla = TABLA
window.listo = true
/** Fotogramas repartidos del vídeo sin codificarlo, para revisar el montaje. */
window.tira = async (i, n = 12, col = 6, w = 300) => {
  videos ??= await crearVideos({ est, motor, rep, musculos: ent.musculos })
  const d = TABLA[i](), r = await videos.producir(i, d, reflejar(i, d), window.ficha(i), { solo: (t) => Array.isArray(n) ? n.map((x) => Math.min(t - 1, x)) : Array.from({ length: n }, (_, k) => Math.round(((k + 0.5) / n) * t)) })
  const h = (w * 4) / 3, c = document.createElement("canvas"), g = c.getContext("2d")
  c.width = w * col; c.height = h * Math.ceil(r.imagenes.length / col)
  r.imagenes.forEach((b, k) => g.drawImage(b, (k % col) * w, Math.floor(k / col) * h, w, h))
  return { url: c.toDataURL("image/jpeg", 0.9), total: r.total, planos: r.planos, avisos: r.avisos }
}
