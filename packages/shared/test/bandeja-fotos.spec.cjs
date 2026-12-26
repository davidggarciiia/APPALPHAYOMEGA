const { test } = require("node:test")
const assert = require("node:assert/strict")
const { BandejaFotosSchema, vistasPendientes } = require("../dist")

const fila = {
  clienteId: "00000000-0000-4000-8000-000000000001",
  nombre: "Ana",
  apellidos: null,
  recibidas: 1,
  pendientes: 2,
  fechaLimite: "2026-12-29",
  ultimaToma: "2026-12-27",
}

test("la bandeja de fotos solo admite identidad, cantidades y fechas", () => {
  const leer = (cambios) =>
    BandejaFotosSchema.safeParse({ clientes: [{ ...fila, ...cambios }] }).success
  assert.ok(leer({}))
  assert.ok(leer({ pendientes: 0, fechaLimite: null, ultimaToma: null }))
  for (const cambios of [
    { pendientes: -1 },
    { recibidas: 0.1 },
    { fechaLimite: "2026-02-29" },
    { email: "demo@example.test" },
    { url: "https://example.test" },
    { clave: "foto" },
    { medios: [] },
    { mensaje: "Solo en la ficha" },
    { clienteId: "" },
  ])
    assert.equal(leer(cambios), false)
})

test("una vista cuenta una sola vez y solo si se pidió y está disponible", () => {
  assert.deepEqual(
    vistasPendientes(
      ["frente", "perfilDerecho", "espalda"],
      [
        { vista: "frente", estado: "disponible" },
        { vista: "frente", estado: "disponible" },
        { vista: "perfilDerecho", estado: "pendiente" },
        { vista: "espalda", estado: "eliminando" },
        { vista: "perfilIzquierdo", estado: "disponible" },
        { vista: "espalda", estado: "eliminado" },
      ],
    ),
    ["perfilDerecho", "espalda"],
  )
})
