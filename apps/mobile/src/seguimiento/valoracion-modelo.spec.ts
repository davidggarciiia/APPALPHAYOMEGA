import {
  crearPruebaEstandar,
  protocoloInicial,
  DocumentoValoracionSchema,
  type DefinicionCorporal,
  type DocumentoValoracion,
  type ValoracionProfesional,
} from "@alpha-omega/shared"

import { CAMPO_PRUEBA_VACIO, cambioDe, edicionDe, resultadoPrueba } from "./valoracion-modelo"

// Definiciones y valores sintéticos.
const peso: DefinicionCorporal = {
  id: "40000000-0000-4000-8000-000000000001",
  version: 1,
  bloque: "medidas",
  magnitud: "peso",
  nombre: "Peso",
  unidad: "kg",
  zona: null,
  lateralidad: null,
  instrumento: null,
  protocolo: null,
  activa: true,
}
const pliegue: DefinicionCorporal = {
  ...peso,
  id: "40000000-0000-4000-8000-000000000002",
  bloque: "pliegues",
  magnitud: "pliegue",
  nombre: "Punto A",
  unidad: "mm",
}
const cooper = crearPruebaEstandar("cooper", "40000000-0000-4000-8000-000000000003")

function visita(documento: Partial<DocumentoValoracion> = {}): ValoracionProfesional {
  return {
    id: "20000000-0000-4000-8000-000000000000",
    clienteId: "10000000-0000-4000-8000-000000000000",
    tipo: "inicial",
    anteriorId: null,
    estado: "borrador",
    creadaEn: "2026-09-24T08:00:00.000Z",
    publicacion: null,
    documentoVigente: null,
    borrador: {
      id: "50000000-0000-4000-8000-000000000000",
      revision: 4,
      fechaToma: "2026-09-24",
      corrigePublicacionId: null,
      creadoEn: "2026-09-24T08:00:00.000Z",
      actualizadoEn: "2026-09-24T08:00:00.000Z",
      documento: {
        definiciones: { corporales: [peso, pliegue], pruebas: [cooper] },
        bloques: ["medidas", "pliegues", "pruebas"],
        corporales: [
          { definicionId: peso.id, estado: "registrado", valor: 80.5 },
          { definicionId: pliegue.id, estado: "pendiente", lecturas: [12.2, 12.6] },
        ],
        pruebas: [{ definicionId: cooper.id, estado: "pendiente" }],
        grasaPorPliegues: null,
        destacados: [],
        conclusion: null,
        notasInternas: "Nota sintética",
        ...documento,
      },
    },
  }
}

it("ida y vuelta sin cambios devuelve el mismo documento", () => {
  const v = visita()
  const cambio = cambioDe(v, edicionDe(v))
  expect(cambio).toEqual({
    borradorId: v.borrador!.id,
    revision: 4,
    fechaToma: "2026-09-24",
    contenido: {
      bloques: ["medidas", "pliegues", "pruebas"],
      corporales: v.borrador!.documento.corporales,
      pruebas: v.borrador!.documento.pruebas,
      grasaPorPliegues: null,
      destacados: [],
      conclusion: null,
      notasInternas: "Nota sintética",
    },
  })
  expect(edicionDe(v).corporales[pliegue.id]?.lecturas).toEqual(["12,2", "12,6"])
})

it("adopta el valor del pliegue con coma decimal sin perder las lecturas", () => {
  const v = visita()
  const edicion = edicionDe(v)
  edicion.corporales[pliegue.id] = { ...edicion.corporales[pliegue.id]!, texto: "12,4" }
  const cambio = cambioDe(v, edicion)
  expect("contenido" in cambio && cambio.contenido.corporales[1]).toEqual({
    definicionId: pliegue.id,
    estado: "registrado",
    valor: 12.4,
    lecturas: [12.2, 12.6],
  })
})

