// Captura determinista: congela el reloj de la página, avanza de cuadro en cuadro y guarda cada uno.
// Así las animaciones reales de la app salen a 30 fps exactos aunque el equipo vaya cargado.
import { createRequire } from "node:module"
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
const require = createRequire("C:/Users/david/Desktop/DAVID/APP-ALPHA_OMEGA/tools/animaciones-3d/package.json")
const puppeteer = require("puppeteer-core")
export const WEB = "http://127.0.0.1:8198"
export const FPS = 30
const SALIDA = fileURLToPath(new URL("../public/capturas/", import.meta.url))
export const RELOJ = process.env.RELOJ || "2026-12-31T21:56:00Z"
export const espera = (ms) => new Promise((r) => setTimeout(r, ms))

export const navegador = () => puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  protocolTimeout: 120000,
  args: ["--host-resolver-rules=MAP api.pruebas.example:443 127.0.0.1:3594", "--ignore-certificate-errors", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none"],
})

function relojVirtual(desfaseFecha) {
  const D = Date, pn = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window)
  const origen = D.now() - pn()
  // Los mandos del reproductor se esconden solos a los segundos; con el reloj parado se quedarían encima.
  document.addEventListener("DOMContentLoaded", () => { const e = document.createElement("style"); e.textContent = "video::-webkit-media-controls{opacity:0!important}"; document.head.append(e) })
  let manual = false, v = 0, extra = 0, n = 1
  const ahora = () => (manual ? v : pn() + extra)
  performance.now = ahora
  const fecha = () => origen + ahora() + desfaseFecha
  window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(fecha()) } static now() { return fecha() } }
  // --- requestAnimationFrame
  let cola = new Map(), pedido = false
  const vacia = () => { const c = cola; cola = new Map(); const t = ahora(); for (const f of c.values()) try { f(t) } catch (e) { console.error(e) } }
  const pide = () => { if (!manual && !pedido && cola.size) { pedido = true; raf(() => { pedido = false; if (!manual) vacia(); pide() }) } }
  window.requestAnimationFrame = (f) => { const id = n++; cola.set(id, f); pide(); return id }
  window.cancelAnimationFrame = (id) => { cola.delete(id) }
  // --- temporizadores
  const tabla = new Map()
  const arma = (id) => { const t = tabla.get(id); if (!t || manual) return; t.real = st(() => { if (!manual) dispara(id) }, Math.max(0, t.en - ahora())) }
  const dispara = (id) => { const t = tabla.get(id); if (!t) return; if (t.cada != null) { t.en = Math.max(ahora(), t.en) + Math.max(1, t.cada); arma(id) } else tabla.delete(id); try { typeof t.f === "function" ? t.f(...t.a) : 0 } catch (e) { console.error(e) } }
  window.setTimeout = (f, ms = 0, ...a) => { const id = n++; tabla.set(id, { f, a, en: ahora() + (+ms || 0) }); arma(id); return id }
  window.setInterval = (f, ms = 0, ...a) => { const id = n++; tabla.set(id, { f, a, en: ahora() + (+ms || 0), cada: +ms || 0 }); arma(id); return id }
  window.clearTimeout = window.clearInterval = (id) => { const t = tabla.get(id); if (t) { ct(t.real); tabla.delete(id) } }
  // --- animaciones CSS y vídeos
  const mias = new Set()
  const sujeta = () => { for (const a of document.getAnimations()) if (!mias.has(a) && a.playState !== "finished" && a.playState !== "paused") { try { a.pause(); a.currentTime = 0; mias.add(a) } catch {} } }
  const anima = (ms) => { for (const a of [...mias]) { try { const fin = Number(a.effect?.getComputedTiming().endTime ?? 0); const t = Number(a.currentTime ?? 0) + ms * (a.playbackRate || 1); if (a.playState === "idle") mias.delete(a); else if (Number.isFinite(fin) && t >= fin) { mias.delete(a); a.finish() } else a.currentTime = t } catch { mias.delete(a) } } }
  const videos = async (ms) => { for (const m of document.querySelectorAll("video")) { if (!m.duration || m.readyState < 1) continue; if (!m.paused) { m.__v = 1; m.pause() } if (!m.__v) continue; const t = (m.currentTime + ms / 1000) % m.duration; await new Promise((r) => { const l = st(r, 900); m.addEventListener("seeked", () => { ct(l); r() }, { once: true }); m.currentTime = t }) } }
  for (const e of ["pause", "seeking", "seeked", "waiting", "stalled", "suspend"]) window.addEventListener(e, (x) => { if (manual && x.target instanceof HTMLMediaElement) { x.stopImmediatePropagation(); if (e === "seeked") x.target.__listo?.() } }, true)
  window.__reloj = {
    congela() { if (manual) return; v = ahora(); manual = true; for (const t of tabla.values()) ct(t.real); sujeta() },
    suelta() { if (!manual) return; extra = v - pn(); manual = false; for (const id of tabla.keys()) arma(id); pide(); for (const a of mias) try { a.play() } catch {} ; mias.clear(); for (const m of document.querySelectorAll("video")) if (m.__v) { m.__v = 0; m.play().catch(() => 0) } },
    salta(ms) { extra += ms; for (const id of tabla.keys()) { ct(tabla.get(id).real); arma(id) } },
    sujeta,
    async avanza(ms) {
      sujeta(); const hasta = v + ms
      for (let i = 0; i < 400; i++) { let s = null; for (const [id, t] of tabla) if (t.en <= hasta && (!s || t.en < s.en)) s = { id, en: t.en }; if (!s) break; v = Math.max(v, s.en); dispara(s.id); await null }
      v = hasta; vacia(); anima(ms); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }); sujeta(); await videos(ms)
    },
  }
  // «seeked» propio: el de captura de arriba corta la propagación hacia la app, no hacia mí.
  const seek = HTMLMediaElement.prototype.addEventListener
  HTMLMediaElement.prototype.addEventListener = function (t, f, o) { if (t === "seeked" && manual) { this.__listo = () => { this.__listo = null; f() }; return } return seek.call(this, t, f, o) }
}

