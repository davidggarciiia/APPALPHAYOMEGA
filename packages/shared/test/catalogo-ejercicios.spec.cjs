const assert = require("node:assert/strict")
const { test } = require("node:test")
const { BuscarEjerciciosSchema } = require("../dist")

test("catálogo conserva el filtro de participación y acepta el de grupo principal por separado", () => {
  const base = { estado: "publicado", limite: 30, desplazamiento: 0 }
  assert.deepEqual(BuscarEjerciciosSchema.parse({ grupo: "pecho" }), { ...base, grupo: "pecho" })
  assert.deepEqual(BuscarEjerciciosSchema.parse({ grupoPrincipal: "pecho" }), {
    ...base,
    grupoPrincipal: "pecho",
  })
  assert.equal(
    BuscarEjerciciosSchema.safeParse({ grupoPrincipal: "pecho", grupo: "espalda" }).success,
    false,
  )
  assert.equal(BuscarEjerciciosSchema.safeParse({ grupoPrincipal: "dorsales" }).success, false)
})

test("catálogo rechaza el carácter nulo antes de llegar al motor de búsqueda", () => {
  assert.equal(BuscarEjerciciosSchema.safeParse({ buscar: "press\0" }).success, false)
})
