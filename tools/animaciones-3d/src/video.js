// Monta y codifica el vídeo explicativo: arranque con golpe de cámara, un plano por idea y cierre desde varios ángulos.
import * as THREE from "three"
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output } from "mediabunny"
import { montar } from "/src/guion.js"
import { V } from "/src/motor.js"
import { musculo as anatomia, secundarios, tecnico } from "/src/tecnico.js"

const W = 720, H = 960, FPS = 30
const ORO = "#f4cc71", BLANCO = "#ffffff", GRIS = "#c9ccd1", ROJO = "#ff5a36", FONDO = "8,9,11"
const REGION = { x0: 0.045, x1: 0.955, y0: 0.285, y1: 0.915 }
const ETIQUETA = { coloca: "COLÓCATE", ida: "MUEVE", pausa: "AGUANTA", pausaVuelta: "PAUSA Y VUELVE", vuelta: "CONTROLA LA VUELTA", completo: "CLAVA LA TÉCNICA" }
const lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const suave = (x) => { const s = lim(x); return s * s * (3 - 2 * s) }
const sale = (x) => 1 - (1 - lim(x)) ** 4
const llano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const mezcla = (a, b, k) => a + (b - a) * k

/** Postura de partida, para saber si una frase describe la colocación o el gesto. */
export function contexto(def, motor) {
  const m = (t) => { motor.aplicar(def.pose(t)); const P = motor.P; const ch = P.LeftArm.clone().add(P.RightArm).multiplyScalar(0.5), d = ch.clone().sub(P.Hips).normalize(); return { incl: (Math.asin(Math.max(-1, Math.min(1, d.z))) * 180) / Math.PI, mano: Math.max(P.LeftHand.y, P.RightHand.y) - ch.y, pies: Math.min(P.LeftFoot.y, P.RightFoot.y) - P.Hips.y, hip: P.Hips.y } }
  const a = m(0), b = m(def.fin)
  return { incl: a.incl, mano: a.mano, pies: a.pies, cadera: Math.abs(b.hip - a.hip) }
}

/** Parte del cuerpo que nombra primero la frase: decide el primer plano. */
const DETALLES = [
  ["pies", /(?<!\bde |\ba )\b(pies?|talon(es)?|puntas?|tobillos?|empeines?)\b/, { LeftFoot: 0.13, RightFoot: 0.13, LeftToeBase: 0.12, RightToeBase: 0.12, LeftLeg: 0.1, RightLeg: 0.1 }, 9],
  ["manos", /\b(manos?|agarr\w*|sujet\w*|asas?|coge|cogete|empunadura\w*|palmas?|punos?|dedos|munecas?)\b/, { LeftHand: 0.17, RightHand: 0.17, LeftForeArm: 0.09, RightForeArm: 0.09 }, 14],
  ["rodillas", /\brodillas?\b/, { LeftLeg: 0.15, RightLeg: 0.15, LeftFoot: 0.12, RightFoot: 0.12, Hips: 0.12 }, 8],
  ["codos", /\b(codos?|antebrazos?)\b/, { LeftForeArm: 0.14, RightForeArm: 0.14, LeftArm: 0.13, RightArm: 0.13, LeftHand: 0.12, RightHand: 0.12 }, 10],
  ["tronco", /\b(espalda|core|abdomen|abdominales|torso|tronco|columna|pecho|lumbar|omoplatos|escapulas|cadera|caderas|gluteos|pelvis)\b/, { Head: 0.17, Hips: 0.2, LeftArm: 0.16, RightArm: 0.16, Spine: 0.18 }, 6],
  ["cabeza", /\b(cabeza|cuello|mirada|barbilla|vista)\b/, { Head: 0.24, LeftArm: 0.14, RightArm: 0.14 }, 5],
]
/** Volúmenes del cuerpo para no elegir un ángulo en el que él mismo tapa el detalle. */
const BULTOS = [["Hips", "Hips", 0.16], ["Spine1", "Spine1", 0.17], ["Spine2", "Spine2", 0.18], ["Head", "Head", 0.12], ["LeftUpLeg", "LeftLeg", 0.09], ["RightUpLeg", "RightLeg", 0.09], ["LeftLeg", "LeftFoot", 0.06], ["RightLeg", "RightFoot", 0.06]]

