// Una imagen limpia por ejercicio, sin rótulos, con la postura, el material y el músculo de su vídeo.
//
//   node estampas.mjs dibujar [0-460]   dibuja los PNG en build/animaciones-3d/estampas (retomable)
//   node estampas.mjs publicar          los pasa a WebP en apps/mobile/public/ejercicios y escribe el índice
//
// Si se cambia una imagen ya publicada hay que cambiar también la carpeta «ejercicios» de nombre:
// el alojamiento guarda copia de cada dirección durante una hora.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const RAIZ = resolve(import.meta.dirname, "../..")
const PNG = join(RAIZ, "build/animaciones-3d/estampas")
const MOVIL = join(RAIZ, "apps/mobile")
const TAMANOS = ["mini", "grande"]
const [orden, tramo = "0-1382"] = process.argv.slice(2)

/** La misma clave que apps/mobile/src/catalogo-ejercicios/estampas.ts. */
function clave(nombre) {
  const texto = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36).padStart(7, "0")
}

/** Se ejecuta dentro de la página, con el estudio ya montado. */
async function dibujar(i) {
  const e = await ensayo(i) // elige el ángulo más despejado y enciende el músculo principal
  const def = rep.def, { uni, lados } = ent.musculos
  est.renderer.setPixelRatio(1)
  rep.minimo = 2.4
  rep.cargar(def, 0, reflejar(i, def))
  const t = def.estatico || def.continuo ? 0 : def.fin
  const postura = (f) => { rep.fase(f); return Object.fromEntries(Object.entries(motor.P).filter(([, v]) => v?.isVector3).map(([k, v]) => [k, v.clone()])) }
  const a = postura(0), b = postura(def.fin)
  const angulo = (P, x, y, z) => P[x].clone().sub(P[y]).angleTo(P[z].clone().sub(P[y]))
  const brazo = /pecho|espalda|hombros|biceps|triceps|antebrazos/.test(catalogo[i].grupo)
  // En los ejercicios a un lado solo se enciende el que se mueve.
  const giro = ["Left", "Right"].map((L) => Math.max(...(brazo ? [[L + "Arm", L + "ForeArm", L + "Hand"], ["Hips", L + "Arm", L + "ForeArm"]] : [[L + "UpLeg", L + "Leg", L + "Foot"], ["Spine2", L + "UpLeg", L + "Leg"], [L + "Leg", L + "Foot", L + "ToeBase"]]).map((q) => Math.abs(angulo(a, ...q) - angulo(b, ...q)))))
  const tope = Math.max(0.12, ...giro)
  const luz = def.estatico || /abdomen/.test(catalogo[i].grupo) ? [0.9, 0.9] : giro.map((x) => (x / tope < 0.3 && tope > 0.3 ? 0.05 : 0.95))
  const [li, ld] = lados.i > 0 ? luz : [luz[1], luz[0]]
  uni.uMus.value.set(li, ld, li * 0.8, ld * 0.8)
  uni.uPulso.value = 0.3
  est.pared.uFuerza.value = 0.25
  est.densidad(0.55)
  const sale = {}
  // «mini» es para las listas; «grande» deja a la izquierda el sitio del nombre en la sesión.
  for (const [n, w, h, k, region] of [["mini", 256, 256, 2, { x0: 0.04, x1: 0.96, y0: 0.04, y1: 0.96 }], ["grande", 800, 500, 1.5, { x0: 0.36, x1: 0.98, y0: 0.05, y1: 0.95 }]]) {
    est.renderer.setSize(w * k, h * k, false)
    est.camara.aspect = w / h
    est.camara.updateProjectionMatrix()
    rep.region = region
    rep.colocar(e.v.az, e.v.el, e.v.sg)
    rep.dibujar(t, { turno: -1, t: 0 })
    const c = new OffscreenCanvas(w, h), g = c.getContext("2d")
    g.imageSmoothingQuality = "high"
    g.drawImage(est.renderer.domElement, 0, 0, w, h)
    const buf = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer())
    let s = ""
    for (let q = 0; q < buf.length; q += 32768) s += String.fromCharCode(...buf.subarray(q, q + 32768))
    sale[n] = btoa(s)
  }
  return sale
}

if (orden === "dibujar") {
  const { abrir } = await import("./navegador.mjs")
  for (const n of TAMANOS) mkdirSync(join(PNG, n), { recursive: true })
  const catalogo = JSON.parse(readFileSync(join(RAIZ, "build/animaciones-3d/catalogo.json"), "utf8"))
  const [desde, hasta = desde] = tramo.split("-").map(Number)
  const { pag, cerrar } = await abrir({ ancho: 720, alto: 720 })
  try {
    for (let i = desde; i <= Math.min(hasta, catalogo.length - 1); i++) {
      const ruta = (n) => join(PNG, n, catalogo[i].clave + ".png")
      if (TAMANOS.every((n) => existsSync(ruta(n)))) continue
      const r = await pag.evaluate(dibujar, i)
      for (const n of TAMANOS) writeFileSync(ruta(n), Buffer.from(r[n], "base64"))
      if (i % 50 === 0) console.log(i, catalogo[i].nombre)
    }
  } finally {
    await cerrar()
  }
} else if (orden === "publicar") {
  const { default: sharp } = await import("sharp")
  const catalogo = JSON.parse(readFileSync(join(RAIZ, "build/animaciones-3d/catalogo.json"), "utf8"))
  const destino = join(MOVIL, "public/ejercicios")
  rmSync(destino, { recursive: true, force: true })
  for (const n of TAMANOS) mkdirSync(join(destino, n), { recursive: true })
  const claves = new Map()
  for (const e of catalogo) {
    const k = clave(e.nombre)
    if (claves.has(k)) throw new Error(`«${e.nombre}» y «${claves.get(k)}» darían el mismo archivo`)
    claves.set(k, e.nombre)
    // En una lista se ven a 44 puntos: más luz y menos peso.
    await sharp(join(PNG, "mini", e.clave + ".png")).resize(128, 128).linear(1.45, 0).webp({ quality: 74, effort: 6 }).toFile(join(destino, "mini", k + ".webp"))
    await sharp(join(PNG, "grande", e.clave + ".png")).linear(1.15, 0).webp({ quality: 72, effort: 6 }).toFile(join(destino, "grande", k + ".webp"))
  }
  const indice = [...claves.keys()].sort().join(" ")
  writeFileSync(join(MOVIL, "src/catalogo-ejercicios/indice-estampas.ts"), `// Generado con node tools/animaciones-3d/estampas.mjs publicar.\n// prettier-ignore\nexport const ESTAMPAS = "${indice}"\n`)
  console.log(claves.size, "ejercicios")
} else {
  console.error("Uso: node estampas.mjs dibujar [0-460] | publicar")
  process.exit(1)
}
