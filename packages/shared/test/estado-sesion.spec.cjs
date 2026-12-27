const assert = require("node:assert/strict")
const { test } = require("node:test")
const { EstadoSesionClienteSchema, LecturaEstadoClienteSchema } = require("../dist")

const estado = {
  revisionPrescripcion: 3,
  revisionAgenda: 1,
  revisionBorrador: 12,
  permiteAjuste: false,
  enviadoEn: null,
  revisadaEn: null,
}
test("el estado se limita a versiones, permiso de ajuste y cambios de fase", () => {
  assert.deepEqual(LecturaEstadoClienteSchema.parse(estado), estado)
  for (const extra of [
    { revisionAgenda: -1 },
    { revisionBorrador: 0.1 },
    { revisionPrescripcion: "2" },
    { enviadoEn: "lunes" },
    { revisadaEn: 5 },
    { permiteAjuste: null },
    { borrador: null },
    { resultado: {} },
    { notas: "privadas" },
  ])
    assert.equal(EstadoSesionClienteSchema.safeParse({ ...estado, ...extra }).success, false)
})

test("una confirmación contiene solo la versión, la operación, la sesión y la hora", () => {
  const { ConfirmacionBorradorSchema, RespuestaBorradorSchema } = require("../dist")
  const acuse = {
    sesionId: "10000000-0000-4000-8000-000000000001",
    operacionId: "10000000-0000-4000-8000-000000000002",
    actualizadoEn: "2026-10-28T10:00:00.000Z",
    revision: 13,
    revisionPrescripcion: 3,
  }
  const anterior = {
    actualizadoEn: acuse.actualizadoEn,
    revision: 13,
    revisionPrescripcion: 3,
    registro: { notas: null, series: [] },
  }
  assert.deepEqual(RespuestaBorradorSchema.parse(acuse), acuse)
  assert.deepEqual(RespuestaBorradorSchema.parse(anterior), anterior)
  assert.equal(ConfirmacionBorradorSchema.safeParse(anterior).success, false)
  for (const cambio of [
    { operacionId: undefined },
    { sesionId: "otra" },
    { revisionPrescripcion: -1 },
    { revision: 1.5 },
    { actualizadoEn: null },
    { registro: anterior.registro },
    { notas: "privadas" },
  ])
    assert.equal(RespuestaBorradorSchema.safeParse({ ...acuse, ...cambio }).success, false)
})
