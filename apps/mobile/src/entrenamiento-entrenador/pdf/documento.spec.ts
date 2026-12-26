import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { PDFDocument } from "pdf-lib"
import type { EjercicioEnRutina } from "@alpha-omega/shared"
import { generarPdf } from "./documento"
import { camposDeRegistro } from "./registro"
import { comoHacerlo, distribuir } from "./guia"
import { elegirFoto, fotoDeActividad } from "./seleccion-fotos"
import { filaDeEjercicio, type RutinaPdf } from "./modelo"

const ejercicio: EjercicioEnRutina = {
  id: "ejercicio",
  ejercicioId: "catalogo",
  indicaciones: "Aumenta la carga si mantienes la técnica.",
  seccion: "principal",
  series: [
    { id: "a", tipoMedicion: "repeticiones", repeticiones: 8, repeticionesMax: 10, pesoKg: 12.5 },
    { id: "b", tipoMedicion: "tiempo", segundos: 30, pesoKg: null },
    { id: "c", tipoMedicion: "distancia", metros: 20, pesoKg: 14 },
  ],
  rir: { min: 1, max: 2 },
  descanso: "60 s",
  subidaKg: 1.25,
  alternativas: ["Con banda"],
}
const nombres = { catalogo: "Ejercicio con <peso> & control" }

it("en papel conserva las unidades y reserva un solo campo para el RIR final", () => {
  expect(camposDeRegistro({ ...ejercicio, modoRir: "alFinalizarEjercicio" })).toEqual([
    { unidad: "rep", rir: null },
    { unidad: "s", rir: null },
    { unidad: "m", rir: "final" },
  ])
  expect(camposDeRegistro(ejercicio).map((s) => s.rir)).toEqual(["serie", "serie", "serie"])
  expect(camposDeRegistro({ ...ejercicio, modoRir: "desactivado" }).map((s) => s.rir)).toEqual([
    null,
    null,
    null,
  ])
})

it("distribuye las fichas para evitar páginas huérfanas y admite instrucciones muy largas", () => {
  expect(distribuir([130, 130, 130, 130], 420).map((t) => t.cantidad)).toEqual([2, 2])
  expect(distribuir([120, 800, 150], 420).map((t) => t.cantidad)).toEqual([1, 1, 1])
})

it("alterna las aperturas por día aunque haya varias páginas de técnica", () => {
  expect(elegirFoto("Bomberos", ["bomberos-1"], { dia: 1 })).toBe("bomberos-2")
  expect(elegirFoto("Bomberos", ["banca", "martillo"], { dia: 2 })).toBe("bomberos-1")
  expect(elegirFoto("Policía", ["policia-1"], { dia: 3 })).toBe("policia-2")
  expect(elegirFoto("Policía", ["policia-2"], { ejercicios: ["Bicicleta estática"] })).toBe(
    "bicicleta",
  )
  expect(
    elegirFoto("Bomberos", ["banca"], { ejercicios: ["Press de banca", "Plancha de antebrazos"] }),
  ).toBe("plancha")
})

it.each([
  ["Press de banca con barra", "banca"],
  ["Sentadilla con barra", "sentadilla"],
  ["Press militar", "press-militar"],
  ["Press de banca con agarre cerrado con barra", "banca-cerrado"],
  ["Remo al mentón con mancuernas", "remo-menton"],
  ["Remo sentado en polea baja", "remo-polea"],
  ["K-1", "boxeo"],
  ["Caminar en cinta inclinada", "andar-cinta"],
  ["Correr en cinta", "cinta"],
  ["Band pull apart", "banda"],
  ["Plancha lateral estática", "plancha-lateral"],
])("reconoce el movimiento de %s", (nombre, id) => {
  expect(fotoDeActividad(nombre!)).toBe(id)
})

it.each([
  "Press de banca con banda",
  "Curl femoral",
  "Bicicleta en el aire",
  "Remo al mentón",
  "Sentadilla con barra en multipower",
  "Press militar sentado en máquina",
  "Remo en máquina",
])("no confunde %s con otro movimiento", (nombre) => {
  expect(fotoDeActividad(nombre)).toBeUndefined()
})