export async function crearVideos({ est, motor, rep, musculos }) {
  await Promise.all(["900 40px Archivo", "400 30px Inter", "600 30px Inter", "700 30px Inter"].map((f) => document.fonts.load(f, "Áñ")))
  const emblema = new Image()
  emblema.src = "/assets/emblema.png"
  await emblema.decode()
  const lienzo = new OffscreenCanvas(W, H), g = lienzo.getContext("2d", { alpha: false })
  const gl = est.renderer.domElement
  g.imageSmoothingQuality = "high"

  /* ---------- texto ---------- */
  const espaciado = (px, f) => { g.letterSpacing = px + "px"; f(); g.letterSpacing = "0px" }
  const mide = (fuente, t) => { g.font = fuente; return g.measureText(t).width }
  function lineas(texto, { ancho, max, min, tope, fuente }) {
    for (let pt = max; ; pt -= 1) {
      const l = [""]
      for (const p of texto.split(/\s+/)) { const t = (l.at(-1) + " " + p).trim(); if (!l.at(-1) || mide(fuente(pt), t) <= ancho) l[l.length - 1] = t; else l.push(p) }
      const ok = l.length <= tope && l.every((x) => mide(fuente(pt), x) <= ancho)
      if (ok || pt <= min) return { l, pt, ok }
    }
  }
  /** Idea principal de la frase: hasta la primera pausa natural. */
  function parte(texto) {
    if (texto.length <= 50) return texto.length
    const c = [...texto.matchAll(/[,;:.]\s|\s(?=(?:hasta|manteniendo|con|para|sin|mientras|de modo|asegur\S+|dejando|apoy\S+|de forma|y)\s)/g)].map((m) => m.index + (/^[,;:.]/.test(m[0]) ? 1 : 0)).filter((x) => x >= 16 && x <= 66)
    return c.at(-1) ?? Math.max(0, texto.lastIndexOf(" ", 46))
  }
  /** Coloca palabra a palabra: la idea en blanco y negrita, el resto más ligero. */
  function parrafo(texto, avisos) {
    const corte = parte(texto), pal = []
    let k = 0
    for (const p of texto.split(/\s+/)) { const i = texto.indexOf(p, k); k = i + p.length; pal.push({ p, f: i < corte }) }
    for (let pt = texto.length < 60 ? 40 : 35; ; pt -= 1) {
      const F = [`500 ${pt}px Inter`, `700 ${pt}px Inter`], esp = mide(F[0], " ")
      let x = 0, l = 0
      for (const q of pal) { const a = mide(F[+q.f], q.p); if (x && x + a > W - 72) { x = 0; l++ } Object.assign(q, { x, l, a }); x += a + esp }
      if (l < 4 || pt <= 25) { if (l > 4) avisos.push("frase larga: " + texto.slice(0, 40)); return { pal, F, pt, n: l + 1 } }
    }
  }
  const capa = (f) => { const c = new OffscreenCanvas(W, H), x = c.getContext("2d"); f(x); return c }
  const sombras = capa((c) => {
    let v = c.createLinearGradient(0, 0, 0, 150)
    v.addColorStop(0, `rgba(${FONDO},.82)`); v.addColorStop(0.5, `rgba(${FONDO},.45)`); v.addColorStop(1, `rgba(${FONDO},0)`)
    c.fillStyle = v; c.fillRect(0, 0, W, 150)
    v = c.createLinearGradient(0, 580, 0, H)
    v.addColorStop(0, `rgba(${FONDO},0)`); v.addColorStop(0.26, `rgba(${FONDO},.62)`); v.addColorStop(0.45, `rgba(${FONDO},.88)`); v.addColorStop(1, `rgba(${FONDO},.96)`)
    c.fillStyle = v; c.fillRect(0, 580, W, H - 580)
  })

  /** Franja superior: marca siempre y nombre cuando el título ya se ha ido. */
  function cabecera(nombre, k) {
    g.drawImage(emblema, 34, 22, 25, 39)
    g.textBaseline = "alphabetic"
    g.fillStyle = BLANCO
    const a = sale(k)
    g.save(); g.beginPath(); g.rect(70, 14, W - 100, 56); g.clip()
    g.globalAlpha = 1 - a; g.font = "700 19px Inter"
    espaciado(0.6, () => g.fillText("ALPHA & OMEGA", 72, 48 - 26 * a))
    if (a > 0) { g.globalAlpha = a; g.font = `700 ${nombre.pt}px Inter`; nombre.l.forEach((x, j) => g.fillText(x, 72, (nombre.l.length > 1 ? 38 : 49) + j * nombre.pt * 1.2 + 30 * (1 - a))) }
    g.restore()
  }
  /** Título de arranque: cada línea sube tras su máscara y sale igual. */
  function titulo(t, k, fuera) {
    const alto = t.pt * 1.02, y0 = 902 - alto * (t.l.length - 1) - (t.sub ? 44 : 0)
    g.textBaseline = "alphabetic"
    t.l.forEach((x, j) => {
      const e = sale((k - 5 - j * 4) / 16) * (1 - suave((fuera - j) / 6)), y = y0 + j * alto
      if (e <= 0) return
      g.save(); g.beginPath(); g.rect(0, y - t.pt * 0.86, W, t.pt * 1.1); g.clip()
      g.fillStyle = BLANCO; g.font = `900 ${t.pt}px Archivo`
      g.fillText(x, 36, y + (1 - e) * t.pt * 1.1)
      g.restore()
    })
    const e = sale((k - 12) / 18) * (1 - suave(fuera / 6))
    g.fillStyle = ORO; g.fillRect(36, y0 - t.pt * 0.86 - 20, 84 * e, 5)
    if (t.sub) { g.globalAlpha = suave((k - 20) / 10) * (1 - suave(fuera / 5)); g.font = "600 22px Inter"; g.font = `600 ${Math.min(22, (22 * (W - 72)) / g.measureText(t.sub).width)}px Inter`; g.fillStyle = GRIS; g.fillText(t.sub, 36, 912); g.globalAlpha = 1 }
  }
  /** Paso: número grande, orden corta y frase que entra palabra a palabra. */
  function paso(o, k, queda) {
    const s = 1 - suave((4 - queda) / 4), color = o.rojo ? ROJO : ORO, r = o.r, y1 = 915 - (r.n - 1) * r.pt * 1.24 - 16
    const yr = y1 - r.pt - 22, e = sale(k / 12)
    g.textBaseline = "alphabetic"
    let x = 36
    if (o.num) {
      g.save(); g.beginPath(); g.rect(20, yr - 52, 160, 60); g.clip()
      g.globalAlpha = s; g.fillStyle = color; g.font = "900 62px Archivo"
      g.fillText(o.num, x, yr + (1 - e) * 64); x += g.measureText(o.num).width + 8
      g.fillStyle = "rgba(255,255,255,.4)"; g.font = "900 24px Archivo"; g.fillText("/" + o.de, x, yr + (1 - e) * 64); x += g.measureText("/" + o.de).width + 18
      g.restore()
    }
    g.globalAlpha = s * sale((k - 3) / 10); g.font = "700 20px Inter"
    const an = g.measureText(o.etiqueta).width + o.etiqueta.length * 1.4 + 26
    g.fillStyle = color; g.beginPath(); g.roundRect(x, yr - 29, an * sale((k - 2) / 10), 32, 16); g.fill()
    g.save(); g.beginPath(); g.rect(x, yr - 30, an * sale((k - 2) / 10), 34); g.clip()
    g.fillStyle = "#111214"; espaciado(1.4, () => g.fillText(o.etiqueta, x + 13, yr - 6)); g.restore()
    r.pal.forEach((q, j) => {
      const a = sale((k - 4 - j * 0.9) / 9)
      if (a <= 0) return
      g.globalAlpha = a * s; g.font = r.F[+q.f]; g.fillStyle = q.f ? BLANCO : GRIS
      g.fillText(q.p, 36 + q.x, y1 + q.l * r.pt * 1.24 + (1 - a) * 16)
    })
    g.globalAlpha = 1
  }
  const enPantalla = (p) => { const q = p.clone().project(est.camara); return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * H] }
  /** Señala el músculo sobre el cuerpo con un punto, una guía y su nombre. */
  function senal(plano, p, texto, k, queda, pequeno, suelo = 560) {
    const [x, y] = enPantalla(p), s = 1 - suave((5 - queda) / 5), e = sale(k / 9), f = sale((k - 5) / 10)
    if (x < 10 || x > W - 10 || y < 60 || y > 700) return
    g.font = "900 40px Archivo"
    const cuerpo = Math.round(Math.min(40, (40 * 330) / g.measureText(texto).width)), letra = `900 ${cuerpo}px Archivo`
    g.font = letra
    const an = Math.max(g.measureText(texto).width, 218), der = (plano.der ??= Math.abs(x - W / 2) > 70 ? x < W / 2 : enPantalla(motor.P.Head)[0] < x), ex = lim(der ? x + 92 : x - 92, der ? 0 : an + 30, der ? W - an - 30 : W), ey = lim(y - 128, 150, suelo)
    g.globalAlpha = s
    g.strokeStyle = BLANCO; g.lineWidth = 2.5
    for (const d of [0, 14]) { const u = ((k + d) % 28) / 28; g.globalAlpha = s * (1 - u) * 0.9; g.beginPath(); g.arc(x, y, 7 + 30 * u, 0, 7); g.stroke() }
    g.globalAlpha = s; g.fillStyle = BLANCO; g.beginPath(); g.arc(x, y, 7 * e, 0, 7); g.fill()
    g.beginPath(); g.moveTo(x, y); g.lineTo(mezcla(x, ex, e), mezcla(y, ey, e)); if (f > 0) g.lineTo(ex + (der ? an : -an) * f, ey); g.stroke()
    const x0 = der ? ex : ex - an
    g.save(); g.beginPath(); g.rect(x0 - 14, ey - 80, an + 28, 78); g.clip()
    g.globalAlpha = s * 0.72 * f; g.fillStyle = "#0b0c0e"; g.beginPath(); g.roundRect(x0 - 12, ey - 78, an + 24, 75, 8); g.fill(); g.globalAlpha = s
    g.fillStyle = BLANCO; g.font = letra; g.fillText(texto, x0, ey - 11 - (40 - cuerpo) * 0.35 + (1 - f) * 74)
    g.fillStyle = ORO; g.font = "700 16px Inter"; espaciado(0.8, () => g.fillText(pequeno, x0, ey - 53 + (1 - f) * 74))
    g.restore(); g.globalAlpha = 1
  }

  /* ---------- cámara ---------- */
  const PTS = ["Head", "Spine2", "Hips", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"], PESO = [3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1]
  const rayo = new THREE.Raycaster()
  /** Proporción del cuerpo que tapa el material desde la cámara actual. */
  function tapado(fases) {
    let s = 0, n = 0
    for (const t of fases) {
      rep.fase(t)
      rep.grupo.updateMatrixWorld(true)
      PTS.forEach((p, k) => {
        const q = motor.P[p], d = q.clone().sub(est.camara.position), l = d.length()
        rayo.set(est.camara.position, d.normalize())
        rayo.far = l - 0.13
        n += PESO[k]
        if (rayo.intersectObject(rep.grupo, true).length) s += PESO[k]
      })
    }
    return s / n
  }

  /** Vista principal despejada y segunda vista con otro ángulo útil. */
  function vistas(def) {
    const F = [0, def.fin]
    rep.encuadrar(0)
    let { az, el } = rep.vista
    const sg = az < 0 ? -1 : 1
    let base = tapado(F)
    if (base > 0.16) for (const d of [-16, 16, -30, 30, -45, 45]) { if (Math.abs(az + d) > 165) continue; rep.colocar(az + d, el, sg); const t = tapado(F); if (t < base - 0.08) { base = t; rep.elegida = az + d } }
    if (rep.elegida !== undefined) { az = rep.elegida; rep.elegida = undefined }
    rep.encuadrar(1)
    const lista = [[rep.vista.az, rep.vista.el], ...[48, -48, 34, -34, 66, -66, 24, -24].map((d) => [az + d * sg, el + 3])].filter(([a]) => Math.abs(a) < 165 && Math.abs(a - az) > 14)
    let mejor = null
    for (const [a, l] of lista) { rep.colocar(a, l, sg); const t = tapado(F); if (!mejor || t < mejor.t - 0.06) mejor = { a, l, t }; if (mejor.t <= Math.max(0.05, base * 0.8)) break }
    return { az, el, sg, base, ...(mejor ?? { a: az + 20 * sg, l: el, t: base }) }
  }
  const q1 = V(), q2 = V()
  /** Parte de unos puntos que queda oculta por el material o por el propio cuerpo desde la cámara actual. */
  function oculto(pts, tronco) {
    let n = 0
    for (const p of pts) {
      const c = est.camara.position, d = q1.copy(p).sub(c), l = d.length()
      d.divideScalar(l)
      rayo.set(c, d.clone()); rayo.far = l - 0.12
      let t = rayo.intersectObject(rep.grupo, true).length > 0
      if (!t) for (const [a, b, r] of BULTOS) for (const u of a === b ? [0] : [0.1, 0.25, 0.4, 0.55, 0.7, 0.85]) {
        q2.copy(motor.P[a]).lerp(motor.P[b], u)
        if (q2.distanceTo(p) < (tronco && /Leg/.test(a) ? r * 0.8 : r + 0.09)) continue
        const s = q2.sub(c).dot(d)
        if (s > 0 && s < l - 0.1 && motor.P[a].clone().lerp(motor.P[b], u).sub(c).addScaledVector(d, -s).length() < r) t = true
      }
      n += t
    }
    return n / pts.length
  }

  /** Dos mitades iguales significan que el ciclo muestra una repetición con cada lado. */
  function periodo(def) {
    const p = (t) => { motor.aplicar(def.pose(t)); return ["LeftHand", "RightHand", "LeftFoot", "RightFoot", "Head", "Hips"].map((k) => motor.P[k].clone()) }
    if (def.per) return def.per
    const a = p(0), b = p(0.5)
    return def.fin < 0.45 && a.every((q, k) => q.distanceTo(b[k]) < 0.012) && p(def.fin).some((q, k) => q.distanceTo(a[k]) > 0.03) ? 0.5 : 1
  }


  async function producir(i, def, refleja, e, { bits = 1.15e6, escala = 1.3, codifica = "prefer-hardware", solo } = {}) {
    const GW = Math.round(W * escala), GH = Math.round(H * escala), avisos = []
    if (gl.width !== GW || gl.height !== GH) { est.renderer.setPixelRatio(1); est.renderer.setSize(GW, GH, false) }
    est.camara.aspect = W / H
    est.camara.updateProjectionMatrix()
    rep.region = REGION
    rep.minimo = undefined
    const per = periodo(def)
    rep.cargar(def, 0, refleja)
    const bucle = !!(def.continuo || def.estatico)
    const F = Math.max(10, Math.round((def.ciclo * FPS) / (per === 0.5 ? 2 : 1)) * (per === 0.5 ? 2 : 1)), P = F * per, fin = Math.round(def.fin * F)
    const pies = (t) => { motor.aplicar(def.pose(t)); return ["LeftFoot", "RightFoot"].map((k) => motor.P[k].clone().setY(0)) }, p0 = pies(0)
    const daPaso = [def.fin, def.fin / 2].some((t) => pies(t).some((q, k) => q.distanceTo(p0[k]) > 0.2))
    const mus = anatomia(e), sec = secundarios(e), dice = (s) => tecnico(s, e)
    const guion = montar(e, { F, P, fin, bucle, paso: daPaso, ctx: { ...contexto(def, motor), tipos: e.tipos }, dice }, FPS)
    const original = def.pose
    const vista = vistas(def), nubeTotal = rep.nube
    est.pared.uGiro.value = Math.PI + ((vista.az + 6 * vista.sg) * Math.PI) / 180
    musculos.activar(mus.zona, sec.map((x) => x.zona))

    /* recorrido de cada articulación y trabajo de cada lado a lo largo del ciclo */
    const pista = [], ang = []
    const angulo = (a, b, c) => q1.copy(motor.P[a]).sub(motor.P[b]).angleTo(q2.copy(motor.P[c]).sub(motor.P[b]))
    for (let k = 0; k < F; k++) {
      rep.fase(k / F)
      const M = motor.manos
      pista.push({ LeftHand: M.i.g.clone(), RightHand: M.d.g.clone(), Hips: motor.P.Hips.clone(), LeftFoot: motor.P.LeftFoot.clone(), RightFoot: motor.P.RightFoot.clone(), Head: motor.P.Head.clone() })
      ang.push(["Left", "Right"].map((L) => ({ brazo: [angulo(L + "Arm", L + "ForeArm", L + "Hand"), angulo("Hips", L + "Arm", L + "ForeArm")], pierna: [angulo(L + "UpLeg", L + "Leg", L + "Foot"), angulo("Spine2", L + "UpLeg", L + "Leg"), angulo(L + "Leg", L + "Foot", L + "ToeBase")] })))
    }
    const largoDe = (n) => pista.reduce((a, x, k) => a + x[n].distanceTo(pista[(k + 1) % F][n]), 0)
    const largos = Object.fromEntries(Object.keys(pista[0]).map((n) => [n, largoDe(n)]))
    const relativo = pista.reduce((a, x, k) => { const y = pista[(k + 1) % F]; return a + ["LeftHand", "RightHand"].reduce((s, n) => s + q1.copy(x[n]).sub(x.Hips).distanceTo(q2.copy(y[n]).sub(y.Hips)), 0) / 2 }, 0)
    const orden = Object.entries(largos).sort((a, b) => b[1] - a[1])
    let guia = orden[0][1] < 0.3 ? [] : /Hand/.test(orden[0][0]) && relativo < 0.35 * orden[0][1] ? ["Hips"] : [orden[0][0]]
    if (/Left|Right/.test(guia[0] ?? "")) { const par = guia[0].replace(/Left|Right/, (x) => (x === "Left" ? "Right" : "Left")); if (largos[par] > 0.6 * largos[guia[0]]) guia.push(par) }
    const usaBrazo = /pecho|espalda|hombros|biceps|triceps|antebrazos/.test(e.grupo), grupoAng = usaBrazo ? "brazo" : "pierna"
    const desvio = ang.map((x) => x.map((l) => Math.max(...l[grupoAng].map((v, j) => Math.abs(v - ang[0][x.indexOf(l)][grupoAng][j])))))
    const tope = Math.max(0.12, ...desvio.flat())
    const avance = pista.map((x, k) => { const n = guia[0]; if (!n) return k <= fin ? k / Math.max(1, fin) : 1 - (k - fin) / Math.max(1, P - fin); return lim(x[n].distanceTo(pista[0][n]) / Math.max(0.05, ...pista.map((y) => y[n].distanceTo(pista[0][n])))) })
    const ladoActivo = Math.max(...desvio.map((x) => x[0])) >= Math.max(...desvio.map((x) => x[1])) - 0.08 ? "i" : "d"
    // En los músculos del costado, si trabajan los dos lados se enseña el que mira a la cámara.
    let ladoZona = ladoActivo
    if (/oblicuos|serrato|gluteoMedio|peroneos/.test(mus.zona) && (per === 0.5 || Math.abs(Math.max(...desvio.map((x) => x[0])) - Math.max(...desvio.map((x) => x[1]))) < 0.05)) {
      rep.fase(0)
      const a = (vista.az * Math.PI) / 180, cara = (l) => { const { mira } = musculos.centro(mus.zona, musculos.lados[l], motor); return mira.x * Math.sin(a) + mira.z * Math.cos(a) }
      ladoZona = cara("i") >= cara("d") ? "i" : "d"
    }
    const zonaCentro = () => musculos.centro(mus.zona, musculos.lados[ladoZona], motor)

    /* ---------- planos ---------- */
    const planos = []
    const nubeDe = (radios, fases) => { const l = []; for (const f of fases) { rep.fase((((f % F) + F) % F) / F); for (const [n, r] of Object.entries(radios)) l.push([motor.P[n].clone(), r]) } return l }
    const muestra = (fs) => { const u = [...new Set(fs.map((f) => Math.round(f)))]; return u.length <= 5 ? u : [0, 0.25, 0.5, 0.75, 1].map((x) => u[Math.round(x * (u.length - 1))]) }
    /** Busca el ángulo despejado más próximo al deseado. */
    function despeja(nube, min, az, el, fases, desvios, tronco) {
      // Se comprueba al principio, a mitad y al final: un disco puede cruzarse a medio gesto.
      const fs = [...new Set([fases[0], fases[fases.length >> 1], fases.at(-1)].map(Math.round))], por = nube.length / muestra(fases).length
      let m = null
      for (const d of desvios) {
        let t = 0
        fs.forEach((f) => {
          rep.fase((((f % F) + F) % F) / F)
          rep.nube = nube; rep.minimo = min
          rep.colocar(az + d, el, vista.sg)
          const j = Math.max(0, muestra(fases).indexOf(f))
          t += oculto(nube.slice(j * por, j * por + Math.min(por, 8)).map(([p]) => p), tronco) / fs.length
        })
        if (!m || t < m.t - 0.1) m = { az: az + d, t }
        if (m.t < 0.13) break
      }
      return m
    }
    const general = (o) => planos.push({ nube: nubeTotal, min: 3.3, ...o })
    function detalle(texto, desde, hasta, fases) {
      const s = llano(texto)
      const c = DETALLES.map((d) => ({ d, k: s.search(d[1]) })).filter((x) => x.k >= 0).sort((a, b) => a.k - b.k)[0]
      if (!c) return false
      const nube = nubeDe(c.d[2], muestra(fases)), m = despeja(nube, 1.35, vista.az, c.d[3], fases, [0, 22, -22, 44, -44, 70, -70])
      const ancho = Math.max(...nube.map(([p]) => p.distanceTo(nube[0][0])))
      if (m.t > 0.45 || ancho > 1.25) return false
      const gira = planos.length % 2 ? 9 : -9
      planos.push({ desde, hasta, nube, min: 1.35, az0: m.az - gira, az1: m.az + gira * 0.4, el0: c.d[3] + 4, el1: c.d[3], k0: 1.12, k1: 0.98, golpe: "zoom", detalle: c.d[0] })
      return true
    }
    function musculo(desde, hasta, fases, rotula) {
      rep.fase((((fases[0] % F) + F) % F) / F)
      const c = zonaCentro(), nube = [], h = Math.hypot(c.mira.x, c.mira.z)
      for (const f of muestra(fases)) { rep.fase((((f % F) + F) % F) / F); const q = zonaCentro().p; nube.push([q, 0.33]) }
      const az = h < 0.35 ? vista.az : (Math.atan2(c.mira.x, c.mira.z) * 180) / Math.PI, el = lim((Math.asin(c.mira.y) * 180) / Math.PI, 3, 38)
      // Se acerca al ángulo del músculo sin perder del todo el lado de la vista principal.
      const dif = ((((vista.az - az) % 360) + 540) % 360) - 180, a = mus.zona === "aductores" ? vista.az + 180 : az + lim(dif, -38, 38)
      const m = despeja(nube, 1.5, a, el, fases, [0, 20, -20, 40, -40, 62, -62, 85, -85], /abdomen|pecho/.test(e.grupo))
      if (m.t > 0.4 || (c.mira.y < -0.4 && c.p.y < 0.11)) return false
      const gira = lim(dif, -1, 1) >= 0 ? 10 : -10
      planos.push({ desde, hasta, nube, min: 1.5, az0: m.az - gira, az1: m.az + gira * 0.5, el0: el + 3, el1: el, k0: 1.16, k1: 0.96, golpe: "zoom", musculo: true, rotula })
      return true
    }
    let n0 = 0, primera = true, alterna = 0
    for (const t of guion.tramos) {
      const N = t.cuadros, a = n0, b = n0 + N
      const { az, el, sg } = vista, dos = [vista.a, vista.l]
      const suben = (o) => general({ az0: az - 7 * sg, az1: az + 4 * sg, el0: el + 1, el1: el, k0: 1.1, k1: 1, ...o })
      if (t.tipo === "intro") {
        // Una repetición con cámara lenta en el punto de máximo esfuerzo.
        if (!bucle) { const w = Array.from({ length: 200 }, (_, k) => 0.8 + 1.7 * Math.exp(-((((k / 200) * P - fin) / (0.13 * P)) ** 2))), s = w.reduce((x, y) => x + y); let ac = 0, k = 0; t.fases = Array.from({ length: N }, (_, f) => { while (k < 199 && ac + w[k] < (f / (N - 1)) * s) ac += w[k++]; return Math.min(P, ((k + ((f / (N - 1)) * s - ac) / w[k]) / 200) * P) }); t.quieto = t.quieto.map(() => -1) }
        const c = a + lim(bucle ? Math.round(N * 0.55) : t.fases.findIndex((x) => x >= fin * 0.86), 34, N - 34)
        general({ desde: a, hasta: c, az0: az - 62 * sg, az1: az + 3 * sg, el0: el + 16, el1: el, k0: 0.58, k1: 1.02, entra: true })
        const d = b - c > 84 ? c + Math.round((b - c) * 0.6) : b
        if (!musculo(c, d, t.fases.slice(c - a, d - a), true)) general({ desde: c, hasta: d, az0: az + 18 * sg, az1: az + 8 * sg, el0: el + 2, el1: el, k0: 0.86, k1: 0.8, rotula: true })
        if (d < b) general({ desde: d, hasta: b, az0: dos[0] + 16 * sg, az1: dos[0] - 2 * sg, el0: 3, el1: dos[1], k0: 0.92, k1: 1 })
      } else if (t.tipo === "coloca") {
        const c = a + Math.round(N * (primera ? 0.56 : 0.5))
        if (primera) { general({ desde: a, hasta: b, az0: dos[0], az1: az, el0: dos[1] + 5, el1: el, k0: 1.06, k1: 0.98, lento: true }); if (N > 95 && detalle(t.texto, c, b, t.fases.slice(c - a))) { planos.at(-2).hasta = c } }
        else if (detalle(t.texto, a, c, t.fases.slice(0, c - a))) { const o = alterna++ % 2; general({ desde: c, hasta: b, az0: (o ? az : dos[0]) + 9, az1: (o ? az : dos[0]) - 5, el0: el + 2, el1: el, k0: 1.08, k1: 1 }) }
        else general({ desde: a, hasta: b, az0: (alterna++ % 2 ? dos[0] : az) - 13, az1: (alterna % 2 ? az : dos[0]) + 9, el0: el + 5, el1: el, k0: 1.12, k1: 0.98, lento: true })
        primera = false
      } else if (t.tipo === "cierre") {
        const c = Math.max(2, Math.round(N / (1.5 * FPS)))
        const L = [[az - 14, az + 2, Math.max(2, el - 6), 0.94], [dos[0] + 12, dos[0] - 4, dos[1] + 2, 0.98], [az + 26 * sg, az + 12 * sg, 3, 1.02], [dos[0] - 10, dos[0] + 6, el + 14, 1]]
        for (let k = 0; k < c; k++) { const [p, q, l, z] = L[k % 4]; general({ desde: a + Math.round((N * k) / c), hasta: a + Math.round((N * (k + 1)) / c), az0: p, az1: q, el0: l, el1: l, k0: z + 0.1, k1: z }) }
      } else {
        // Corta en el cambio de orden: ir, sostener y volver se ven desde donde mejor se entienden.
        const quieta = t.quieto.findIndex((q, k) => q >= 0 && k > 12 && N - k > 26 && t.quieto.slice(k, k + 14).every((x) => x >= 0)), lateral = (d, h, x = 0) => general({ desde: d, hasta: h, az0: dos[0] - 9, az1: dos[0] + 5, el0: dos[1] + 2, el1: dos[1], k0: 1.1, k1: 1, guia: 1, ...(x || {}) })
        const larga = N > 3.7 * FPS
        if (t.clase === "ida") {
          if (quieta > 26) { suben({ desde: a, hasta: a + quieta, guia: 1 }); if (!musculo(a + quieta, b, t.fases.slice(quieta), true)) lateral(a + quieta, b) }
          else suben({ desde: a, hasta: b, guia: 1 })
        } else if (t.clase === "pausa" || t.clase === "pausaVuelta") {
          const v = t.quieto.findLastIndex((q) => q >= 0) + 1, corta = N - v > 22 && v > 26 ? v : 0
          if (!musculo(a, corta ? a + corta : b, t.fases.slice(0, corta || N), true)) suben({ desde: a, hasta: corta ? a + corta : b })
          if (corta) lateral(a + corta, b)
        } else if (t.clase === "vuelta") { if (quieta > 26) { lateral(a, a + quieta); suben({ desde: a + quieta, hasta: b }) } else lateral(a, b) }
        else if (larga) { const c = a + Math.round(N * 0.52); lateral(a, c); suben({ desde: c, hasta: b, guia: 1 }) }
        else alterna++ % 2 ? suben({ desde: a, hasta: b, guia: 1 }) : lateral(a, b)
      }
      n0 = b
    }
    const total = n0
    // Ningún plano se queda quieto demasiado tiempo: los largos se reparten entre ángulos distintos.
    for (let j = 0; j < planos.length; j++) {
      const p = planos[j], L = p.hasta - p.desde
      if (L <= 112) continue
      const m = Math.ceil(L / 92), medio = (p.az0 + p.az1) / 2, otro = Math.abs(medio - vista.az) > Math.abs(medio - vista.a) ? [vista.az, vista.el] : [vista.a, vista.l], cerca = p.musculo || p.detalle
      const trozos = Array.from({ length: m }, (_, q) => {
        const o = { desde: p.desde + Math.round((L * q) / m), hasta: p.desde + Math.round((L * (q + 1)) / m) }
        if (q === 0) return { ...p, ...o, ...(p.lento && { az1: mezcla(p.az0, p.az1, 0.6), el1: mezcla(p.el0, p.el1, 0.6) }) }
        const g = q % 2 ? 1 : -1
        if (cerca || q % 2) return { nube: nubeTotal, min: 3.3, guia: p.guia, ...o, az0: otro[0] + 11 * g, az1: otro[0] - 5 * g, el0: otro[1] + (q > 1 ? 9 : 2), el1: otro[1], k0: 1.08, k1: 0.96 }
        return { nube: nubeTotal, min: 3.3, guia: p.guia, ...o, az0: medio + 16 * g, az1: medio - 2 * g, el0: Math.max(2, p.el1 - 5), el1: Math.max(3, p.el1 - 2), k0: 0.94, k1: 1.02 }
      })
      planos.splice(j, 1, ...trozos)
      j += m - 1
    }
    rep.nube = nubeTotal; rep.minimo = undefined

    /* ---------- rótulos ---------- */
    const nombre = lineas(e.nombre, { ancho: W - 108, max: 23, min: 17, tope: 2, fuente: (p) => `700 ${p}px Inter` })
    const tit = lineas(e.nombre.toUpperCase(), { ancho: W - 72, max: 82, min: 36, tope: e.nombre.length > 34 ? 4 : 3, fuente: (p) => `900 ${p}px Archivo` })
    if (!tit.ok) avisos.push("título ajustado")
    if (sec.length) tit.sub = "También trabaja " + sec.map((x) => x.nombre.toLowerCase()).join(", ").replace(/, ([^,]*)$/, (m, x) => (/^i/.test(x) ? " e " : " y ") + x)
    // El rótulo del músculo no baja del título.
    const altoTitulo = 902 - tit.pt * 1.02 * (tit.l.length - 1) - (tit.sub ? 44 : 0) - tit.pt * 0.86, sobreTitulo = Math.min(560, altoTitulo - 36)
    const rot = guion.tramos.map((t) => t.tipo === "intro" ? null : t.tipo === "cierre" ? { etiqueta: t.rotulo === "EVITA" ? "✕ EVITA" : t.rotulo, rojo: t.rotulo === "EVITA", r: parrafo(dice(t.texto), avisos) } : { num: String(t.paso), de: t.total, etiqueta: def.estatico && t.clase !== "coloca" ? "MANTÉN" : ETIQUETA[t.clase] ?? "MUEVE", r: parrafo(dice(t.texto), avisos) })
    const pasos = guion.tramos.filter((t) => t.paso)

    /* ---------- un fotograma ---------- */
    const mod = (x) => ((x % F) + F) % F, en = (l, T) => { const a = Math.floor(mod(T)), u = mod(T) - a, x = l[a % F], y = l[(a + 1) % F]; return typeof x === "number" ? mezcla(x, y, u) : x.clone().lerp(y, u) }
    const pistas = guia.map((n) => pista.map((x) => x[n]))
    /** Cámara de un plano en un fotograma. */
    function encuadra(p, n) {
      const u = (n - p.desde) / Math.max(1, p.hasta - p.desde - 1), seg = n / FPS, v = p.entra ? sale(u * 1.12) : p.lento ? suave(u) : 0.55 * sale(u * 1.6) + 0.45 * u
      rep.nube = p.nube; rep.minimo = p.min
      rep.colocar(mezcla(p.az0, p.az1, v) + 0.5 * Math.sin(seg * 1.1), mezcla(p.el0, p.el1, v) + 0.35 * Math.sin(seg * 1.7), vista.sg, (p.az0 + 2 * p.az1) / 3, mezcla(p.k0, p.k1, v))
    }
    // El puntero se clava donde la piel se ve durante todo el plano.
    const fases = guion.tramos.flatMap((t) => t.fases.slice(0, t.cuadros))
    const TOMAS = [0.1, 0.3, 0.5, 0.7, 0.9], POCAS = [0.12, 0.5, 0.88]
    const clavar = (p, tomas = TOMAS, lado = ladoZona) => musculos.clavo(mus.zona, musculos.lados[lado], tomas.map((u) => Math.round(mezcla(p.desde, p.hasta - 1, u))).map((n) => () => { rep.fase(mod(fases[n]) / F); encuadra(p, n) }), est.camara, () => rep.grupo, ({ x, y }) => x > 0.05 && x < 0.95 && y > 0.09 && y < (p.desde < guion.tramos[0].cuadros ? Math.min(0.68, (altoTitulo - 24) / H) : 0.68))
    const parejos = per === 0.5 || Math.abs(Math.max(...desvio.map((x) => x[0])) - Math.max(...desvio.map((x) => x[1]))) < 0.05
    for (const p of planos) if (p.rotula) {
      p.clavo = clavar(p)
      if (p.clavo.visto >= 0.12) continue
      const { fuera, choca } = p.clavo
      if (!p.musculo && parejos) { const c = clavar(p, TOMAS, ladoZona === "i" ? "d" : "i"); if (c.visto > p.clavo.visto + 0.04) { p.clavo = { ...c, fuera, choca, otro: true }; if (c.visto >= 0.12) continue } }
      // Casi todo el músculo queda tapado: se busca otro ángulo, el más próximo que lo enseñe.
      const lado = p.clavo.otro ? (ladoZona === "i" ? "d" : "i") : ladoZona, base = clavar(p, POCAS, lado).visto
      let m = null, mejor = base + (base < 0.04 ? 0.01 : 0.05)
      for (const sube of [0, 16]) for (const gira of [0, 22, -22, 45, -45, 70, -70, 95, -95, 125, -125, 180]) {
        if (!sube && !gira) continue
        const q = { ...p, az0: p.az0 + gira, az1: p.az1 + gira, el0: p.el0 + sube, el1: p.el1 + sube }, v = clavar(q, POCAS, lado).visto - Math.abs(gira) * (base < 0.04 ? 0.0003 : 0.0006)
        if (v > mejor) { mejor = v; m = { ...q, gira, sube } }
      }
      const c = m && clavar(m, TOMAS, lado)
      if (c?.k >= 0 && c.visto > p.clavo.visto) Object.assign(p, m, { clavo: { ...c, fuera, choca, gira: m.gira, sube: m.sube } })
      // Un primer plano en el que el músculo no llega a verse no aporta nada: mejor el cuerpo entero.
      else if (p.musculo && !(p.clavo.k >= 0)) Object.assign(p, { nube: nubeTotal, min: 3.3, musculo: false, golpe: undefined, az0: vista.az + 14 * vista.sg, az1: vista.az - 3 * vista.sg, el0: vista.el + 3, el1: vista.el, k0: 1.1, k1: 1, clavo: { ...p.clavo, entero: true } })
    }
    let sp = 0, st = 0, ini = 0
    function cuadro(n) {
      while (n >= planos[sp].hasta) sp++
      while (n >= ini + guion.tramos[st].cuadros) ini += guion.tramos[st++].cuadros
      const p = planos[sp], t = guion.tramos[st], k = n - ini, T = t.fases[k], qu = t.quieto[k]
      const d = n - p.desde, N = p.hasta - p.desde, u = d / Math.max(1, N - 1), seg = n / FPS
      est.densidad(p.musculo || p.detalle ? 1 : 0.55)
      const r = qu >= 0 ? (0.5 - 0.5 * Math.cos(qu * Math.PI * 2)) * 1.2 : 0
      def.pose = r ? (x) => { const q = original(x); return { ...q, esp: { l: 0, r: 0, ...(q.esp ?? {}), f: (q.esp?.f ?? 0) - r } } } : original
      rep.fase(mod(T) / F)
      encuadra(p, n)
      // Músculo: se enciende con el recorrido y late al sostener.
      const av = en(avance, T), D = [0, 1].map((s) => en(desvio.map((x) => x[s]), T) / tope), tronco = /abdomen/.test(e.grupo)
      const base = t.tipo === "coloca" ? 0.22 : 0.2
      const luz = def.estatico ? [0.85, 0.85] : t.tipo === "coloca" && !p.musculo ? [base, base] : tronco ? [0.3 + 0.7 * av, 0.3 + 0.7 * av] : D.map((x) => (x < 0.04 && Math.max(...D) > 0.4 ? 0.06 : base + (1 - base) * suave(x)))
      const [li, ld] = musculos.lados.i > 0 ? luz : [luz[1], luz[0]]
      musculos.uni.uMus.value.set(li, ld, li * 0.8, ld * 0.8)
      musculos.uni.uPulso.value = 0.3 * Math.max(...luz) + (qu >= 0 && av > 0.7 || def.estatico || p.musculo ? 0.16 * Math.sin(seg * 7) : 0)
      // Barrido en los cortes: dos cuadros antes y cuatro después.
      const hastaCorte = p.hasta - n, sig = planos[sp + 1], SE = [0.15, 0.08, 0.035, 0.014], SA = { 1: 0.12, 2: 0.045 }
      const m = sp > 0 && d < 4 ? SE[d] : sig ? SA[hastaCorte] ?? 0 : 0, tipo = d < 4 && sp > 0 ? p.golpe : sig?.golpe, lado = (d < 4 ? sp : sp + 1) % 2 ? 1 : -1
      est.pintar({ turno: solo || d === 0 ? -1 : n, t: seg, barrido: tipo === "zoom" ? [0, 0] : [m * lado, 0], zoom: tipo === "zoom" ? m * 1.1 : p.entra ? 0.3 * (1 - lim(d / 11)) ** 2 : 0, destello: p.musculo && d < 9 ? (1 - d / 9) * 0.5 : p.entra && d < 6 ? 0.8 * (1 - d / 6) : 0 })
      g.globalAlpha = 1
      g.drawImage(gl, 0, 0, W, H)
      // Guía del recorrido y estela dorada de lo que se mueve.
      if (!p.musculo && !p.detalle && !p.rotula && pistas.length && t.tipo !== "coloca" && !def.estatico) {
        g.save(); g.lineCap = "round"; g.lineJoin = "round"
        for (const l of pistas) {
          if (p.guia && !bucle) {
            const q = []; for (let j = 0; j <= 24; j++) q.push(enPantalla(en(l, (j / 24) * fin)))
            const a = 0.6 * sale(d / 10)
            g.globalAlpha = a; g.strokeStyle = BLANCO; g.lineWidth = 2.5; g.setLineDash([3, 10]); g.beginPath(); q.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([])
            for (const [x, y] of [q[0], q[24]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke() }
          }
          if (qu < 0) {
            g.globalCompositeOperation = "lighter"; g.strokeStyle = "#ffb648"
            let [x0, y0] = enPantalla(en(l, T))
            for (let j = 1; j <= 14; j++) { const T1 = T - j * 1.1; if (T1 < 0) break; const [x, y] = enPantalla(en(l, T1)), f = 1 - j / 15; g.globalAlpha = 0.42 * f; g.lineWidth = 6.5 * f + 0.8; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); x0 = x; y0 = y }
            g.globalCompositeOperation = "source-over"
          }
        }
        g.restore()
      }
      g.globalAlpha = 1
      g.drawImage(sombras, 0, 0)
      const intro = guion.tramos[0].cuadros
      cabecera(nombre, (n - intro) / 14)
      if (p.clavo?.k >= 0) senal(p, musculos.punto(p.clavo), mus.nombre.toUpperCase(), d - 3, hastaCorte, ...(t.tipo === "intro" ? ["MÚSCULO PRINCIPAL", sobreTitulo] : ["NOTA AQUÍ EL TRABAJO"]))
      // Medidor del recorrido.
      if (!bucle && t.tipo === "mueve" && !p.musculo) {
        const x = W - 27, y = 590, h = 230, a = sale(k / 10) * (1 - suave((5 - (t.cuadros - k)) / 5))
        g.globalAlpha = 0.28 * a; g.fillStyle = BLANCO; g.beginPath(); g.roundRect(x - 3, y - h, 6, h, 3); g.fill()
        g.globalAlpha = a; g.fillStyle = ORO; g.beginPath(); g.roundRect(x - 3, y - h * av, 6, h * av + 0.01, 3); g.fill()
        g.beginPath(); g.arc(x, y - h * av, 8 + 3 * suave((av - 0.9) * 10), 0, 7); g.fill(); g.globalAlpha = 1
      }
      if (st === 0) titulo(tit, k, k - (t.cuadros - 9))
      else paso(rot[st], k, t.cuadros - k)
      const m1 = pasos.length, an = (W - 72 - 7 * (m1 - 1)) / m1
      for (let j = 0; j < m1; j++) {
        const x = 36 + j * (an + 7), act = t.paso ? j < t.paso - 1 ? 1 : j === t.paso - 1 ? (k + 1) / t.cuadros : 0 : t.tipo === "cierre" ? 1 : 0
        g.globalAlpha = sale((n - intro) / 12)
        g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(x, 940, an, 4)
        if (act) { g.fillStyle = ORO; g.fillRect(x, 940, an * act, 4) }
      }
      g.globalAlpha = 1
    }

    if (solo) { // Fotogramas sueltos para revisar.
      const l = []
      for (const f of solo(total, planos)) { sp = st = ini = 0; cuadro(f); l.push(await createImageBitmap(lienzo)) }
      def.pose = original
      return { imagenes: l, total, vista, guia, usa: planos.some((p) => !Number.isFinite(p.az0 + p.az1 + p.el0 + p.el1)), planos: planos.map(({ desde, hasta, detalle, musculo, guia }) => [desde, hasta, detalle ?? (musculo ? "músculo" : guia ? "guía" : "general")]), clavos: planos.filter((p) => p.rotula).map((p) => ({ ...p.clavo, desde: p.desde, hasta: p.hasta, cerca: !!p.musculo })), zona: mus.zona, avisos }
    }
    const salida = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() })
    const fuente = new CanvasSource(lienzo, { codec: "avc", bitrate: bits, bitrateMode: "variable", keyFrameInterval: 5, latencyMode: "quality", hardwareAcceleration: codifica })
    salida.addVideoTrack(fuente, { frameRate: FPS })
    await salida.start()
    for (let n = 0; n < total; n++) { cuadro(n); await fuente.add(n / FPS, 1 / FPS) }
    await salida.finalize()
    // Carátula: final del recorrido con el nombre, sin barrido.
    const intro = guion.tramos[0]
    sp = st = ini = 0
    planos.unshift({ desde: 0, hasta: 9999, nube: nubeTotal, min: 3.3, az0: vista.az, az1: vista.az, el0: vista.el, el1: vista.el, k0: 1, k1: 1 })
    intro.fases[30] = bucle ? 0 : fin; intro.cuadros = 9999
    cuadro(30)
    const poster = await (await lienzo.convertToBlob({ type: "image/jpeg", quality: 0.88 })).arrayBuffer()
    def.pose = original
    rep.nube = nubeTotal; rep.minimo = undefined
    if (window.PERF) console.log(JSON.stringify(PERF))
    return { mp4: salida.target.buffer, poster, cuadros: total, unicos: total, avisos, vista, planos: planos.length - 1, clases: guion.clases.map((x) => x.tipo), per, F }
  }
  return { producir, periodo, tapado }
}
