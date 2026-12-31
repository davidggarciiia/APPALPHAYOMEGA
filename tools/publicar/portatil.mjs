/**
 * La app publicada con la API en este ordenador, mientras no hay servidor:
 *
 *   node tools/publicar/portatil.mjs preparar            crea la base y las cuentas
 *   node tools/publicar/portatil.mjs demo                siembra la demostración con fecha de hoy
 *   node tools/publicar/portatil.mjs servir --apk X.apk  arranca la API y la abre a internet
 *   node tools/publicar/portatil.mjs publicar --apk X.apk  vuelve a subir la web y la app
 *
 * `servir` se queda en marcha. La dirección de la API la da un túnel gratuito de Cloudflare y
 * cambia cada vez que se abre: entonces vuelve a publicar sola la web y la actualización de la
 * app. Con --sin-publicar solo arranca.
 *
 * NO es producción: si el ordenador se apaga, la app se queda sin datos. Solo con cuentas de
 * demostración. Lo definitivo es api.mjs, con Supabase y Render.
 *
 * Las cuentas y contraseñas quedan en .env.presentacion, que no se sube a Git.
 */
/* global AbortSignal, fetch, setTimeout */
import { spawn, spawnSync } from "node:child_process"
import { randomBytes, randomInt } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "../..")
const MOVIL = join(RAIZ, "apps/mobile")
const CARPETA = join(RAIZ, ".tmp/portatil")
const ARCHIVO = join(RAIZ, ".env.presentacion")
/** La última que se publicó y la que está abierta ahora. */
const DIRECCION = join(CARPETA, "direccion.txt")
const ABIERTA = join(CARPETA, "abierta.txt")
const WEB = "https://alphayomega.expo.app"
const BASE = "alpha_omega_portatil"
const PUERTO = "3199"
const CONTENEDOR = "alpha-omega-db"
const esperar = (ms) => new Promise((seguir) => setTimeout(seguir, ms))
const decir = (texto) => console.log(`${new Date().toLocaleTimeString("es-ES")} ${texto}`)

const { values: opciones, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    apk: { type: "string" },
    tunel: { type: "string", default: join(CARPETA, "cloudflared.exe") },
    "sin-publicar": { type: "boolean", default: false },
  },
})

function leerDatos(ruta) {
  if (!existsSync(ruta)) return {}
  const pares = readFileSync(ruta, "utf8")
    .split(/\r?\n/)
    .map((linea) => /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(linea))
    .filter(Boolean)
  return Object.fromEntries(pares.map(([, nombre, valor]) => [nombre, valor.trim()]))
}

/** Se teclea en un móvil: palabras y cifras, unas 10^12 combinaciones. */
function contrasena() {
  const palabras =
    "acero alba banco barra campo cobre cuerda disco duna faro fuerza hierro lince llama lluvia monte nieve norte pesa piedra puente ritmo roble sierra sol tierra torre trigo viento volcan".split(
      " ",
    )
  const palabra = () => palabras[randomInt(palabras.length)]
  return `${palabra()}-${palabra()}-${palabra()}-${randomInt(1e7, 1e8)}`
}

function datos() {
  const guardados = leerDatos(ARCHIVO)
  if (guardados.SEED_ENTRENADOR_PASSWORD) return guardados
  appendFileSync(
    ARCHIVO,
    `# Cuentas de la app publicada desde este ordenador. NO se sube a Git.
# Entrenador:
SEED_ENTRENADOR_EMAIL=entrenador@alphayomega.test
SEED_ENTRENADOR_PASSWORD=${contrasena()}
# Todas las de docs/DEMO.md (cliente@demo.alphaomega.test, nutricionista@demo.alphaomega.test…):
DEMO_CONTRASENA=${contrasena()}
# Firma de las sesiones. No cambiar.
JWT_SECRET=${randomBytes(48).toString("base64url")}
`,
  )
  return leerDatos(ARCHIVO)
}

const entorno = (direccion) => ({
  ...process.env,
  ...leerDatos(join(RAIZ, ".env")),
  ...datos(),
  POSTGRES_DB: BASE,
  DEMO_BASE: `localhost/${BASE}`,
  API_PORT: PUERTO,
  CORS_ORIGENES: WEB,
  // Delante solo está el túnel, en este mismo ordenador.
  API_PROXIES_CONFIABLES: "127.0.0.1,::1",
  ACTIVACION_URL_BASE: `${WEB}/activar`,
  RECUPERACION_URL_BASE: `${WEB}/restablecer`,
  ALMACEN: "local",
  ALMACEN_LOCAL_DIR: join(CARPETA, "fotos"),
  TUTORIALES_DIR: join(RAIZ, ".tmp/paquete/tutoriales"),
  ...(direccion && { API_URL_PUBLICA: direccion }),
})

function ejecutar(programa, argumentos, { cwd = RAIZ, env = process.env } = {}) {
  decir(`> ${programa} ${argumentos.join(" ")}`)
  const { status } = spawnSync(programa, argumentos, {
    cwd,
    env,
    stdio: ["ignore", "inherit", "inherit"],
    shell: programa === "npx",
  })
  if (status !== 0) throw new Error(`Ha fallado: ${programa} ${argumentos[0]}`)
}

async function arrancarBase() {
  ejecutar("docker", ["start", CONTENEDOR])
  for (let intento = 0; intento < 60; intento++) {
    if (spawnSync("docker", ["exec", CONTENEDOR, "pg_isready", "-q"]).status === 0) return
    await esperar(1000)
  }
  throw new Error("La base de datos no arranca")
}

async function responde(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(10_000) })).ok
  } catch {
    return false
  }
}

