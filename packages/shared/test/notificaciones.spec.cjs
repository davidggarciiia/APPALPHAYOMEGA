const test = require("node:test")
const assert = require("node:assert/strict")
const { randomUUID } = require("node:crypto")
const {
  ConsultaNotificacionesEntrenadorSchema,
  ContadorNotificacionesSchema,
  PaginaNotificacionesEntrenadorSchema,
} = require("../dist")

const id = randomUUID()
const avisoId = randomUUID()
const buzon = {
  id,
  nombre: "Ana López",
  entrenamiento: { novedades: [], total: 0, sinLeer: 0 },
  seguimiento: {
    avisos: [
      {
        id: avisoId,
        tipo: "fotosRecibidas",
        clienteId: id,
        autor: { id, nombre: "Ana López" },
        creadoEn: new Date().toISOString(),
        destino: { tipo: "solicitud", solicitudId: avisoId },
        vigente: true,
        leidoEn: null,
      },
    ],
    sinLeer: 1,
  },
}

test("el contador no admite datos personales y la consulta solo acepta un cursor UUID", () => {
  assert.deepEqual(ContadorNotificacionesSchema.parse({ sinLeer: 102 }), { sinLeer: 102 })
  for (const datos of [{ sinLeer: -1 }, { sinLeer: 0, nombre: "Ana" }]) {
    assert.equal(ContadorNotificacionesSchema.safeParse(datos).success, false)
  }
  for (const datos of [{ despues: "no" }, { clienteId: id }, { usuarioId: id }, { limite: 100 }]) {
    assert.equal(ConsultaNotificacionesEntrenadorSchema.safeParse(datos).success, false)
  }
})

test("cada buzón contiene solo sus propios avisos y el cursor identifica la última fila", () => {
  const admite = (clientes, siguiente = null) =>
    PaginaNotificacionesEntrenadorSchema.safeParse({ clientes, siguiente }).success
  assert.ok(admite([]))
  assert.ok(admite([buzon], id))
  assert.ok(!admite([buzon], randomUUID()))
  assert.ok(!admite([buzon, buzon]))
  assert.ok(!admite([{ ...buzon, id: randomUUID() }]))
  assert.ok(!admite([{ ...buzon, email: "ana@example.test" }]))
  assert.ok(!admite([{ ...buzon, seguimiento: { ...buzon.seguimiento, sinLeer: 0 } }]))
})
