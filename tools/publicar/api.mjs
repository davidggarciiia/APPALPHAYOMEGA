/* global URL, fetch, setTimeout */
/**
 * Publica la API: base y fotos en Supabase, proceso en Render.
 *
 *   node tools/publicar/api.mjs comprobar            revisa .env.produccion sin escribir nada
 *   node tools/publicar/api.mjs base-render          crea una base gratuita en Render (caduca a los 30 días)
 *   node tools/publicar/api.mjs base                 migraciones, entrenador y catálogo
 *   node tools/publicar/api.mjs migrar               solo las migraciones, al publicar un cambio
 *   node tools/publicar/api.mjs medios <paquete>     sube figuras y demostraciones de los ejercicios
 *   node tools/publicar/api.mjs movimientos <carpeta> [--comprobar]   añade solo las parejas revisadas
 *   node tools/publicar/api.mjs servicio --rama R --web https://…   crea o actualiza Render
 *   node tools/publicar/api.mjs reducir --confirmar  deja a la vista solo la selección de ejercicios
 *   node tools/publicar/api.mjs demo                 siembra las personas inventadas
 *   node tools/publicar/api.mjs limpiar-demo         las borra con todo lo suyo
 *
 * Los secretos se leen de .env.produccion, que está fuera de Git, y nunca se escriben en la
 * salida. Guía completa: docs/DESPLIEGUE.md.
 */
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
const ARCHIVO = join(RAIZ, ".env.produccion")
const [orden, ...resto] = process.argv.slice(2)
const opcion = (nombre) => {
  const i = resto.indexOf("--" + nombre)
  return i === -1 ? undefined : resto[i + 1]
}

