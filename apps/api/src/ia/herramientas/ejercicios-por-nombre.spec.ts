import { randomUUID } from "node:crypto"
import type { FilaDeCatalogo } from "@alpha-omega/shared"

import type { ContextoIa } from "../herramienta.js"
import {
  encontrarEnLista,
  nombresParecidos,
  ordenarPorParecido,
  resolverEjercicios,
  soloParecidos,
} from "./ejercicios-por-nombre.js"

const fila = (nombre: string, estado: FilaDeCatalogo["estado"] = "publicado"): FilaDeCatalogo => ({
  id: randomUUID(),
  nombre,
  grupoPrincipal: "pecho",
  gruposSecundarios: [],
  estado,
})
const PRESS = fila("Press de banca con barra")
const ANCHO = fila("Press de banca con agarre ancho con barra")
const RUMANO = fila("Peso muerto rumano con barra")
const EXTENSION = fila("Extensión de cuádriceps")
const VIEJO = fila("Press tras nuca", "retirado")

/** Responde como la API: por orden alfabético, y también a los nombres en inglés. */
function catalogo(respuestas: Record<string, FilaDeCatalogo[]>) {
  const rutas: string[] = []
  const contexto = {
    pedir: (_metodo: string, ruta: string) => {
      rutas.push(ruta)
      const { searchParams } = new URL(ruta, "http://api")
      const ejercicios = ruta.includes("frecuentes")
        ? [RUMANO]
        : searchParams.has("buscar")
          ? (respuestas[searchParams.get("buscar")!] ?? [])
          : [EXTENSION, RUMANO, ANCHO, PRESS]
      return Promise.resolve({ ejercicios, total: ejercicios.length })
    },
  } as unknown as ContextoIa
  return { contexto, rutas }
}

describe("Ejercicios por su nombre", () => {
  it("acepta el nombre sin tildes ni conectores y el plural, sin adivinar variantes", async () => {
    const { contexto } = catalogo({
      "press banca barra": [ANCHO, PRESS],
      "Press de banca": [ANCHO, PRESS],
      "press tras nuca": [VIEJO],
    })
    const resueltos = await resolverEjercicios(contexto, [
      "press banca barra",
      "Extensiones de cuádriceps",
      "Press de banca",
      "press tras nuca",
    ])
    expect(resueltos.get("press banca barra")).toEqual({
      ejercicio: { id: PRESS.id, nombre: PRESS.nombre },
    })
    expect(resueltos.get("Extensiones de cuádriceps")).toMatchObject({
      ejercicio: { id: EXTENSION.id },
    })
    expect(resueltos.get("Press de banca")).toEqual({
      fallo: expect.stringContaining(`Parecidos: «${PRESS.nombre}», «${ANCHO.nombre}»`),
    })
    expect(resueltos.get("press tras nuca")).toEqual({
      fallo: expect.stringContaining("está retirado"),
    })
  })

  it("propone lo que la API encuentra por el nombre en inglés, sin recorrer el catálogo", async () => {
    const { contexto, rutas } = catalogo({ "romanian deadlift": [RUMANO] })
    const resueltos = await resolverEjercicios(contexto, ["romanian deadlift"])
    expect(resueltos.get("romanian deadlift")).toEqual({
      fallo: expect.stringContaining(`«${RUMANO.nombre}»`),
    })
    expect(rutas).toHaveLength(2)
  })

  it("propone antes lo que ya hace el cliente", async () => {
    const { contexto } = catalogo({ "Press de banca": [ANCHO, PRESS] })
    const fallo = async (propios: string[]) =>
      (await resolverEjercicios(contexto, ["Press de banca"], propios)).get("Press de banca")
    expect(await fallo([ANCHO.id])).toEqual({
      fallo: expect.stringContaining(`Parecidos: «${ANCHO.nombre}», «${PRESS.nombre}»`),
    })
  })

  it("una errata encuentra lo que se quería decir", () => {
    const sentadilla = fila("Sentadilla con barra")
    const todos = [EXTENSION, RUMANO, sentadilla, ANCHO, PRESS]
    expect(soloParecidos("sentadila", todos)).toEqual([sentadilla])
    expect(nombresParecidos("press banka", [RUMANO, PRESS])).toBe(
      `${PRESS.nombre}, ${RUMANO.nombre}`,
    )
  })

  it("pone delante los habituales del entrenador", () => {
    const orden = (habituales: string[]) =>
      ordenarPorParecido("press banca", [ANCHO, PRESS], new Set(habituales)).map((o) => o.fila)
    expect(orden([])).toEqual([PRESS, ANCHO])
    expect(orden([ANCHO.id])).toEqual([ANCHO, PRESS])
  })

  it("en una lista corta basta con parte del nombre, si solo encaja uno", () => {
    expect(encontrarEnLista("rumano", [PRESS, RUMANO])).toBe(RUMANO)
    expect(encontrarEnLista("press", [PRESS, ANCHO])).toBeNull()
  })
})
