import { prepararBusqueda } from "./busqueda.js"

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
