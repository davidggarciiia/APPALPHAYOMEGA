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

test("la vista previa conserva el total pendiente aunque sea anterior al aviso más reciente", () => {
  const { PaginaResumenAvisosSchema } = require("../dist")
  const admite = (datos, siguiente = null) =>
    PaginaResumenAvisosSchema.safeParse({ resumen: true, clientes: datos, siguiente }).success
  const primera = { ...buzon, seguimiento: { ...buzon.seguimiento, total: 4, sinLeer: 2 } }
  assert.ok(admite([primera], id))
  assert.ok(admite([]))
  assert.ok(!admite([primera], randomUUID()))
  assert.ok(!admite([primera, primera]))
  assert.ok(!admite([{ ...primera, id: randomUUID() }]))
  assert.ok(!admite([buzon]))
  const cambia = (s) => admite([{ ...primera, seguimiento: { ...primera.seguimiento, ...s } }])
  assert.ok(!cambia({ total: 51 }))
  assert.ok(!cambia({ sinLeer: 5 }))
  assert.ok(!cambia({ sinLeer: 0 }))
  assert.ok(!cambia({ avisos: [] }))
  assert.ok(!cambia({ avisos: [...buzon.seguimiento.avisos, ...buzon.seguimiento.avisos] }))
  assert.ok(
    !cambia({
      avisos: [{ ...buzon.seguimiento.avisos[0], autor: { id: randomUUID(), nombre: "Otro" } }],
    }),
  )
  assert.ok(!cambia({ avisos: [{ ...buzon.seguimiento.avisos[0], vigente: false }], sinLeer: 4 }))
  const aviso = {
    id: randomUUID(),
    clienteId: id,
    sesionId: randomUUID(),
    autor: { id, nombre: "Ana López", rol: "cliente" },
    sesionNombre: "Fuerza",
    tipo: "comentario",
    creadaEn: new Date().toISOString(),
    leidaEn: null,
  }
  const actividad = (v, total = 2, sinLeer = 1) =>
    admite([{ ...primera, entrenamiento: { total, sinLeer, novedades: v } }])
  assert.ok(actividad([aviso]))
  assert.ok(!actividad([]))
  assert.ok(!actividad([aviso], 2, 0))
  assert.ok(!actividad([{ ...aviso, tipo: "sesion_revisada" }]))
  assert.ok(!actividad([{ ...aviso, clienteId: randomUUID() }]))
  assert.ok(!actividad([aviso, aviso]))
})

test("marcar la bandeja exige un resumen explícito, acotado y sin clientes repetidos", () => {
  const { MarcarBandejaSchema } = require("../dist")
  const grupo = { id, entrenamiento: { ultimaId: randomUUID(), total: 25 }, fotos: null }
  const acepta = (clientes) => MarcarBandejaSchema.safeParse({ clientes }).success
  assert.ok(acepta([grupo]))
  assert.ok(acepta([{ ...grupo, fotos: { ultimaId: avisoId, total: 50 } }]))
  assert.ok(!acepta([{ ...grupo, fotos: { ultimaId: avisoId, total: 51 } }]))
  assert.ok(!acepta([{ ...grupo, entrenamiento: null }]))
  assert.ok(!acepta([{ ...grupo, usuarioId: id }]))
  assert.ok(!acepta([{ ...grupo, entrenamiento: { total: 0, ultimaId: randomUUID() } }]))
  assert.ok(!acepta([{ ...grupo, fotos: { ultimaId: "ajena", total: 5 } }]))
  assert.ok(!acepta([grupo, grupo]))
  assert.ok(!acepta([]))
  const cien = Array.from({ length: 100 }, () => ({ ...grupo, id: randomUUID() }))
  assert.ok(acepta(cien))
  assert.ok(!acepta([...cien, grupo]))
})