export async function abrir(nav, { email, ruta = "/", ancho = 390, alto = 844, escala = 3, ua, directa, inicio = "rapido" } = {}) {
  const ctx = await nav.createBrowserContext()
  const p = await ctx.newPage()
  if (ua) await p.setUserAgent(ua)
  await p.setViewport({ width: ancho, height: alto, deviceScaleFactor: escala, hasTouch: false })
  p.errores = []
  p.on("pageerror", (e) => p.errores.push("PAGEERROR " + e.message))
  p.on("console", (m) => { if (m.type() === "error") p.errores.push(m.text().slice(0, 300)) })
  await p.evaluateOnNewDocument((i) => { localStorage.setItem("alphaomega.inicio", i); localStorage.setItem("alphaomega.apariencia", "oscuro") }, inicio)
  await p.evaluateOnNewDocument(relojVirtual, Date.parse(RELOJ) - Date.now())
  await p.goto(directa ?? WEB + (email ? "/" : ruta), { waitUntil: email ? "networkidle0" : "load" })
  if (email) {
    await p.waitForSelector('input[placeholder="Correo"]', { timeout: 20000 })
    await p.type('input[placeholder="Correo"]', email)
    await p.type('input[placeholder="Contraseña"]', email === process.env.SEED_ENTRENADOR_EMAIL ? process.env.SEED_ENTRENADOR_PASSWORD : process.env.DEMO_CONTRASENA)
    await p.keyboard.press("Enter")
    await p.waitForFunction(() => !document.querySelector('input[placeholder="Contraseña"]'), { timeout: 20000 })
    await espera(800)
    if (ruta !== "/") await ir(p, ruta)
  }
  p.cdp = await p.createCDPSession()
  return p
}
export async function ir(p, ruta) { await p.goto(WEB + ruta, { waitUntil: "networkidle0" }).catch(() => 0); await espera(1500) }

/** Busca un control visible por texto o etiqueta accesible y devuelve su caja en px CSS. */
export async function busca(p, texto, { exacto = false, n = 0, todo = false } = {}) {
  const h = await p.evaluateHandle((texto, exacto, n, todo) => {
    const ok = (t) => t && (exacto ? t.trim() === texto : t.includes(texto))
    const vis = (e) => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && !e.closest('[aria-hidden="true"],[inert]') }
    const sel = todo ? "*" : 'button,a,input,textarea,label,[role="button"],[role="tab"],[role="link"],[role="checkbox"],[role="radio"],[role="switch"],[role="menuitem"],[tabindex="0"]'
    const c = [...document.querySelectorAll(sel)].filter(vis).filter((e) => ok(e.getAttribute("aria-label")) || ok(e.getAttribute("placeholder")) || ok(e.innerText))
    if (todo) c.sort((a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.width * x.height - y.width * y.height })
    return c[n] ?? null
  }, texto, exacto, n, todo)
  const e = h.asElement()
  if (!e) throw Error("No está: " + texto)
  return e
}
const caja = (e) => e.evaluate((n) => { const b = n.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } })
export const botones = (p) => p.evaluate(() => [...document.querySelectorAll('button,a,input,[role="button"],[role="tab"],[role="radio"],[role="checkbox"]')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.top < innerHeight && b.bottom > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest('[aria-hidden="true"],[inert]') }).map((e) => (e.getAttribute("aria-label") ?? (e.innerText || e.getAttribute("placeholder") || "")).replace(/\n/g, "/").slice(0, 60)))
export const tocar = async (p, t, o) => { const e = await busca(p, t, o); await e.evaluate((n) => n.scrollIntoView({ block: "center" })); await espera(150); await e.click() }
export const mira = async (p, n) => { const d = SALIDA + "../../pruebas/"; mkdirSync(d, { recursive: true }); await p.screenshot({ path: d + n + ".png" }) }

