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
