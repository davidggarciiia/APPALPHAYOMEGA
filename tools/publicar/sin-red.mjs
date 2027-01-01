/** Escribe /sw.js, que guarda la base de la web en el navegador. El porqué está en sin-red.js. */
import { createHash } from "node:crypto"
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { URL } from "node:url"

const CODIGO = /^_expo\/static\/js\/.*\.js$/
const FUENTE = /^assets\/.*\.woff2$/
/** Genera los PDF y pesa como el resto junto: se guarda si se usa. */
const OCASIONAL = /\/documento-[^/]+\.js$/

/**
 * Espera a que la página esté quieta y respeta a quien pide gastar pocos datos. Registrarlo otra
 * vez no busca versiones nuevas, y el navegador lo deja para cuando quiere: se le pide.
 */
export const REGISTRO =
  `<script>if("serviceWorker"in navigator&&!navigator.connection?.saveData)` +
  `addEventListener("load",()=>setTimeout(()=>navigator.serviceWorker.register("/sw.js").then(r=>r.active&&r.update()).catch(()=>{}),3000))</script>`

/** Va al final: la versión sale de la portada definitiva. */
// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types -- JavaScript sin tipos
export function sinRed(salida) {
  const archivos = readdirSync(salida, { recursive: true })
    .map((ruta) => ruta.replaceAll("\\", "/"))
    .filter((ruta) => (CODIGO.test(ruta) && !OCASIONAL.test(ruta)) || FUENTE.test(ruta))
    .sort()
  const entrada = archivos.find((ruta) => /\/entry-[^/]+\.js$/.test(ruta))
  if (!entrada) throw new Error("No encuentro el código de arranque")
  const lista = [...archivos, "iconos/carga.webp"].map((ruta) => "/" + ruta)
  const portada = readFileSync(join(salida, "index.html"))
  const version = createHash("sha256").update(portada).update(lista.join()).digest("hex")
  const programa = readFileSync(new URL("./sin-red.js", import.meta.url), "utf8")
    .replace('"__VERSION__"', () => JSON.stringify(version.slice(0, 16)))
    .replace('"__ENTRADA__"', () => JSON.stringify("/" + entrada))
    .replace('["__ARCHIVOS__"]', () => JSON.stringify(lista))
  if (/__(VERSION|ENTRADA|ARCHIVOS)__/.test(programa)) throw new Error("Queda algo sin rellenar")
  writeFileSync(join(salida, "sw.js"), programa)
  return lista.length
}
