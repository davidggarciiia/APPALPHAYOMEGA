/**
 * Junta los trozos de código de la web exportada para que una visita pida pocos archivos.
 *
 * Expo separa en archivos propios todo lo que comparten dos pantallas: la primera visita pedía
 * 71, muchos de menos de 2 kB. El alojamiento corta a quien pide demasiado seguido (429), y con
 * seis personas entrando a la vez desde la misma wifi dos se quedaban fuera.
 *
 *   acceso   lo que comparten el arranque y la entrada: se descarga siempre, así que no añade nada
 *   comun    los demás trozos pequeños, que usan casi todas las pantallas
 *
 * Los trozos grandes siguen aparte y solo se descargan en las pantallas que los usan.
 *
 * El cargador de Expo identifica cada archivo por su dirección, y cada módulo se registra con su
 * número: da igual en qué archivo venga. Basta con cambiar las listas de archivos de cada pantalla.
 */
import { createHash } from "node:crypto"
import { readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const PREFIJO = "/_expo/static/js/web/"
const PEQUENO = 20 * 1024
const LISTA = /\[(?:"\/_expo\/static\/js\/web\/[^"]+\.js",?)+\]/g
/** La línea con la que cada trozo avisa de que ha terminado de registrarse. */
const AVISO = /\n\(function\(\)\{var s=typeof document[^\n]*__expo_chunk_completion__[^\n]*$/

const huella = (texto) => createHash("sha256").update(texto).digest("hex").slice(0, 16)
const modulos = (textos) => textos.reduce((n, t) => n + t.split("__d(").length - 1, 0)

// eslint-disable-next-line @typescript-eslint/explicit-module-boundary-types -- JavaScript sin tipos
export function agrupar(salida) {
  const carpeta = join(salida, PREFIJO)
  const codigo = new Map(
    readdirSync(carpeta).map((nombre) => [nombre, readFileSync(join(carpeta, nombre), "utf8")]),
  )
  const antes = { archivos: codigo.size, modulos: modulos([...codigo.values()]) }

  const pantallas = [...codigo.values()].flatMap((texto) =>
    [...texto.matchAll(LISTA)].map(([lista]) =>
      JSON.parse(lista).map((ruta) => ruta.slice(PREFIJO.length)),
    ),
  )
  const compartido = (nombre) => nombre.startsWith("__shared-")
  const deEntrada = pantallas.filter((lista) => lista.some((n) => /^(_layout|login)-/.test(n)))
  const acceso = new Set(deEntrada.flat().filter(compartido))
  if (!deEntrada.some((lista) => lista.some((n) => n.startsWith("login-"))) || acceso.size < 2)
    throw new Error("No reconozco los trozos de la pantalla de entrada")
  const comun = new Set(
    pantallas
      .flat()
      .filter((n) => compartido(n) && !acceso.has(n) && codigo.get(n).length < PEQUENO),
  )

  const destino = new Map()
  for (const [grupo, nombres] of Object.entries({ acceso, comun })) {
    if (nombres.size < 2) continue
    let aviso = ""
    const partes = [...nombres].sort().map((nombre) => {
      const texto = codigo.get(nombre).trimEnd()
      const final = AVISO.exec(texto)
      if (!final) throw new Error(`${nombre} no avisa al terminar: ha cambiado el formato de Expo`)
      aviso = final[0]
      return texto.slice(0, final.index)
    })
    // Un solo aviso y al final: si algo fallara a medias, el cargador lo sabe.
    const texto = partes.join("\n") + aviso
    const archivo = `${grupo}-${huella(texto)}.js`
    for (const nombre of nombres) {
      destino.set(nombre, archivo)
      codigo.delete(nombre)
      rmSync(join(carpeta, nombre))
    }
    codigo.set(archivo, texto)
  }

  for (const [nombre, texto] of codigo)
    codigo.set(
      nombre,
      texto.replace(LISTA, (lista) => {
        const rutas = JSON.parse(lista).map((ruta) => {
          const original = ruta.slice(PREFIJO.length)
          return PREFIJO + (destino.get(original) ?? original)
        })
        return JSON.stringify([...new Set(rutas)])
      }),
    )

  // Al cambiar el contenido, los nombres de Expo ya no valen como huella: la lleva la carpeta.
  const nueva = `/_expo/static/js/web-${huella([...codigo.values()].join("\n"))}/`
  for (const [nombre, texto] of codigo)
    writeFileSync(join(carpeta, nombre), texto.replaceAll(PREFIJO, nueva))
  renameSync(carpeta, join(salida, nueva))

  const portada = join(salida, "index.html")
  const entrada = [...codigo.keys()].find((nombre) => nombre.startsWith("acceso-"))
  writeFileSync(
    portada,
    readFileSync(portada, "utf8")
      .replaceAll(PREFIJO, nueva)
      .replace("</head>", `<link rel="preload" as="script" href="${nueva}${entrada}" /></head>`),
  )

  // --- Comprobaciones
  const finales = readdirSync(join(salida, nueva))
  const textos = finales.map((nombre) => readFileSync(join(salida, nueva, nombre), "utf8"))
  if (modulos(textos) !== antes.modulos) throw new Error("Se ha perdido código al agrupar")
  for (const texto of [...textos, readFileSync(portada, "utf8")]) {
    if (texto.includes(PREFIJO)) throw new Error("Queda una dirección antigua")
    for (const [, ruta] of texto.matchAll(/"(\/_expo\/static\/js\/[^"]+\.js)"/g))
      if (!finales.includes(ruta.slice(nueva.length))) throw new Error(`Falta ${ruta}`)
  }
  return { antes: antes.archivos, despues: finales.length }
}