const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Graba una toma: cuadros JPEG a 30 fps, toques con su sitio y su cuadro, y cajas para la cámara. */
export async function toma(p, id, { calidad = 90, omite } = {}) {
  const dir = SALIDA + id + "/"
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
  const mapa = [], toques = [], cajas = {}, marcas = {}
  let ultimo = null, archivos = 0
  await p.evaluate(() => window.__reloj.congela())
  const guarda = async () => {
    await p.evaluate(() => window.__reloj.sujeta())
    // Los avisos de carga que en el móvil duran un parpadeo no entran en la toma.
    if (omite && (await p.evaluate((o) => document.body.innerText.includes(o), omite))) { await espera(120); return }
    const { data } = await p.cdp.send("Page.captureScreenshot", { format: "jpeg", quality: calidad, optimizeForSpeed: true })
    if (data !== ultimo) { writeFileSync(dir + String(archivos).padStart(4, "0") + ".jpg", Buffer.from(data, "base64")); archivos++; ultimo = data }
    mapa.push(archivos - 1)
  }
  const paso = async (red = 0) => { await p.evaluate((ms) => window.__reloj.avanza(ms), 1000 / FPS); if (red) await espera(red); await guarda() }
  await guarda()
  const t = {
    get cuadro() { return mapa.length - 1 },
    /** Avanza `ms`; con `red` espera tiempo real entre cuadros para que llegue la API. */
    async corre(ms, red = 0) { for (let i = 0; i < Math.round((ms * FPS) / 1000); i++) await paso(red) },
    async quieto(ms = 0) { await espera(ms) },
    async pulsa(texto, { soltar = 3, red = 40, ...o } = {}) {
      const e = typeof texto === "string" ? await busca(p, texto, o) : texto
      const b = await caja(e), x = b.x + b.w * (o.fx ?? 0.5), y = b.y + b.h * (o.fy ?? 0.5)
      toques.push({ cuadro: mapa.length - 1, x: Math.round(x), y: Math.round(y) })
      await p.mouse.move(x, y); await p.mouse.down()
      for (let i = 0; i < soltar; i++) await paso()
      await p.mouse.up(); for (let i = 0; i < 4; i++) await paso(red)
      return b
    },
    async escribe(texto, porTecla = 2) { for (const c of texto) { await p.keyboard.type(c); for (let i = 0; i < porTecla; i++) await paso() } },
    /** Desplaza la zona con scroll más grande (o la que contiene el selector) `dy` px en `ms`. */
    async baja(dy, ms = 900, { x = 195, y = 420 } = {}) {
      const n = Math.round((ms * FPS) / 1000)
      const de = await p.evaluate((x, y) => { let e = document.elementFromPoint(x, y); while (e && !(e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; window.__zona = e ?? document.scrollingElement; return window.__zona.scrollTop }, x, y)
      for (let i = 1; i <= n; i++) { await p.evaluate((v) => { window.__zona.scrollTop = v }, de + dy * suave(i / n)); await paso() }
    },
    async caja(nombre, texto, o = {}) { cajas[nombre] = { ...(await caja(typeof texto === "string" ? await busca(p, texto, { todo: true, ...o }) : texto)), cuadro: mapa.length - 1 }; return cajas[nombre] },
    marca(nombre) { marcas[nombre] = mapa.length - 1 },
    async fin() {
      await p.evaluate(() => window.__reloj.suelta())
      const v = p.viewport()
      writeFileSync(dir + "toma.json", JSON.stringify({ id, fps: FPS, ancho: v.width, alto: v.height, cuadros: mapa.length, mapa, toques, cajas, marcas }))
      console.log(`${id}: ${mapa.length} cuadros, ${archivos} archivos`, p.errores.splice(0).join(" / ").slice(0, 300))
    },
  }
  return t
}
