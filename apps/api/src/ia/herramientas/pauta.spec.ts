import type { Resolucion } from "./ejercicios-por-nombre.js"
import {
  convertirSesiones,
  escribirBloque,
  escribirSesiones,
  leerBloque,
  SesionesEscritas,
  type SesionEscrita,
} from "./pauta.js"

const CATALOGO: Record<string, string> = {
  "Press banca con barra": "11111111-1111-4111-8111-111111111111",
  Plancha: "22222222-2222-4222-8222-222222222222",
  "Remo ergómetro": "33333333-3333-4333-8333-333333333333",
  "Elevación de gemelos de pie": "44444444-4444-4444-8444-444444444444",
}

function convertir(sesiones: SesionEscrita[]) {
  const escritas = SesionesEscritas.parse(sesiones)
  const resueltos = new Map(
    escritas
      .flatMap((s) => s.ejercicios.map((e) => e.ejercicio))
      .map((nombre): [string, Resolucion] => {
        const id = CATALOGO[nombre]
        return [nombre, id ? { ejercicio: { id, nombre } } : { fallo: `«${nombre}» no está` }]
      }),
  )
  return convertirSesiones(escritas, resueltos)
}

const nombreDe = (id: string): string =>
  Object.keys(CATALOGO).find((nombre) => CATALOGO[nombre] === id)!

describe("Pauta escrita por la IA", () => {
  const completa: SesionEscrita = {
    dia: "martes",
    nombre: "Torso A",
    duracion: "60 min",
    circuito: { vueltas: 3, descanso: "1 min" },
    ejercicios: [
      { ejercicio: "Remo ergómetro", seccion: "calentamiento", segundos: 300 },
      {
        ejercicio: "Press banca con barra",
        series: 4,
        reps: "6-8",
        kg: 60,
        rir: "1-2",
        descanso: "2 min",
        compuesto: true,
        subida_kg: 2.5,
        nota: "Escápulas atrás",
      },
      {
        ejercicio: "Press banca con barra",
        detalle_series: [
          { reps: 5, kg: 70 },
          { reps: 8, kg: 60 },
        ],
      },
      { ejercicio: "Plancha", seccion: "circuito", segundos: 40 },
      { ejercicio: "Remo ergómetro", seccion: "circuito", metros: 250 },
    ],
  }

  it("convierte una sesión entera al contrato", () => {
    const { patron, avisos } = convertir([completa])
    const [sesion] = patron.sesiones
    expect(sesion).toMatchObject({ diaSemana: 2, circuito: { vueltas: 3 } })
    const [remo, press, piramide, plancha] = sesion!.ejercicios
    expect(remo).toMatchObject({ seccion: "calentamiento", tipoCarga: "sinCarga" })
    expect(remo!.series).toHaveLength(1)
    expect(press).toMatchObject({
      tipoCarga: "conCargaExterna",
      modoRir: "cadaSerie",
      rir: { min: 1, max: 2 },
      compuesto: true,
      subidaKg: 2.5,
    })
    expect(press!.series).toHaveLength(4)
    expect(press!.series[0]).toMatchObject({ pesoKg: 60, repeticiones: 6, repeticionesMax: 8 })
    expect(piramide!.series.map((s) => s.pesoKg)).toEqual([70, 60])
    expect(plancha!.series).toHaveLength(3)
    expect(avisos).toEqual([])
  })

  it("lo que se lee se puede volver a enviar y da lo mismo", () => {
    const escrita = escribirSesiones(convertir([completa]).patron, nombreDe)
    expect(escribirSesiones(convertir(escrita).patron, nombreDe)).toEqual(escrita)
    expect(escrita[0]).toMatchObject({ dia: "martes", nombre: "Torso A" })
    expect(escrita[0]!.ejercicios[1]).toMatchObject({ series: 4, reps: "6-8", kg: 60, rir: "1-2" })
  })

  it("sin kilos no se los inventa: calibra lo que lleva material y lo avisa", () => {
    const { patron, avisos } = convertir([
      {
        dia: 1,
        nombre: "A",
        ejercicios: [
          { ejercicio: "Press banca con barra", series: 3, reps: 8 },
          { ejercicio: "Plancha", series: 3, segundos: 30 },
        ],
      },
    ])
    const [press, plancha] = patron.sesiones[0]!.ejercicios
    expect(press).toMatchObject({ calibrar: true, tipoCarga: "conCargaExterna" })
    expect(plancha).toMatchObject({ tipoCarga: "sinCarga", modoRir: "desactivado" })
    expect(avisos).toEqual([expect.stringContaining("Press banca con barra: sin kilos")])
  })

  it("avisa de lo que deja como peso corporal solo por el nombre", () => {
    const gemelos = { ejercicio: "Elevación de gemelos de pie", series: 3, reps: 15 }
    const avisosCon = (cambios: object) =>
      convertir([{ dia: 1, nombre: "A", ejercicios: [{ ...gemelos, ...cambios }] }]).avisos
    expect(avisosCon({})).toEqual([expect.stringContaining("queda como peso corporal")])
    expect(avisosCon({ carga: "sin_peso" })).toEqual([])
    expect(avisosCon({ kg: 0 })).toEqual([])
    expect(avisosCon({ seccion: "calentamiento" })).toEqual([])
  })

  it("los límites están en la entrada, así que el fallo nombra el campo", () => {
    const { error } = SesionesEscritas.safeParse([
      { dia: 1, nombre: "A", ejercicios: [{ ejercicio: "Plancha", series: 31, kg: 1001 }] },
    ])
    expect(error?.issues.map((i) => i.path.join("."))).toEqual([
      "0.ejercicios.0.series",
      "0.ejercicios.0.kg",
    ])
  })

  it("reúne todos los fallos en un solo mensaje", () => {
    const intento = () =>
      convertir([
        {
          dia: "ayer",
          nombre: "A",
          ejercicios: [
            { ejercicio: "Sentadilla búlgra", series: 3, reps: 8 },
            { ejercicio: "Press banca con barra", reps: 8 },
            { ejercicio: "Plancha", series: 3, reps: 8, segundos: 30 },
            { ejercicio: "Press banca con barra", series: 3, reps: 8, kg: 50, carga: "calibrar" },
          ],
        },
      ])
    for (const parte of [
      "«Sentadilla búlgra» no está",
      "no entiendo el día «ayer»",
      "falta el número de series",
      "solo una de las tres",
      "deja solo una de las dos",
    ])
      expect(intento).toThrow(parte)
  })

  it("el bloque se lee y se escribe igual, y conserva lo que no se cambia", () => {
    const escrito = {
      objetivos: ["Ganar fuerza"],
      fases: [
        { desde: 1, hasta: 3, nombre: "Construir", rir_basicos: "2-3" },
        { desde: 4, hasta: 4, nombre: "Descarga", series_porcentaje: 60, carga_porcentaje: 90 },
      ],
      deportes: [{ nombre: "Pádel", dias: ["sábado"], minutos: 90 }],
      pasos_diarios: 8000,
    }
    const bloque = leerBloque(escrito)
    expect(escribirBloque(bloque)).toEqual(escrito)
    const cambiado = leerBloque({ notas: ["Duerme más"] }, bloque)
    expect(escribirBloque(cambiado)).toEqual({ ...escrito, notas: ["Duerme más"] })
  })
})