it("conserva los objetivos y kilos de cada serie cuando son distintos", () => {
  const { celdas, notas } = filaDeEjercicio(ejercicio, nombres)
  expect(celdas).toEqual([nombres.catalogo, "3 series", "1–2", "60 s", "Ver detalle", "+1,25 kg"])
  expect(notas).toEqual([
    "1. 8–10 rep · 12,5 kg   /   2. 30 s   /   3. 20 m · 14 kg",
    ejercicio.indicaciones,
    "Alternativas · Con banda",
  ])
  expect(() => filaDeEjercicio(ejercicio, {})).toThrow(/nombre/)
})

it("el número de vueltas no vuelve a multiplicar las series del circuito", () => {
  const circuito = {
    ...ejercicio,
    seccion: "circuito" as const,
    series: Array.from({ length: 3 }, () => ejercicio.series[2]!),
  }
  expect(filaDeEjercicio(circuito, nombres, 3).celdas[1]).toBe("20 m")
})

it("crea un PDF A4 con índice enlazado y páginas de continuación para notas y sesiones largas", async () => {
  const leer = (nombre: string): Uint8Array =>
    new Uint8Array(readFileSync(resolve(__dirname, "../../../assets", nombre)))
  const datos: RutinaPdf = {
    nombre: "Fuerza y técnica ".repeat(7).trim(),
    nombres,
    fichas: {
      catalogo: {
        grupoPrincipal: "abdomen",
        pasos: ["Recorre 20 m."],
        instrucciones: "Recorre 20 m.",
        evita: "Rotar el torso.",
        consejos: [],
      },
    },
    patron: {
      sesiones: [
        {
          id: "sesion",
          diaSemana: 3,
          nombre: "Trabajo de estabilidad",
          ejercicios: Array.from({ length: 12 }, (_, i) => ({
            ...ejercicio,
            id: String(i),
            indicaciones: i === 0 ? "a".repeat(2000) : ejercicio.indicaciones,
          })),
        },
      ],
    },
  }
  const cargarFoto = jest.fn(async () => leer("guia-portada.jpg"))
  const bytes = await generarPdf(datos, {
    titulo: leer("fonts/ArchivoCondensedBlack.ttf"),
    texto: leer("fonts/Inter400.ttf"),
    fuerte: leer("fonts/Inter700.ttf"),
    tematica: "Gimnasio",
    cargarFoto,
    logotipo: leer("logotipo.png"),
    sello: leer("emblema.png"),
  })
  expect(cargarFoto).toHaveBeenCalledTimes(1)
  const pdf = await PDFDocument.load(bytes)
  expect(pdf.getTitle()).toBe(datos.nombre)
  expect(pdf.getAuthor()).toBe("Alpha & Omega Training")
  // Portada, tres páginas de trabajo, tres de técnica y una de registro.
  expect(pdf.getPageCount()).toBe(8)
  expect(pdf.getPages().filter((p) => p.node.Annots()?.size() === 2)).toHaveLength(2)
  for (const p of pdf.getPages()) {
    expect(p.getWidth()).toBeCloseTo(595.28)
    expect(p.getHeight()).toBeCloseTo(841.89)
    expect(p.node.Annots()?.size()).toBeGreaterThanOrEqual(1)
  }
}, 20000)

it("no repite los pasos como texto y conserva los consejos del catálogo", () => {
  expect(
    comoHacerlo({
      grupoPrincipal: "pecho",
      instrucciones: "Pies firmes. Controla la bajada. La figura lo enseña con mancuernas.",
      pasos: ["Pies firmes.", "Controla la bajada."],
      evita: null,
      consejos: [{ titulo: "Banco", texto: "Ajusta el respaldo." }],
    }),
  ).toEqual(["1. Pies firmes.", "2. Controla la bajada.", "Banco · Ajusta el respaldo."])
})