function leerDatos() {
  if (!existsSync(ARCHIVO)) throw new Error("Falta .env.produccion")
  const datos = {}
  for (const linea of readFileSync(ARCHIVO, "utf8").split(/\r?\n/)) {
    const partes = /^\s*([A-Z_0-9]+)\s*=\s*(.*?)\s*$/.exec(linea)
    if (partes) datos[partes[1]] = partes[2].replace(/^(["'])(.*)\1$/, "$2")
  }
  return datos
}

const datos = leerDatos()
/** Se genera una vez: cambiarlo cierra la sesión de todo el mundo. */
if (!datos.JWT_SECRET) {
  datos.JWT_SECRET = randomBytes(48).toString("base64url")
  appendFileSync(
    ARCHIVO,
    `\n# Generado por tools/publicar/api.mjs. No cambiar.\nJWT_SECRET=${datos.JWT_SECRET}\n`,
  )
}

function certificado() {
  const indicado = datos.PGSSLROOTCERT
  if (indicado) return resolve(RAIZ, indicado)
  const descargas = join(homedir(), "Downloads")
  const hallado = existsSync(descargas)
    ? readdirSync(descargas).find((n) => /^prod-ca-\d+.*\.crt$/.test(n))
    : undefined
  return hallado && join(descargas, hallado)
}

/** Mientras falta la contraseña de Supabase se usa la base de Render, si se ha creado. */
const enRender = () => !datos.SUPABASE_DB_PASSWORD && Boolean(datos.RENDER_POSTGRES_URL)

function conexion() {
  if (enRender()) {
    const url = new URL(datos.RENDER_POSTGRES_URL)
    return {
      POSTGRES_HOST: url.hostname,
      POSTGRES_PORT: url.port || "5432",
      POSTGRES_USER: decodeURIComponent(url.username),
      POSTGRES_PASSWORD: decodeURIComponent(url.password),
      POSTGRES_DB: url.pathname.slice(1),
      PGSSLMODE: "verify-full",
    }
  }
  const url = new URL((datos.SUPABASE_SESSION_POOLER ?? "").replace("[YOUR-PASSWORD]", "x"))
  if (!url.hostname.endsWith(".pooler.supabase.com") || url.port !== "5432")
    throw new Error("SUPABASE_SESSION_POOLER debe ser la del «Session pooler» (puerto 5432)")
  return {
    POSTGRES_HOST: url.hostname,
    POSTGRES_PORT: url.port,
    POSTGRES_USER: decodeURIComponent(url.username),
    POSTGRES_PASSWORD: datos.SUPABASE_DB_PASSWORD,
    POSTGRES_DB: url.pathname.slice(1),
    PGSSLMODE: "verify-full",
  }
}

const entornoLocal = () => ({
  ...process.env,
  ...conexion(),
  // El certificado de Render lo firma una autoridad pública; el de Supabase, la suya.
  ...(enRender() ? {} : { PGSSLROOTCERT: certificado() }),
  NODE_ENV: "production",
  JWT_SECRET: datos.JWT_SECRET,
  SEED_ENTRENADOR_EMAIL: datos.SEED_ENTRENADOR_EMAIL,
  SEED_ENTRENADOR_PASSWORD: datos.SEED_ENTRENADOR_PASSWORD,
  MEDIOS_DIR: datos.MEDIOS_DIR ?? join(process.env.LOCALAPPDATA ?? "", "alpha-omega", "medios"),
})

/** Lo que recibe la API para usar el almacén privado de fotos. */
const entornoFotos = () => ({
  ALMACEN: "s3",
  S3_BUCKET: BUCKET_FOTOS,
  S3_REGION: datos.S3_REGION,
  S3_ENDPOINT: datos.S3_ENDPOINT,
  S3_FORZAR_RUTA: "true",
  S3_ACCESS_KEY_ID: datos.S3_ACCESS_KEY_ID,
  S3_SECRET_ACCESS_KEY: datos.S3_SECRET_ACCESS_KEY,
})

/** Sin el modo de producción, que exige configurar el correo: el sembrado no envía ninguno. */
function entornoDemo() {
  const { POSTGRES_HOST, POSTGRES_DB } = conexion()
  return {
    ...entornoLocal(),
    ...entornoFotos(),
    NODE_ENV: "development",
    DEMO_BASE: `${POSTGRES_HOST}/${POSTGRES_DB}`,
    DEMO_CONTRASENA: datos.DEMO_CONTRASENA,
  }
}

function ejecutar(programa, argumentos, env = process.env) {
  console.log(`> ${programa} ${argumentos.join(" ")}`)
  const { status } = spawnSync(programa, argumentos, {
    cwd: RAIZ,
    env,
    stdio: "inherit",
    shell: programa === "npx",
  })
  if (status !== 0) throw new Error(`Ha fallado: ${programa} ${argumentos.join(" ")}`)
}

const OBLIGATORIAS = [
  "SUPABASE_DB_PASSWORD",
  "SUPABASE_SESSION_POOLER",
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "RENDER_API_KEY",
  "SEED_ENTRENADOR_EMAIL",
  "SEED_ENTRENADOR_PASSWORD",
]
const BUCKET_FOTOS = "fotos-privadas"
const BUCKET_MEDIOS = "medios-ejercicios"

async function s3() {
  const { S3Client, ...ordenes } = await import("@aws-sdk/client-s3")
  const cliente = new S3Client({
    region: datos.S3_REGION,
    endpoint: datos.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: datos.S3_ACCESS_KEY_ID,
      secretAccessKey: datos.S3_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  })
  return { cliente, ...ordenes }
}

async function crearBuckets() {
  const { cliente, ListBucketsCommand, CreateBucketCommand } = await s3()
  const hay = new Set(
    ((await cliente.send(new ListBucketsCommand({}))).Buckets ?? []).map((b) => b.Name),
  )
  for (const Bucket of [BUCKET_FOTOS, BUCKET_MEDIOS])
    if (!hay.has(Bucket)) await cliente.send(new CreateBucketCommand({ Bucket }))
  console.log("Almacenes privados listos")
}

/** Partes de menos de 50 MB, el máximo por archivo del plan gratuito. */
async function subirMedios(paquete) {
  const { partesDelArchivo } = await import("./movimientos.mjs")
  const { cliente, PutObjectCommand, DeleteObjectCommand } = await s3()
  const temporal = join(RAIZ, ".tmp", "partes")
  rmSync(temporal, { recursive: true, force: true })
  mkdirSync(temporal, { recursive: true })
  const env = { ...process.env, PAQUETE: paquete, PARTES: temporal }
  // Rutas relativas: el tar de Git en Windows entiende «C:» como un equipo remoto.
  const { status } = spawnSync(
    "bash",
    [
      "-c",
      'cd "$PAQUETE" && tar cf - figuras tutoriales | split -b 45m -d -a 3 - "$(cd "$PARTES" && pwd)/parte-"',
    ],
    { env, stdio: "inherit" },
  )
  if (status !== 0) throw new Error("No se pudo preparar el paquete de medios")
  const partes = readdirSync(temporal).sort()
  for (const parte of partes) {
    await cliente.send(
      new PutObjectCommand({
        Bucket: BUCKET_MEDIOS,
        Key: parte,
        Body: readFileSync(join(temporal, parte)),
      }),
    )
    console.log(`Subida ${parte} (${partes.indexOf(parte) + 1} de ${partes.length})`)
  }
  for (const Key of await partesDelArchivo(cliente, BUCKET_MEDIOS))
    if (!partes.includes(Key))
      await cliente.send(new DeleteObjectCommand({ Bucket: BUCKET_MEDIOS, Key }))
  rmSync(temporal, { recursive: true, force: true })
}

const NOMBRE = "alphayomega-api"
const REPOSITORIO = "https://github.com/davidggarciiia/APPALPHAYOMEGA"

async function render(ruta, metodo = "GET", cuerpo) {
  const respuesta = await fetch("https://api.render.com/v1" + ruta, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${datos.RENDER_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
  })
  const texto = await respuesta.text()
  if (!respuesta.ok)
    throw new Error(`Render ${metodo} ${ruta}: ${respuesta.status} ${texto.slice(0, 300)}`)
  return texto ? JSON.parse(texto) : null
}

async function crearBaseEnRender() {
  if (datos.RENDER_POSTGRES_URL) throw new Error("Ya hay una RENDER_POSTGRES_URL")
  const [{ owner }] = await render("/owners?limit=1")
  const { id } = await render("/postgres", "POST", {
    name: "alphayomega-db",
    ownerId: owner.id,
    plan: "free",
    region: "frankfurt",
    version: "17",
    databaseName: "alphayomega",
    databaseUser: "alphayomega",
  })
  for (;;) {
    const { status, expiresAt } = await render(`/postgres/${id}`)
    console.log(`${new Date().toISOString().slice(11, 19)} ${status}`)
    if (status === "available") {
      console.log(`Caduca: ${expiresAt}`)
      break
    }
    await new Promise((seguir) => setTimeout(seguir, 10_000))
  }
  const { externalConnectionString } = await render(`/postgres/${id}/connection-info`)
  appendFileSync(
    ARCHIVO,
    `\n# Base gratuita de Render, mientras falta la de Supabase.\nRENDER_POSTGRES_URL=${externalConnectionString}\n`,
  )
  console.log("Base creada y guardada en .env.produccion")
}

/**
 * Render recibe las peticiones de Cloudflare: con ambos como proxies se ve la IP de la persona.
 * Falta a propósito 2a06:98c0::/29, de donde salen los programas que cualquiera aloja en
 * Cloudflare: con él, un programa podía inventarse una IP en cada intento de entrar.
 */
const PROXIES =
  "10.0.0.0/8,127.0.0.1/32,173.245.48.0/20,103.21.244.0/22,103.22.200.0/22,103.31.4.0/22,141.101.64.0/18," +
  "108.162.192.0/18,190.93.240.0/20,188.114.96.0/20,197.234.240.0/22,198.41.128.0/17,162.158.0.0/15," +
  "104.16.0.0/13,104.24.0.0/14,172.64.0.0/13,131.0.72.0/22,2400:cb00::/32,2606:4700::/32,2803:f800::/32," +
  "2405:b500::/32,2405:8100::/32,2c0f:f248::/32"

async function publicarServicio() {
  const rama = opcion("rama")
  const web = opcion("web")?.replace(/\/$/, "")
  if (!rama || !web?.startsWith("https://")) throw new Error("Faltan --rama y --web https://…")
  if (!datos.RESEND_API_KEY) throw new Error("Falta RESEND_API_KEY en .env.produccion")
  const { PGSSLMODE, ...base } = conexion()
  const variables = {
    ...base,
    PGSSLMODE,
    ...(enRender() ? {} : { PGSSLROOTCERT: "/etc/secrets/supabase-ca.crt" }),
    NODE_ENV: "production",
    NODE_VERSION: "22.22.3",
    // La base gratuita admite pocas conexiones simultáneas.
    PG_POOL_MAX: "8",
    API_PORT: "10000",
    PORT: "10000",
    API_PROXIES_CONFIABLES: PROXIES,
    CORS_ORIGENES: web,
    JWT_SECRET: datos.JWT_SECRET,
    ACTIVACION_URL_BASE: web + "/activar",
    RECUPERACION_URL_BASE: web + "/restablecer",
    RESEND_API_KEY: datos.RESEND_API_KEY,
    CORREO_REMITENTE: "Alpha & Omega Training <no-responder@alphayomegatraining.com>",
    ...entornoFotos(),
    S3_BUCKET_MEDIOS: BUCKET_MEDIOS,
    MEDIOS_DIR: "/opt/render/project/src/.medios",
    TUTORIALES_DIR: "/opt/render/project/src/.medios/tutoriales",
  }
  const envVars = Object.entries(variables).map(([key, value]) => ({ key, value }))
  const secretos = enRender()
    ? []
    : [{ name: "supabase-ca.crt", content: readFileSync(certificado(), "utf8") }]
  const detalles = {
    envSpecificDetails: {
      buildCommand:
        "npm ci --include=dev -w apps/api -w packages/shared --include-workspace-root && npm run build -w apps/api && node tools/publicar/traer-medios.mjs",
      startCommand: "node apps/api/dist/main.js",
    },
    healthCheckPath: "/salud",
  }
  const [{ owner }] = await render("/owners?limit=1")
  const existente = (await render(`/services?name=${NOMBRE}&limit=1`))[0]?.service
  let servicio = existente
  if (existente) {
    await render(`/services/${existente.id}`, "PATCH", { branch: rama, serviceDetails: detalles })
    await render(`/services/${existente.id}/env-vars`, "PUT", envVars)
    await render(`/services/${existente.id}/secret-files`, "PUT", secretos)
    await render(`/services/${existente.id}/deploys`, "POST", {})
  } else {
    const creado = await render("/services", "POST", {
      type: "web_service",
      name: NOMBRE,
      ownerId: owner.id,
      repo: REPOSITORIO,
      branch: rama,
      autoDeploy: "no",
      envVars,
      secretFiles: secretos,
      serviceDetails: { ...detalles, runtime: "node", plan: "free", region: "frankfurt" },
    })
    servicio = creado.service
  }
  const { url } = servicio.serviceDetails
  console.log(`Servicio: ${url}`)
  // El APK y la web ya compilados llaman a esta dirección: si el nombre estaba cogido, no valen.
  if (url !== `https://${NOMBRE}.onrender.com`)
    console.warn("AVISO: la dirección no es la prevista. Hay que volver a compilar APK y web.")
  for (;;) {
    const [{ deploy }] = await render(`/services/${servicio.id}/deploys?limit=1`)
    console.log(`${new Date().toISOString().slice(11, 19)} ${deploy.status}`)
    if (deploy.status === "live") return
    if (/failed|canceled|deactivated/.test(deploy.status))
      throw new Error(
        `El despliegue ha terminado en «${deploy.status}»: míralo en ${servicio.dashboardUrl}`,
      )
    await new Promise((seguir) => setTimeout(seguir, 20_000))
  }
}

const ORDENES = {
  comprobar() {
    const faltan = OBLIGATORIAS.filter(
      (nombre) => !datos[nombre] && !(enRender() && nombre.startsWith("SUPABASE_")),
    )
    if (!enRender() && !certificado())
      faltan.push("certificado de Supabase (prod-ca-….crt en Descargas)")
    if (faltan.length > 0) throw new Error("Falta: " + faltan.join(", "))
    const { POSTGRES_HOST, POSTGRES_DB } = conexion()
    console.log(`Completo. Base: ${POSTGRES_HOST}/${POSTGRES_DB}`)
  },
  migrar() {
    ejecutar("npx", ["prisma", "migrate", "deploy"], entornoLocal())
  },
  async base() {
    ORDENES.migrar()
    const env = entornoLocal()
    ejecutar("node", ["apps/api/dist/seed.js"], env)
    for (const guion of ["preparar-catalogo", "preparar-ampliacion", "preparar-dataset"])
      ejecutar("node", [`apps/api/dist/catalogo-ejercicios/${guion}.js`, "--confirmar"], env)
  },
  /** Retira (no borra) lo que no está en catalogo-esencial.ts. Sin `--confirmar` solo cuenta. */
  reducir() {
    ejecutar(
      "node",
      ["apps/api/dist/catalogo-ejercicios/reducir-catalogo.js", ...resto],
      entornoLocal(),
    )
  },
  async medios() {
    if (!resto[0]) throw new Error("Indica la carpeta del paquete (con figuras/ y tutoriales/)")
    await crearBuckets()
    await subirMedios(resolve(resto[0]))
  },
  async movimientos() {
    if (
      !resto[0] ||
      resto[0].startsWith("--") ||
      resto.length > 2 ||
      (resto.length === 2 && resto[1] !== "--comprobar")
    )
      throw Error("Indica la carpeta con los MP4 y JPG revisados y, para simular, --comprobar")
    const { publicarMovimientos, manifiesto } = await import("./movimientos.mjs")
    const { cliente } = await s3()
    const archivos = await manifiesto()
    const simular = resto.includes("--comprobar")
    await publicarMovimientos(cliente, BUCKET_MEDIOS, resolve(resto[0]), archivos, { simular })
    console.log(
      archivos.length / 2,
      simular ? "parejas verificadas en local" : "parejas verificadas en el almacén privado",
    )
  },
  demo() {
    if (!datos.DEMO_CONTRASENA) {
      datos.DEMO_CONTRASENA = randomBytes(9).toString("base64url")
      appendFileSync(
        ARCHIVO,
        `\n# Contraseña de las cuentas de docs/DEMO.md\nDEMO_CONTRASENA=${datos.DEMO_CONTRASENA}\n`,
      )
    }
    ejecutar("node", ["apps/api/dist/demo/sembrar-demo.js", "--confirmar"], entornoDemo())
  },
  "limpiar-demo"() {
    ejecutar("node", ["apps/api/dist/demo/limpiar-demo.js", "--confirmar"], entornoDemo())
  },
  servicio: publicarServicio,
  "base-render": crearBaseEnRender,
}
if (!Object.hasOwn(ORDENES, orden ?? ""))
  throw new Error("Órdenes: " + Object.keys(ORDENES).join(", "))
await ORDENES[orden]()
