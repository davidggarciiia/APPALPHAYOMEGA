// Reúne los 1.383 ejercicios del catálogo en build/animaciones-3d/catalogo.json, en orden estable.
import { createHash } from "node:crypto"
import { createRequire } from "node:module"
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import path from "node:path"

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const req = createRequire(import.meta.url)
const lista = ["inicial", "ampliado", "dataset"].flatMap((n) => Object.values(req(path.join(raiz, `apps/api/dist/catalogo-ejercicios/catalogo-${n}.js`))).find(Array.isArray))
/** La misma clave que usa la aplicación para localizar el tutorial. */
export const clave = (n) => createHash("sha256").update(n.normalize("NFC").trim().toLowerCase()).digest("hex").slice(0, 24)
const datos = lista.map((e, i) => ({ i, clave: clave(e.nombre), nombre: e.nombre, en: e.origen?.nombre ?? null, grupo: e.grupoPrincipal, sec: e.gruposSecundarios, pasos: e.pasos, evita: e.evita ?? null }))
// Las tablas de movimientos van por posición: si el catálogo cambia de orden, hay que enterarse.
const firma = createHash("sha256").update(datos.map((d) => d.nombre).join("\n")).digest("hex").slice(0, 16)
const lock = path.join(raiz, "tools/animaciones-3d/catalogo.firma")
if (existsSync(lock) && readFileSync(lock, "utf8").trim() !== firma) throw new Error("El catálogo ha cambiado de orden o de nombres: revisa las tablas de src/ antes de actualizar catalogo.firma")
writeFileSync(lock, firma + "\n")
const dir = path.join(raiz, "build/animaciones-3d")
mkdirSync(dir, { recursive: true })
writeFileSync(path.join(dir, "catalogo.json"), JSON.stringify(datos))
console.log(datos.length, "ejercicios,", new Set(datos.map((d) => d.clave)).size, "claves distintas, firma", firma)
