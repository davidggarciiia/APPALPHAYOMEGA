// Servidor local mínimo y Chrome sin ventana con la GPU del equipo.
import { createReadStream, existsSync, mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { dirname, extname, join, normalize, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import puppeteer from "puppeteer-core"

const aqui = dirname(fileURLToPath(import.meta.url))
export const RAIZ = resolve(aqui, "../..")
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".glb": "model/gltf-binary", ".ttf": "font/ttf", ".png": "image/png" }

export async function abrir({ ancho = 720, alto = 960, guardar } = {}) {
  const servidor = createServer((q, r) => {
    const ruta = decodeURIComponent(new URL(q.url, "http://x").pathname)
    if (q.method === "POST" && guardar && ruta.startsWith("/guardar/")) {
      const trozos = []
      q.on("data", (x) => trozos.push(x)).on("end", () => { try { guardar(ruta.slice(9), Buffer.concat(trozos)); r.writeHead(200).end() } catch (e) { console.log("[guardar]", e.message); r.writeHead(500).end() } })
      return
    }
    const archivo = ruta === "/" ? join(aqui, "pagina.html")
      : ruta === "/modelo.glb" ? join(RAIZ, "build/animaciones-3d/david.glb")
      : ruta === "/catalogo.json" ? join(RAIZ, "build/animaciones-3d/catalogo.json")
      : ruta.startsWith("/assets/") ? join(RAIZ, "apps/mobile", normalize(ruta))
      : join(aqui, normalize(ruta))
    if (!existsSync(archivo)) return r.writeHead(404).end()
    r.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": "no-store" })
    createReadStream(archivo).pipe(r)
  })
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok))
  const perfil = mkdtempSync(join(tmpdir(), "ao-anim-"))
  const nav = await puppeteer.launch({
    executablePath: process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true, userDataDir: perfil, protocolTimeout: 600000,
    args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", `--window-size=${ancho},${alto}`],
  })
  const pag = await nav.newPage()
  await pag.setViewport({ width: ancho, height: alto })
  pag.on("console", (m) => { if (!/GPU stall|Automatic fallback/.test(m.text())) console.log("[pág]", m.text()) })
  pag.on("pageerror", (e) => console.log("[error]", e.message, (e.stack ?? "").split("\n")[1] ?? ""))
  await pag.goto(`http://127.0.0.1:${servidor.address().port}/`)
  await pag.waitForFunction("window.listo", { timeout: 90000 })
  return { pag, cerrar: async () => { await nav.close(); servidor.close(); try { rmSync(perfil, { recursive: true, force: true }) } catch {} } }
}