it("no realizado guarda su motivo y un texto vacío queda pendiente, no a cero", () => {
  const v = visita()
  const edicion = edicionDe(v)
  edicion.corporales[peso.id] = { ...edicion.corporales[peso.id]!, texto: "" }
  edicion.corporales[pliegue.id] = {
    texto: "",
    noRealizado: true,
    motivo: "Motivo sintético",
    lecturas: [],
  }
  const cambio = cambioDe(v, edicion)
  expect("contenido" in cambio && cambio.contenido.corporales).toEqual([
    { definicionId: peso.id, estado: "pendiente" },
    { definicionId: pliegue.id, estado: "noRealizado", motivo: "Motivo sintético" },
  ])
})

it("valida con los mismos límites que el servidor", () => {
  const v = visita()
  const con = (texto: string) => {
    const edicion = edicionDe(v)
    edicion.corporales[peso.id] = { ...edicion.corporales[peso.id]!, texto }
    return cambioDe(v, edicion)
  }
  expect(con("0")).toEqual({ error: "Peso: escribe un valor entre 30 y 400 kg." })
  expect(con("80,5x")).toEqual({ error: "Peso: escribe un número, por ejemplo 12,5." })
  expect("contenido" in con("79,95")).toBe(true)
  const lectura = edicionDe(v)
  lectura.corporales[pliegue.id] = { ...lectura.corporales[pliegue.id]!, lecturas: ["0"] }
  expect(cambioDe(v, lectura)).toEqual({
    error: "Punto A: cada lectura mayor que 0 y hasta 100 mm.",
  })
})

it("Cooper se guarda sin frecuencia cardiaca y exige las métricas obligatorias", () => {
  const v = visita()
  const edicion = edicionDe(v)
  edicion.pruebas[cooper.id] = {
    ...CAMPO_PRUEBA_VACIO,
    estado: "registrado",
    valores: { distancia: "2400", duracion: "" },
  }
  expect(cambioDe(v, edicion)).toEqual({ error: "Cooper: falta duración." })
  edicion.pruebas[cooper.id] = {
    ...CAMPO_PRUEBA_VACIO,
    estado: "registrado",
    valores: { distancia: "2400", duracion: "720" },
  }
  expect(cambioDe(v, edicion)).toEqual({
    error: "Cooper: indica si se completó el protocolo.",
  })
  edicion.pruebas[cooper.id] = {
    ...CAMPO_PRUEBA_VACIO,
    estado: "registrado",
    valores: { distancia: "2400", duracion: "720", fcMedia: "" },
    protocoloCompleto: false,
    fecha: "2026-09-25",
    notas: "Nota visible",
  }
  const cambio = cambioDe(v, edicion)
  expect("contenido" in cambio && cambio.contenido.pruebas).toEqual([
    {
      definicionId: cooper.id,
      estado: "registrado",
      valores: { distancia: 2400, duracion: 720 },
      protocoloCompleto: false,
      fecha: "2026-09-25",
      notas: "Nota visible",
    },
  ])
})

it("el porcentaje por pliegues necesita valor, método y fecha", () => {
  const v = visita()
  const edicion = edicionDe(v)
  edicion.grasa = { texto: "18,5", metodo: "", fecha: "2026-09-24" }
  expect(cambioDe(v, edicion)).toEqual({
    error: "Grasa por pliegues: indica el método con el que la calculaste.",
  })
  edicion.grasa = { texto: "18,5", metodo: "Método del entrenador", fecha: "2026-09-24" }
  const cambio = cambioDe(v, edicion)
  expect("contenido" in cambio && cambio.contenido.grasaPorPliegues).toEqual({
    valorPct: 18.5,
    metodo: "Método del entrenador",
    fecha: "2026-09-24",
  })
})

