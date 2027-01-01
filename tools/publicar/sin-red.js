/* global self, caches, fetch, URL, setTimeout */
/*
 * Guarda en el navegador la base de la web: portada, código y fuentes. Nunca datos de nadie: lo
 * que va a la API pasa de largo.
 *
 * El alojamiento solo deja guardar los archivos una hora. Al día siguiente había que confirmarlos
 * todos antes de ver nada, y sin cobertura la web no abría. En iPhone es la única app que hay.
 *
 *   portada    siempre de la red, para abrir la última versión. La guardada, si no contesta a tiempo
 *   archivos   del navegador: llevan la huella en el nombre, así que uno cambiado es otro archivo
 *
 * sin-red.mjs rellena los tres valores de arriba y lo escribe en /sw.js.
 */
const VERSION = "__VERSION__"
const ENTRADA = "__ENTRADA__"
const ARCHIVOS = ["__ARCHIVOS__"]

const CAJA = `alphaomega-${VERSION}`
const ESPERA_MS = 3000
const CON_HUELLA = /^\/(_expo\/static|assets)\//
const GUARDABLES = /^\/(_expo\/static|assets|ejercicios)\/|^\/iconos\/carga\.webp$/
const PAGINAS_APARTE = /^\/(unete|descargar|app)(\.html|\/|$)/

const esPagina = (respuesta) => (respuesta.headers.get("content-type") ?? "").includes("text/html")
/** El alojamiento contesta con la portada a lo que no encuentra: eso no es el archivo. */
const esArchivo = (respuesta) => respuesta.status === 200 && !esPagina(respuesta)

async function preparar() {
  const caja = await caches.open(CAJA)
  // De uno en uno: el alojamiento rechaza las ráfagas. Si algo falla no se estrena esta versión, y
  // en la próxima visita se sigue por donde iba.
  for (const ruta of ARCHIVOS) {
    if (await caja.match(ruta)) continue
    const anterior = CON_HUELLA.test(ruta) ? await caches.match(ruta) : undefined
    const respuesta = anterior ?? (await fetch(ruta))
    if (!esArchivo(respuesta)) throw new Error(`No ha llegado ${ruta}`)
    await caja.put(ruta, respuesta)
  }
  const portada = await fetch("/", { cache: "no-cache" })
  // Si acaba de publicarse otra versión, su portada pide archivos que aquí no están.
  if (!portada.ok || !(await portada.clone().text()).includes(ENTRADA))
    throw new Error("La portada es de otra versión")
  await caja.put("/", portada)
}

async function limpiar() {
  for (const nombre of await caches.keys())
    if (nombre.startsWith("alphaomega-") && nombre !== CAJA) await caches.delete(nombre)
  // Pide la portada mientras el navegador despierta este programa.
  await self.registration.navigationPreload?.enable()
}

async function servirPortada(evento) {
  const red = (async () => (await evento.preloadResponse) ?? (await fetch(evento.request)))()
  const guardada = await (await caches.open(CAJA)).match("/")
  if (!guardada) return red
  red.catch(() => undefined)
  const limite = new Promise((seguir) => setTimeout(seguir, ESPERA_MS))
  const respuesta = await Promise.race([red, limite]).catch(() => undefined)
  return respuesta?.ok ? respuesta : guardada
}

async function servirArchivo(evento) {
  const guardado = await caches.match(evento.request.url, { ignoreVary: true })
  if (guardado) return guardado
  const respuesta = await fetch(evento.request)
  if (esArchivo(respuesta)) {
    const copia = respuesta.clone()
    evento.waitUntil(
      caches
        .open(CAJA)
        .then((caja) => caja.put(evento.request.url, copia))
        .catch(() => undefined),
    )
  }
  return respuesta
}

self.addEventListener("install", (evento) => evento.waitUntil(preparar()))
self.addEventListener("activate", (evento) => evento.waitUntil(limpiar()))
self.addEventListener("fetch", (evento) => {
  const { request } = evento
  const { origin, pathname } = new URL(request.url)
  if (request.method !== "GET" || origin !== self.location.origin) return
  if (request.mode === "navigate") {
    if (!PAGINAS_APARTE.test(pathname)) evento.respondWith(servirPortada(evento))
  } else if (GUARDABLES.test(pathname) && !request.headers.has("range"))
    evento.respondWith(servirArchivo(evento))
})
