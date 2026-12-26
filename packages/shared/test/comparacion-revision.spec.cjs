const assert = require("node:assert/strict")
const { test } = require("node:test")
const { comparacionDeRevision, ComparacionRevisionSchema } = require("../dist")

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0")
function entrada(n, pesos, fecha = "2026-10-19") {
  return {
    agenda: { fechaActual: fecha },
    resultado: {
      sesionId: id(n),
      revisionPrescripcion: 3,
      enviadoEn: "2026-10-19T10:00:00.000Z",
      notas: "privado",
      prescripcion: {
        ejercicios: pesos.map((_, i) => ({
          ejercicioId: id(90),
          seccion: i === 0 ? "calentamiento" : "principal",
          series: [{ id: id(n * 100 + i) }],
        })),
      },
      series: pesos.map((pesoKg, i) =>
        pesoKg === null
          ? { serieId: id(n * 100 + i), hecha: false, omitida: true }
          : {
              serieId: id(n * 100 + i),
              hecha: true,
              valores: {
                tipoMedicion: "repeticiones",
                pesoKg,
                repeticiones: 8,
                rir: i === 2 ? 0 : 5,
              },
            },
      ),
    },
  }
}

test("revisión por fecha, con empate, calentamiento y dos apariciones del mismo ejercicio", () => {
  const datos = [
    entrada(1, [150, 50]),
    entrada(4, [150, 90]),
    entrada(3, [150, 40, 60]),
    entrada(2, [150, 55]),
    entrada(5, [150, 97], "2026-10-20"),
  ]
  const comparacion = ComparacionRevisionSchema.parse(comparacionDeRevision(id(3), datos))
  assert.equal(comparacion.ejercicios.length, 1)
  const [fila] = comparacion.ejercicios
  assert.equal(fila.serieId, id(302))
  assert.equal(fila.estado, "Progresa")
  assert.deepEqual(
    fila.marcas.map((m) => [m.pesoKg, m.rir]),
    [
      [60, 0],
      [55, 5],
      [50, 5],
    ],
  )
  assert(!JSON.stringify(comparacion).includes("privado"))
  assert.equal(comparacionDeRevision(id(20), datos), null)
})

test("una sesión sin carga válida interrumpe la comparación sin saltar al siguiente registro", () => {
  const datos = [
    entrada(4, [150, 80]),
    entrada(3, [190, null]),
    entrada(2, [150, 60]),
    entrada(1, [140, 60]),
  ]
  assert.deepEqual(comparacionDeRevision(id(4), datos).ejercicios, [])
  assert.deepEqual(comparacionDeRevision(id(3), datos).ejercicios, [])
  const [fila] = comparacionDeRevision(id(2), datos).ejercicios
  assert.equal(fila.estado, null)
  assert.equal(fila.marcas.length, 2)
})

test("la comparación valida la escala de RIR y descarta documentos extra", () => {
  const respuesta = comparacionDeRevision(id(2), [entrada(2, [90, 60]), entrada(1, [90, 40])])
  assert.equal(
    ComparacionRevisionSchema.safeParse({ ...respuesta, notas: "privadas" }).success,
    false,
  )
  respuesta.ejercicios[0].marcas[0].rir = 6
  assert.equal(ComparacionRevisionSchema.safeParse(respuesta).success, false)
})

test("el esfuerzo final sigue a su ejercicio sin confundirse con el de la serie más pesada", () => {
  const actual = entrada(2, [120, 60])
  const ejercicio = actual.resultado.prescripcion.ejercicios[1]
  ejercicio.modoRir = "alFinalizarEjercicio"
  ejercicio.series.push({ id: id(210) })
  actual.resultado.series[1].valores.rir = null
  actual.resultado.series.push({
    serieId: id(210),
    hecha: true,
    valores: { tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 12, rir: 0 },
  })
  const datos = [actual, entrada(1, [130, 45])]
  const [fila] = ComparacionRevisionSchema.parse(comparacionDeRevision(id(2), datos)).ejercicios
  assert.deepEqual(fila.marcas[0], {
    fecha: "2026-10-19",
    pesoKg: 60,
    repeticiones: 8,
    rir: null,
    rirFinal: 0,
  })
  assert.equal(fila.marcas[1].rir, 5)
  assert.equal(fila.marcas[1].rirFinal, undefined)
  const otraAparicion = entrada(3, [100, 80]).resultado
  actual.resultado.prescripcion.ejercicios.push(otraAparicion.prescripcion.ejercicios[1])
  actual.resultado.series.push(otraAparicion.series[1])
  const [mejor] = comparacionDeRevision(id(2), datos).ejercicios
  assert.equal(mejor.marcas[0].rirFinal, undefined)
  assert.equal(mejor.marcas[0].rir, 5)
})
