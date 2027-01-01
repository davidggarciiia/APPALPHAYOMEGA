/**
 * Lo que el navegador puede pedir mientras aún descarga el arranque.
 *
 * Sin esto la espera va en fila: el arranque, después las fuentes, después el código de la
 * pantalla y al final los datos. Con mala cobertura cada paso añade más de medio segundo.
 */
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { URL } from "node:url"

const CODIGO = /_expo[\\/]static[\\/]js[\\/]web-[0-9a-f]+[\\/]entry-[^\\/]+\.js$/
const RUTA =
  /"\.\/([^"]+)\.tsx":\{enumerable:!0,get:\(\)=>\w+\(\w+\[1\]\)\(\w+\[(\d+)\],\w+\.paths\)\}/g
const PUBLICAS = ["login", "activar", "recuperar", "restablecer"]

/** Qué archivos necesita cada pantalla de dirección fija, según la tabla de rutas de Expo. */
function archivosPorRuta(entrada) {
  const tabla = entrada.split("\n").find((linea) => linea.includes('"./login.tsx":{'))
  const inicio = tabla?.lastIndexOf(',{"0":') ?? -1
  if (inicio < 0) throw new Error("No reconozco la tabla de rutas de Expo")
  const modulos = JSON.parse(tabla.slice(inicio + 1, tabla.lastIndexOf(")")))
  const rutas = new Map()
  for (const [, archivo, indice] of tabla.matchAll(RUTA)) {
    const lista = modulos.paths[modulos[indice]]
    if (lista) rutas.set(archivo, lista)
  }
  return rutas
}

// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types -- JavaScript sin tipos
export function precarga(salida, api) {
  const archivos = readdirSync(salida, { recursive: true })
  const entrada = archivos.find((ruta) => CODIGO.test(ruta))
  const rutas = archivosPorRuta(readFileSync(join(salida, entrada), "utf8"))
  const raiz = rutas.get("_layout") ?? []
  const secciones = rutas.get("(secciones)/_layout") ?? []

  const ficheros = []
  const indice = (fichero) =>
    ficheros.includes(fichero) ? ficheros.indexOf(fichero) : ficheros.push(fichero) - 1
  const tabla = {}
  for (const [archivo, lista] of rutas) {
    if (/\[|_layout|\+/.test(archivo)) continue
    const direccion = "/" + archivo.replace(/\([^)]*\)\//g, "").replace(/(^|\/)index$/, "")
    const propias = archivo.startsWith("(secciones)") ? [...secciones, ...lista] : lista
    tabla[direccion] = [...new Set([...raiz, ...propias])].map(indice)
  }
  for (const necesaria of ["/", "/login", "/entrenamiento"])
    if (!tabla[necesaria]) throw new Error(`No encuentro el código de ${necesaria}`)

  const fuentes = archivos
    .filter((ruta) => ruta.endsWith(".woff2") && ruta.startsWith("assets"))
    .map((ruta) => "/" + ruta.replaceAll("\\", "/"))
  if (fuentes.length !== 5) throw new Error(`Esperaba 5 fuentes y hay ${fuentes.length}`)

  // Sin sesión guardada, cualquier dirección privada acaba en la entrada.
  const guion = `{const f=${JSON.stringify(ficheros)},t=${JSON.stringify(tabla)};let p=location.pathname.replace(/(.)\\/$/,"$1");try{if(!localStorage.getItem("alpha_omega_token_refresco")&&!${JSON.stringify(PUBLICAS.map((r) => "/" + r))}.includes(p))p="/login"}catch{}for(const i of t[p]??[]){const l=document.createElement("link");l.rel="preload";l.as="script";l.href=f[i];document.head.append(l)}}`
  return (
    `<link rel="preload" as="image" href="/iconos/carga.webp" fetchpriority="high" />` +
    `<link rel="preconnect" href="${new URL(api).origin}" crossorigin />` +
    fuentes
      .map((f) => `<link rel="preload" as="font" type="font/woff2" href="${f}" crossorigin />`)
      .join("") +
    `<script>${guion}</script>`
  )
}
