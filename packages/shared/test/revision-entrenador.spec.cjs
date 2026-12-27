const { test } = require("node:test")
const assert = require("node:assert/strict")
const { LecturaRevisionSchema, RevisionEntrenadorSchema } = require("../dist")
const id = (n) => "10000000-0000-4000-8000-" + String(n).padStart(12, "0")
const fecha = "2026-10-19",
  enviadoEn = fecha + "T09:30:00.000Z"
const agenda = {
  id: id(1),
  clienteId: id(2),
  fechaOriginal: fecha,
  fechaActual: fecha,
  estado: "abierta",
  revision: 0,
}
const valores = { tipoMedicion: "repeticiones", pesoKg: 55, repeticiones: 8 }
const prescripcion = {
  nombre: "Torso",
  ejercicios: [
    {
      id: id(3),
      ejercicioId: id(4),
      nombre: "Press",
      indicaciones: null,
      series: [{ id: id(5), ...valores }],
    },
  ],
}
const sesion = {
  agenda,
  revisionPrescripcion: 0,
  nombreCliente: "Iris García",
  permiteAjuste: false,
  enviadoEn,
  revisadaEn: null,
}
const comentario = {
  id: id(7),
  sesionId: id(1),
  ejercicioPrescritoId: null,
  ejercicio: null,
  texto: "Revisado",
  autor: { id: id(2), nombre: "Iris", rol: "cliente" },
  creadoEn: enviadoEn,
}
const molestia = {
  id: id(8),
  sesionId: id(1),
  clienteId: id(2),
  ejercicioPrescritoId: null,
  ejercicio: null,
  serie: null,
  zona: "codo",
  intensidad: 1,
  sintomas: [],
  nivel: "verde",
  nota: null,
  creadaEn: enviadoEn,
  estado: "abierta",
  respuesta: null,
  atendidaEn: null,
}
const resultado = {
  sesionId: id(1),
  prescripcion,
  revisionPrescripcion: 0,
  enviadoEn,
  notas: null,
  series: [{ serieId: id(5), hecha: true, valores: { ...valores, rir: 0 } }],
}
const marcas = [
  { fecha, pesoKg: 55, repeticiones: 8, rir: 0 },
  { fecha: "2026-10-12", pesoKg: 50, repeticiones: 8, rir: 5 },
]
const comparacion = {
  sesionId: id(1),
  revisionPrescripcion: 0,
  ejercicios: [{ ejercicioId: id(4), serieId: id(5), estado: "Progresa", marcas }],
}
const completa = {
  vista: "enviada",
  sesion,
  resultado,
  comparacion,
  comentarios: [comentario],
  molestias: [molestia],
}

test("la revisión contiene una sola pauta y admite el formato de los servidores anteriores", () => {
  assert.deepEqual(RevisionEntrenadorSchema.parse(completa), completa)
  const anterior = { ...sesion, prescripcion }
  assert.deepEqual(LecturaRevisionSchema.parse(anterior), anterior)
  const pendiente = { ...sesion, enviadoEn: null, permiteAjuste: true }
  const casos = [
    { vista: "pendiente", sesion: { ...pendiente, prescripcion } },
    { vista: "vigente", sesion: pendiente },
  ]
  for (const v of casos) assert.deepEqual(RevisionEntrenadorSchema.parse(v), v)
  for (const extra of [{ borrador: null }, { revisionBorrador: 1 }, { resultado }]) {
    assert.equal(LecturaRevisionSchema.safeParse({ ...anterior, ...extra }).success, false)
    for (const v of casos)
      assert.equal(RevisionEntrenadorSchema.safeParse({ ...v, ...extra }).success, false)
  }
})
test("la sesión, las molestias, las marcas y los comentarios pertenecen a la misma revisión", () => {
  for (const cambio of [
    { sesion: { ...sesion, prescripcion } },
    { sesion: { ...sesion, enviadoEn: null } },
    { sesion: { ...sesion, permiteAjuste: true } },
    { resultado: { ...resultado, revisionPrescripcion: 1 } },
    { resultado: { ...resultado, sesionId: id(12) } },
    { resultado: { ...resultado, enviadoEn: fecha + "T09:31:00.000Z" } },
    { comparacion: { ...comparacion, revisionPrescripcion: 2 } },
    { comparacion: { ...comparacion, sesionId: id(12) } },
    {
      comparacion: {
        ...comparacion,
        ejercicios: [{ ...comparacion.ejercicios[0], serieId: id(12) }],
      },
    },
    { comentarios: [{ ...comentario, sesionId: id(12) }] },
    { molestias: [{ ...molestia, sesionId: id(12) }] },
    { molestias: [{ ...molestia, clienteId: id(12) }] },
    { borrador: {} },
  ])
    assert.equal(LecturaRevisionSchema.safeParse({ ...completa, ...cambio }).success, false)
})
