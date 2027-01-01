// Produce los vídeos explicativos por lotes y se puede retomar: node producir.mjs [rango|todo] [--rehacer] [--a carpeta]
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, appendFileSync } from "node:fs"
import { constants, setPriority } from "node:os"
import { join, resolve } from "node:path"
import { abrir, RAIZ } from "./navegador.mjs"

// Prioridad baja: el equipo sigue disponible mientras produce.
setPriority(0, constants.priority.PRIORITY_BELOW_NORMAL)
const arg = process.argv.slice(2), opcion = (n) => { const k = arg.indexOf(n); return k < 0 ? undefined : arg[k + 1] }
const rango = arg[0] && !arg[0].startsWith("--") ? arg[0] : "todo", rehacer = arg.includes("--rehacer")
const DESTINO = opcion("--a") ? resolve(opcion("--a")) : join(RAIZ, "build/tutoriales-ao/movimiento")
/** Clips que ya hizo el proyecto entrenador-hd: no se sobrescriben. */
const AJENOS = new Set(["6918f108c23f1440c91158d3", "772a7303fd860e705b183489", "f1d49ed6e8bff4e9c5e6e5e6"])
const APARTE = join(RAIZ, "build/animaciones-3d/alternativas")
const OPC = { ...(opcion("--codifica") && { codifica: opcion("--codifica") }), ...(opcion("--bits") && { bits: +opcion("--bits") }), ...(opcion("--escala") && { escala: +opcion("--escala") }) }
const REGISTRO = join(RAIZ, "build/animaciones-3d/producidos.jsonl")
const cat = JSON.parse(readFileSync(join(RAIZ, "build/animaciones-3d/catalogo.json"), "utf8"))
const lista = rango === "todo" ? cat.map((_, i) => i) : rango.split(",").flatMap((x) => { const [a, b = a] = x.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, k) => a + k) })
const carpeta = (clave) => (AJENOS.has(clave) && !opcion("--a") ? APARTE : DESTINO)
for (const d of [DESTINO, APARTE]) mkdirSync(d, { recursive: true })
const pendientes = lista.filter((i) => rehacer || !["mp4", "jpg"].every((x) => existsSync(join(carpeta(cat[i].clave), `${cat[i].clave}.${x}`))))
console.log(`${pendientes.length} por producir de ${lista.length}`)

// Escribe primero un temporal: un corte a medias no deja un vídeo incompleto.
const guardar = (nombre, datos) => {
  if (!/^[0-9a-f]{24}\.(mp4|jpg)$/.test(nombre)) throw new Error("nombre inesperado " + nombre)
  const f = join(carpeta(nombre.slice(0, 24)), nombre)
  writeFileSync(f + ".parte", datos)
  renameSync(f + ".parte", f)
}
const t0 = Date.now()
let hechos = 0, bytes = 0, sesion
const fallos = []
for (const i of pendientes) {
  for (let intento = 0; ; intento++) {
    try {
      // Chrome se renueva cada cierto número de vídeos para no acumular memoria.
      if (!sesion || sesion.n >= 120) { await sesion?.cerrar(); sesion = { ...(await abrir({ guardar })), n: 0 } }
      const r = await sesion.pag.evaluate((k, o) => window.producir(k, o), i, OPC)
      sesion.n++; hechos++; bytes += r.bytes
      appendFileSync(REGISTRO, JSON.stringify(r) + "\n")
      if (pendientes.length <= 40 || hechos % 25 === 0) { const s = (Date.now() - t0) / 1000; console.log(`${i} ${cat[i].nombre} · ${(r.ms / 1000).toFixed(1)} s · ${(r.cuadros / 30).toFixed(0)} s de vídeo · ${(r.bytes / 1e6).toFixed(2)} MB · ${hechos}/${pendientes.length} · quedan ${Math.round((s / hechos) * (pendientes.length - hechos) / 60)} min${r.avisos.length ? " · " + r.avisos.join("; ") : ""}`) }
      break
    } catch (e) {
      console.log(`[fallo] ${i} ${cat[i].nombre}: ${e.message.split("\n")[0]}`)
      try { await sesion?.cerrar() } catch {}
      sesion = undefined
      if (intento >= 1) { fallos.push(i); break }
    }
  }
}
await sesion?.cerrar()
console.log(`FIN: ${hechos} vídeos, ${(bytes / 1e6).toFixed(0)} MB, ${((Date.now() - t0) / 60000).toFixed(1)} min; fallos: ${fallos.join(",") || "ninguno"}`)
