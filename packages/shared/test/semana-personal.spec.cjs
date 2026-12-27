const assert = require("node:assert/strict")
const { test } = require("node:test")
const { SemanaPersonalSchema, ListadoSesionesSchema } = require("../dist")

const id = "550e8400-e29b-41d4-a716-446655440000"
const clienteId = "550e8400-e29b-41d4-a716-446655440001"
const agenda = {
  id,
  clienteId,
  fechaOriginal: "2026-12-21",
  fechaActual: "2026-12-21",
  estado: "abierta",
  revision: 0,
}
const sesion = { agenda, nombre: "Fuerza", enviadoEn: null }
const semana = { sesiones: [sesion], total: 1 }
const fecha = { inicio: null, actualizadoEn: "2026-12-21T11:00:00.000Z" }

test("una semana anterior es válida y se distingue de una semana sin inicios", () => {
  assert.equal(SemanaPersonalSchema.parse(semana).inicios, undefined)
  assert.deepEqual(SemanaPersonalSchema.parse({ ...semana, inicios: {} }).inicios, {})
  const personal = { ...semana, inicios: { [id]: fecha } }
  assert.deepEqual(SemanaPersonalSchema.parse(personal), personal)
  assert.equal(ListadoSesionesSchema.safeParse(personal).success, false)
})

test("las fechas de inicio solo pertenecen a sesiones pendientes, sin notas ni borradores", () => {
  for (const inicios of [
    { [clienteId]: fecha },
    { [id]: { ...fecha, notas: "privado" } },
    { [id]: { ...fecha, borrador: {} } },
    { [id]: { ...fecha, inicio: "hoy" } },
  ])
    assert.equal(SemanaPersonalSchema.safeParse({ ...semana, inicios }).success, false)
  const enviada = { ...sesion, enviadoEn: fecha.actualizadoEn }
  assert.equal(
    SemanaPersonalSchema.safeParse({ ...semana, sesiones: [enviada], inicios: { [id]: fecha } })
      .success,
    false,
  )
})
