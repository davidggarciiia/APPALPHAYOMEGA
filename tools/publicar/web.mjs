/**
 * Construye la web lista para subir a un alojamiento estático, en apps/mobile/dist/web:
 *
 *   npm run publicar:web -- --apk ruta/al/archivo.apk [--api https://…] [--web https://…]
 *
 * Con un archivo, el APK va dentro de la propia web, en /app/alpha-omega.apk: los enlaces de
 * EAS caducan a los catorce días. También vale una dirección https.
 *
 * Sin --api ni --web se usan las del perfil «presentacion» de eas.json, las mismas que lleva el
 * APK.
 *
 *   /            la app (una sola página: el alojamiento debe servir index.html en las rutas
 *                que no existan como archivo)
 *   /unete       formulario público de interesados
 *   /descargar   instalación en Android y iPhone
 *
 * No publica nada: solo deja la carpeta preparada y comprobada.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { createRequire } from "node:module"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath, URL } from "node:url"
import { parseArgs } from "node:util"

import { agrupar } from "./agrupar.mjs"
import { precarga } from "./precarga.mjs"
import { REGISTRO, sinRed } from "./sin-red.mjs"

const MOVIL = join(dirname(fileURLToPath(import.meta.url)), "../../apps/mobile")
const SALIDA = join(MOVIL, "dist/web")
const requerir = createRequire(join(MOVIL, "package.json"))

function abortar(motivo) {
  console.error(`\n✗ ${motivo}`)
  process.exit(1)
}

/** Mismas reglas que direccion-api.ts: https y nunca una dirección de la red local. */
function direccion(nombre, valor) {
  if (!valor) abortar(`Falta --${nombre} https://…`)
  let url
  try {
    url = new URL(valor)
  } catch {
    abortar(`--${nombre} no es una dirección válida: ${valor}`)
  }
  if (url.protocol !== "https:") abortar(`--${nombre} tiene que ir por https: ${valor}`)
  if (/^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(url.hostname))
    abortar(`--${nombre} apunta a la red local: ${valor}`)
  // Acaba escrita dentro de HTML y de una política de seguridad.
  if (/["'<>;,\s\\]/.test(valor)) abortar(`--${nombre} lleva caracteres que no puede llevar`)
  return valor.replace(/\/+$/, "")
}

let opciones
try {
  opciones = parseArgs({
    options: { api: { type: "string" }, web: { type: "string" }, apk: { type: "string" } },
  }).values
} catch (error) {
  abortar(error.message)
}
const porDefecto = JSON.parse(readFileSync(join(MOVIL, "eas.json"), "utf8")).build.presentacion.env
const api = direccion("api", opciones.api ?? porDefecto.EXPO_PUBLIC_API_URL)
const web = direccion("web", opciones.web ?? porDefecto.EXPO_PUBLIC_WEB_URL)
const archivoApk = opciones.apk?.startsWith("http") ? undefined : opciones.apk
if (archivoApk !== undefined && !existsSync(archivoApk)) abortar(`No existe ${archivoApk}`)
const rutaApk = archivoApk && resolve(archivoApk)
const apk = rutaApk ? `${web}/app/alpha-omega.apk` : direccion("apk", opciones.apk)
if (new URL(web).pathname !== "/") abortar("--web tiene que ser la raíz del sitio, sin carpeta")

// --- La app

console.log(`Exportando la app con la API en ${api}…`)
const exportacion = spawnSync(
  process.execPath,
  [requerir.resolve("expo/bin/cli"), "export", "--platform", "web", "--output-dir", "dist/web"],
  {
    cwd: MOVIL,
    stdio: "inherit",
    env: { ...process.env, EXPO_PUBLIC_API_URL: api, EXPO_PUBLIC_WEB_URL: web },
  },
)
if (exportacion.status !== 0) abortar("La exportación de Expo ha fallado")

let trozos
try {
  trozos = agrupar(SALIDA)
} catch (error) {
  abortar(`No se ha podido agrupar el código: ${error.message}`)
}

if (rutaApk) {
  mkdirSync(join(SALIDA, "app"), { recursive: true })
  copyFileSync(rutaApk, join(SALIDA, "app/alpha-omega.apk"))
}

// --- Marcadores

/** El generador que ya usa la CLI de Expo para el QR de la terminal. */
function codigoQr(texto) {
  const expo = createRequire(requerir.resolve("expo/package.json"))
  const { toQR } = createRequire(expo.resolve("@expo/cli/package.json"))("toqr")
  const modulos = toQR(texto)
  const lado = Math.sqrt(modulos.length)
  let trazo = ""
  modulos.forEach((negro, i) => {
    if (negro) trazo += `M${i % lado} ${Math.floor(i / lado)}h1v1h-1z`
  })
  return { lado, trazo }
}

const leer = (ruta) => readFileSync(join(SALIDA, ruta), "utf8")
const huella = (texto) => `'sha256-${createHash("sha256").update(texto).digest("base64")}'`

const inicio = leer("index.html")
const arranque = inicio.match(/<link\s[^>]*apple-touch-startup-image[^>]*>/g) ?? []
const qr = codigoQr(`${web}/descargar`)
const marcadores = {
  // El iPhone toma la imagen de arranque de la página desde la que se instala.
  "<!-- __ARRANQUE__ -->": arranque.join(""),
  __API__: api,
  __API_ORIGEN__: new URL(api).origin,
  __WEB__: web,
  __APK__: apk,
  __QR_LADO__: String(qr.lado),
  __QR_TRAZO__: qr.trazo,
}

for (const ruta of ["unete/index.html", "descargar/index.html"]) {
  let html = leer(ruta).replace(/\r\n/g, "\n")
  for (const [marcador, valor] of Object.entries(marcadores))
    html = html.replaceAll(marcador, () => valor)
  // Las huellas van al final: cubren el contenido definitivo de <script> y <style>.
  for (const [etiqueta, marcador] of [
    ["script", "__HUELLA_SCRIPT__"],
    ["style", "__HUELLA_ESTILO__"],
  ]) {
    const bloques = [...html.matchAll(new RegExp(`<${etiqueta}>([\\s\\S]*?)</${etiqueta}>`, "g"))]
    if (bloques.length === 0) abortar(`No encuentro <${etiqueta}> en ${ruta}`)
    html = html.replaceAll(marcador, bloques.map((bloque) => huella(bloque[1])).join(" "))
  }
  writeFileSync(join(SALIDA, ruta), html)
  // Cada alojamiento resuelve /unete a su manera: unete/index.html o unete.html. Van las dos.
  writeFileSync(join(SALIDA, `${dirname(ruta)}.html`), html)
}

// html.spec.ts fija el contenido exacto de esta etiqueta en public/index.html, así que el
// ajuste que aprovecha toda la pantalla del iPhone se añade aquí.
const VENTANA = 'initial-scale=1, shrink-to-fit=no"'
const CODIFICACION = '<meta charset="utf-8" />'
if (!inicio.includes(VENTANA) || !inicio.includes(CODIFICACION))
  abortar("index.html ya no tiene las etiquetas esperadas")
// Y la tarjeta que sale al compartir el enlace, que necesita la dirección pública.
const TARJETA = {
  "og:type": "website",
  "og:locale": "es_ES",
  "og:site_name": "Alpha &amp; Omega Training",
  "og:url": `${web}/`,
  "og:title": "Alpha &amp; Omega Training",
  "og:description": "Tu plan de entrenamiento y nutrición, tus sesiones y tu progreso.",
  "og:image": `${web}/iconos/compartir.jpg`,
  "og:image:width": "1200",
  "og:image:height": "630",
}
const tarjeta = Object.entries(TARJETA)
  .map(([propiedad, valor]) => `<meta property="${propiedad}" content="${valor}" />`)
  .join("")
let adelanto
try {
  adelanto = precarga(SALIDA, api)
} catch (error) {
  abortar(`No se ha podido adelantar la carga: ${error.message}`)
}
const reintento = readFileSync(new URL("./reintento.js", import.meta.url), "utf8")
writeFileSync(
  join(SALIDA, "index.html"),
  inicio
    .replace(CODIFICACION, () => `${CODIFICACION}<script>${reintento}</script>`)
    .replace(VENTANA, 'initial-scale=1, shrink-to-fit=no, viewport-fit=cover"')
    .replace(
      "</head>",
      () =>
        `${adelanto}${REGISTRO}${tarjeta}<meta name="twitter:card" content="summary_large_image" /></head>`,
    ),
)

let guardados
try {
  guardados = sinRed(SALIDA)
} catch (error) {
  abortar(`No se ha podido preparar el uso sin red: ${error.message}`)
}

// --- Comprobaciones

for (const ruta of readdirSync(SALIDA, { recursive: true })) {
  if (!/\.(html|webmanifest)$/.test(ruta)) continue
  const pendiente = /__[A-Z][A-Z_]*__|%[A-Z_]+%/.exec(leer(ruta))
  if (pendiente) abortar(`Queda ${pendiente[0]} sin rellenar en ${ruta}`)
}

const enlazados = ["index.html", "unete/index.html", "descargar/index.html"].flatMap((ruta) =>
  [...leer(ruta).matchAll(/(?:href|src)="(\/[^"]+)"|url\("(\/[^"]+)"\)/g)].map((u) => u[1] ?? u[2]),
)
const iconos = JSON.parse(leer("manifest.webmanifest")).icons.map((icono) => icono.src)
for (const ruta of new Set([...enlazados, ...iconos]))
  if (!existsSync(join(SALIDA, ruta))) abortar(`Falta ${ruta}, enlazado desde la web`)

const paquete = readdirSync(join(SALIDA, "_expo"), { recursive: true }).filter((ruta) =>
  ruta.endsWith(".js"),
)
if (!paquete.some((ruta) => leer(join("_expo", ruta)).includes(api)))
  abortar("La dirección de la API no ha quedado dentro de la app exportada")

const kilos = (ruta) => (statSync(join(SALIDA, ruta)).size / 1024).toFixed(1)
console.log(`
✓ Web lista en ${relative(process.cwd(), SALIDA) || SALIDA}
  /unete      ${kilos("unete/index.html")} kB
  /descargar  ${kilos("descargar/index.html")} kB
  API ${api}
  APK ${apk}
  Código en ${trozos.despues} archivos (antes ${trozos.antes})
  ${guardados} archivos guardados en el navegador para la próxima visita`)