it("rechaza fechas inexistentes y evita redondear lecturas de pliegue sin avisar", () => {
  const v = visita()
  const e = edicionDe(v)
  expect(cambioDe(v, { ...e, fechaToma: "2026-02-29" })).toEqual({
    error: "Escribe la fecha de toma como AAAA-MM-DD.",
  })
  e.corporales[pliegue.id]!.lecturas = ["11,105"]
  expect(cambioDe(v, e)).toEqual({ error: expect.stringMatching(/dos decimales/) })
})

describe("Guardado progresivo del protocolo inicial", () => {
  let serie = 10
  const { pruebas } = protocoloInicial(
    () => `50000000-0000-4000-8000-${String(++serie).padStart(12, "0")}`,
  )
  const carrera = pruebas.find((d) => d.tipo === "cooper")!
  const movilidad = pruebas.find((d) => d.observacional)!
  const completa = { ...CAMPO_PRUEBA_VACIO, estado: "registrado" as const, protocoloCompleto: true }

  it("admite solo una observación y guarda las otras once pendientes sin publicar datos numéricos", () => {
    const v = visita({
      definiciones: { corporales: [peso, pliegue], pruebas },
      pruebas: pruebas.map((d) => ({ definicionId: d.id, estado: "pendiente" })),
    })
    const edicion = edicionDe(v)
    edicion.pruebas[movilidad.id] = { ...completa, notas: "   " }
    expect(cambioDe(v, edicion)).toEqual({ error: expect.stringMatching(/observación/) })
    edicion.pruebas[movilidad.id] = {
      ...completa,
      notas: "  Mantiene los talones apoyados.  ",
      fecha: "2026-09-17",
    }
    const cambio = cambioDe(v, edicion)
    if ("error" in cambio) throw Error(cambio.error)
    const guardado = DocumentoValoracionSchema.parse({
      ...v.borrador!.documento,
      ...cambio.contenido,
    })
    expect(guardado.pruebas.filter((r) => r.estado === "pendiente")).toHaveLength(11)
    expect(guardado.pruebas.find((r) => r.estado === "registrado")).toEqual({
      definicionId: movilidad.id,
      estado: "registrado",
      valores: {},
      notas: "Mantiene los talones apoyados.",
      fecha: "2026-09-17",
      protocoloCompleto: true,
    })
  })

  it("conserva centésimas de metro y de segundo al guardar y volver a abrir Cooper", () => {
    const v = visita({
      definiciones: { corporales: [peso, pliegue], pruebas: [carrera] },
      pruebas: [{ definicionId: carrera.id, estado: "pendiente" }],
    })
    const edicion = edicionDe(v)
    const valores = {
      distancia: "2,40153",
      duracion: "12:00,01",
      fcMedia: "152",
      fcMaxima: "181",
      ritmoMedio: "1:08,04",
    }
    edicion.pruebas[carrera.id] = { ...completa, valores }
    const cambio = cambioDe(v, edicion)
    if ("error" in cambio) throw Error(cambio.error)
    const documento = DocumentoValoracionSchema.parse({
      ...v.borrador!.documento,
      ...cambio.contenido,
    })
    expect(documento.pruebas[0]).toMatchObject({
      valores: {
        distancia: 2401.53,
        duracion: 720.01,
        fcMedia: 152,
        fcMaxima: 181,
        ritmoMedio: 68.04,
      },
    })
    const borrador = visita(documento)
    expect(edicionDe(borrador).pruebas[carrera.id]?.valores).toEqual(valores)
    expect(cambioDe(borrador, edicionDe(borrador))).toEqual(cambio)
  })

  it.each<[string, string]>([
    ["distancia", "2,123456"],
    ["distancia", "20,01"],
    ["duracion", "12:60"],
    ["duracion", "121:00"],
    ["ritmoMedio", "5.1"],
    ["fcMedia", "140,5"],
  ])("rechaza métricas incorrectas de Cooper (%s = %s)", (clave, valor) => {
    expect(
      resultadoPrueba(carrera, {
        ...completa,
        valores: { distancia: "2,5", duracion: "12:00", [clave]: valor },
      }),
    ).toHaveProperty("error")
  })
})
