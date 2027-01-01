import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import {
  archivosRevisados,
  instalarMovimientos,
  partesDelArchivo,
  publicarMovimientos,
} from "./movimientos.mjs"

const hash = (s) => createHash("sha256").update(s).digest("hex")
const nombre = "Prueba"
const clave = hash("prueba").slice(0, 24)
const entrada = { nombre, clave, mp4: hash("pelicula"), jpg: hash("imagen") }
const archivos = archivosRevisados([entrada])
async function temporal(t) {
  const base = resolve(tmpdir(), "ao-movimientos-")
  const raiz = await mkdtemp(base)
  t.after(async () => {
    if (!resolve(raiz).startsWith(base) || resolve(raiz) === base) throw Error()
    await rm(raiz, { recursive: true })
  })
  await writeFile(join(raiz, clave + ".mp4"), "pelicula")
  await writeFile(join(raiz, clave + ".jpg"), "imagen")
  return raiz
}
function simular() {
  const datos = new Map()
  const subidas = []
  return {
    datos,
    subidas,
    async send({ input: { Key, Body } }) {
      if (Body) {
        subidas.push(Key)
        datos.set(Key, Body)
        return {}
      }
      if (!datos.has(Key)) throw Object.assign(Error(), { name: "NoSuchKey" })
      return { Body: { transformToByteArray: async () => datos.get(Key) } }
    },
  }
}
test("el tar solo contiene las partes ordenadas incluso con más de una página", async () => {
  const cliente = {
    send: async ({ input }) =>
      input.ContinuationToken
        ? { Contents: [{ Key: "parte-000" }] }
        : {
            Contents: [{ Key: "tutoriales/otro" }, { Key: "parte-001" }, { Key: "parte-001.jpg" }],
            IsTruncated: true,
            NextContinuationToken: "p2",
          },
  }
  assert.deepEqual(await partesDelArchivo(cliente, "base"), ["parte-000", "parte-001"])
  await assert.rejects(
    partesDelArchivo({ send: async () => ({ Contents: [{ Key: "parte-001" }] }) }, "base"),
    /Faltan/,
  )
})
test("impide claves de otras fichas, rutas, duplicados y parejas incompletas", () => {
  for (const datos of [
    [entrada, entrada],
    [{ ...entrada, clave: "../archivo" }],
    [{ ...entrada, nombre: "Distinto" }],
    [{ ...entrada, jpg: "" }],
  ])
    assert.throws(() => archivosRevisados(datos))
})
test("subir dos veces conserva los objetos y reinstalar comprueba las dos huellas", async (t) => {
  const raiz = await temporal(t)
  const cliente = simular()
  await publicarMovimientos(cliente, "base", raiz, archivos, { simular: true })
  assert.equal(cliente.subidas.length, 0)
  for (let i = 0; i < 2; i++) {
    await publicarMovimientos(cliente, "base", raiz, archivos)
    await instalarMovimientos(cliente, "base", raiz, archivos)
  }
  assert.equal(cliente.subidas.length, 2)
  const video = join(raiz, "tutoriales", "movimiento", archivos[0].nombre)
  assert.equal(await readFile(video, "utf8"), "pelicula")
  await writeFile(video, "no sustituir")
  await assert.rejects(instalarMovimientos(cliente, "base", raiz, archivos), /no coincide/)
  assert.equal(await readFile(video, "utf8"), "no sustituir")
})
test("un archivo manipulado en local detiene el lote antes de escribir", async (t) => {
  const raiz = await temporal(t)
  const cliente = simular()
  await writeFile(join(raiz, clave + ".jpg"), "distinto")
  await assert.rejects(publicarMovimientos(cliente, "base", raiz, archivos), /no coincide/)
  assert.deepEqual(cliente.subidas, [])
})
test("una lectura alterada del almacén impide la publicación", async (t) => {
  const raiz = await temporal(t)
  const cliente = simular()
  await publicarMovimientos(cliente, "base", raiz, archivos)
  cliente.datos.set(archivos[0].Key, "otro")
  await assert.rejects(instalarMovimientos(cliente, "base", raiz, archivos), /no coincide/)
})