async function publicar(direccion) {
  if (!opciones.apk) throw new Error("Falta --apk con el instalador de Android")
  ejecutar("node", [
    "tools/publicar/web.mjs",
    "--api",
    direccion,
    "--web",
    WEB,
    "--apk",
    resolve(RAIZ, opciones.apk),
  ])
  const env = {
    ...process.env,
    EAS_NO_VCS: "1",
    EAS_PROJECT_ROOT: "../..",
    EXPO_PUBLIC_API_URL: direccion,
    EXPO_PUBLIC_WEB_URL: WEB,
  }
  const eas = (...argumentos) => ejecutar("npx", ["eas-cli", ...argumentos], { cwd: MOVIL, env })
  eas("deploy", "--prod", "--non-interactive", "--export-dir", "dist/web")
  // Las apps ya instaladas aprenden la dirección nueva al abrirse.
  eas(
    ...["update", "--channel", "presentacion", "--platform", "android"],
    ...["--message", "Direccion-de-la-API", "--environment", "production", "--non-interactive"],
  )
  writeFileSync(DIRECCION, direccion)
  decir(`Publicado: ${WEB}`)
}

async function servir() {
  if (await responde(`http://127.0.0.1:${PUERTO}/salud`)) {
    return decir(`Ya está en marcha en otra ventana: ${WEB}`)
  }
  mkdirSync(CARPETA, { recursive: true })
  await arrancarBase()
  let api
  let tunel
  let acabando = false
  const parar = () => {
    acabando = true
    api?.kill()
    tunel?.kill()
    process.exit()
  }
  process.on("SIGINT", parar).on("SIGTERM", parar)

  function lanzarApi(direccion) {
    const hija = spawn("node", ["apps/api/dist/main.js"], {
      cwd: RAIZ,
      env: entorno(direccion),
      stdio: ["ignore", "inherit", "inherit"],
    })
    hija.on("exit", async (codigo) => {
      if (acabando || hija !== api) return
      decir(`La API se ha parado (${codigo}). La vuelvo a arrancar.`)
      await esperar(3000)
      if (hija === api) api = lanzarApi(direccion)
    })
    return hija
  }

  const lanzarTunel = () =>
    new Promise((listo, falla) => {
      const hijo = spawn(
        opciones.tunel,
        ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${PUERTO}`],
        { stdio: ["ignore", "ignore", "pipe"] },
      )
      tunel = hijo
      hijo.on("error", falla)
      hijo.on("exit", () => falla(new Error("El túnel se ha cerrado")))
      hijo.stderr.on("data", (trozo) => {
        appendFileSync(join(CARPETA, "tunel.log"), trozo)
        const url = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(String(trozo))
        if (url) listo(url[0])
      })
    })

  for (;;) {
    let direccion
    try {
      direccion = await lanzarTunel()
    } catch (error) {
      decir(`${error.message}. Pruebo otra vez en medio minuto.`)
      tunel?.kill()
      await esperar(30_000)
      continue
    }
    const anterior = api
    api = undefined
    anterior?.kill()
    api = lanzarApi(direccion)
    while (!(await responde(`http://127.0.0.1:${PUERTO}/salud`))) await esperar(1000)
    for (let i = 0; i < 40 && !(await responde(`${direccion}/salud`)); i++) await esperar(3000)
    decir(`API en ${direccion}`)
    writeFileSync(ABIERTA, direccion)

    // Si falla la publicación, se repite cada diez vueltas (unos cinco minutos).
    const publicada = () => existsSync(DIRECCION) && readFileSync(DIRECCION, "utf8") === direccion
    const publicarSiFalta = async () => {
      if (opciones["sin-publicar"] || publicada()) return
      await publicar(direccion).catch((error) =>
        decir(`No se ha podido publicar: ${error.message}`),
      )
    }
    await publicarSiFalta()

    // Si falla el túnel pero hay internet, se abre otro. Sin internet se espera: el mismo vuelve.
    for (let fallos = 0, vuelta = 1; fallos < 6 && tunel.exitCode === null; vuelta++) {
      await esperar(30_000)
      if (vuelta % 10 === 0) await publicarSiFalta()
      if (await responde(`${direccion}/salud`)) fallos = 0
      else if ((await responde(WEB)) && (await responde(`http://127.0.0.1:${PUERTO}/salud`)))
        decir(`El túnel no responde (${++fallos} de 6)`)
    }
    decir("Abro otro túnel")
    tunel.kill()
  }
}

const ORDENES = {
  async preparar() {
    await arrancarBase()
    const env = entorno()
    const crear = `SELECT 'CREATE DATABASE ${BASE}' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='${BASE}')\\gexec`
    const { status } = spawnSync(
      "docker",
      ["exec", "-i", CONTENEDOR, "psql", "-U", env.POSTGRES_USER, "-d", "postgres"],
      { input: crear, stdio: ["pipe", "inherit", "inherit"] },
    )
    if (status !== 0) throw new Error("No se ha podido crear la base")
    ejecutar("npx", ["prisma", "migrate", "deploy"], { env })
    ejecutar("node", ["apps/api/dist/seed.js"], { env })
    for (const guion of ["preparar-catalogo", "preparar-ampliacion", "preparar-dataset"])
      ejecutar("node", [`apps/api/dist/catalogo-ejercicios/${guion}.js`, "--confirmar"], { env })
  },
  async demo() {
    await arrancarBase()
    ejecutar("node", ["apps/api/dist/demo/sembrar-demo.js", "--confirmar"], { env: entorno() })
  },
  servir,
  publicar: () => publicar(readFileSync(ABIERTA, "utf8")),
}
const orden = positionals[0] ?? ""
if (!Object.hasOwn(ORDENES, orden)) throw new Error("Órdenes: " + Object.keys(ORDENES).join(", "))
await ORDENES[orden]()
