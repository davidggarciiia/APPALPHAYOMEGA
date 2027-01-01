import { prepararBusqueda } from "./busqueda.js"
import { idsPorPagina } from "./pagina-indice.js"

describe("Vocabulario del catálogo", () => {
  it("reúne sinónimos de material y siglas sin perder lo escrito", () => {
    const { terminos } = prepararBusqueda("  RDL   con DUMBBELLS ")
    expect(terminos[0]).toEqual(expect.arrayContaining(["rdl", "peso muerto rumano"]))
    expect(terminos[1]).toEqual(expect.arrayContaining(["dumbbells", "mancuerna"]))
    expect(terminos).toHaveLength(2)
  })
  it("omite conectores y repeticiones, normaliza tildes y conserva la eñe", () => {
    const { terminos } = prepararBusqueda("De PUÑO  JALÓn de jalo\u0301n con")
    expect(terminos).toEqual([["puño"], ["jalon"]])
    expect(prepararBusqueda("de").terminos).toEqual([["de"]])
  })
  it("reconoce nombres originales del conjunto MIT aunque cambie el orden", () => {
    const { equivalentes } = prepararBusqueda("press barbell bench")
    expect(equivalentes).toContain("press de banca con barra")
    expect(equivalentes).not.toContain("extensión de tríceps con barra")
    expect(new Set(equivalentes).size).toBe(equivalentes.length)
  })
  it("conserva términos propios y no convierte una búsqueda vacía de letras en todo el catálogo", () => {
    expect(prepararBusqueda("%").terminos).toEqual([["%"]])
    expect(prepararBusqueda("-").terminos).toEqual([["-"]])
    expect(prepararBusqueda("__proto__").terminos).toEqual([["__proto__"]])
    expect(prepararBusqueda("constructor").terminos).toEqual([["constructor"]])
  })
})

it("da prioridad al nombre original exacto sin tratar otras variantes como más importantes", () => {
  const { exactos, equivalentes } = prepararBusqueda("barbell bench press")
  expect(exactos).toEqual(["press de banca con barra"])
  expect(equivalentes.length).toBeGreaterThan(exactos.length)
})

it("interpreta flexiones y dominadas con espacio o guion y evita repetir consultas equivalentes", () => {
  expect(prepararBusqueda("PUSH UP").terminos[0]).toContain("flexiones")
  expect(prepararBusqueda("pull-ups").terminos[0]).toContain("dominada")
  expect(prepararBusqueda("db dumbbell mancuernas").terminos).toHaveLength(1)
})

describe("nombres alternativos de ejercicios de casa", () => {
  it.each([
    [" GATO   VACA ", "gato-vaca"],
    ["sentadilla sin peso", "sentadilla con peso corporal"],
    ["elevacion de cadera con banda elastica", "puente de glúteos con minibanda"],
    ["knee push up", "flexiones con rodillas apoyadas"],
    ["plancha baja", "plancha frontal sobre antebrazos"],
    ["escaladores frontales", "mountain climbers"],
    ["single leg extension", "extensión de cuádriceps unilateral en máquina"],
  ])("localiza %s sin repetir la ficha", (buscar, nombre) => {
    const { exactos, equivalentes } = prepararBusqueda(buscar)
    expect(exactos).toContain(nombre)
    expect(equivalentes.filter((n) => n === nombre)).toHaveLength(1)
  })

  it("distingue el material, la posición y la lateralidad de cada variante", () => {
    expect(prepararBusqueda("plancha baja").equivalentes).not.toContain("plancha RKC".toLowerCase())
    expect(prepararBusqueda("escaladores frontales").equivalentes).not.toContain(
      "mountain climber cruzado",
    )
    expect(prepararBusqueda("single leg extension").equivalentes).not.toContain(
      "extensión de cuádriceps en máquina",
    )
    expect(prepararBusqueda("sentadilla con banda").equivalentes).not.toContain(
      "sentadilla con peso corporal",
    )
  })

  it("busca los alias en las filas ya filtradas por estado y sin duplicar la página", async () => {
    expect(prepararBusqueda("Elevación de piernas colgado").equivalentes).toContain(
      "elevación de piernas rectas colgado",
    )
    const consulta = await idsPorPagina({
      buscar: "potty squat",
      estado: "publicado",
      limite: 10,
      desplazamiento: 0,
    })
    expect(consulta.values).toContain("sentadilla con peso corporal")
    expect(consulta.values).toContain("publicado")
    expect(consulta.values).not.toContain("retirado")
    expect(consulta.sql).toMatch(
      /FROM ejercicios e WHERE TRUE AND e\.estado = \?::"EstadoEjercicio"/,
    )
    expect(consulta.sql).toMatch(/FROM nombres WHERE .*OR nombre IN/)
  })
})
