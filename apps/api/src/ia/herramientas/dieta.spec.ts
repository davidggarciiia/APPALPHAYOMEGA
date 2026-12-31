import { DocumentoDietaParaGuardarSchema, type DocumentoDieta } from "@alpha-omega/shared"

import { ErrorDeHerramienta } from "../herramienta.js"
import { calcularAdherencia, type DietaVigente } from "./dieta-adherencia.js"
import { DietaDeEntrada, aDocumento, idsDe, separarCantidad } from "./dieta-entrada.js"
import { avisosDe, cambiosEntre, leerDocumento } from "./dieta-lectura.js"

const entrada = (cambios: Record<string, unknown> = {}): DietaDeEntrada =>
  DietaDeEntrada.parse({
    nombre: "Déficit suave",
    tipos_de_dia: [
      {
        nombre: "Día de entreno",
        objetivo: { kcal: 1850, proteina_g: 125, hidratos_g: 190, grasa_g: 65.4 },
        margen_kcal: 100,
        comidas: [
          {
            nombre: "Desayuno",
            hora: "8:30",
            opciones: [
              { titulo: "Tostadas", grupo: "Saladas", alimentos: ["Pan integral · 60 g", "Pavo"] },
              { titulo: "Yogur", grupo: "Dulces", alimentos: ["Yogur griego · 150 g"] },
              { titulo: "Tortilla", grupo: "Saladas", alimentos: ["2 ud de huevo"] },
            ],
          },
          {
            nombre: "Comida",
            intercambio: [
              { nombre: "Proteína", alimentos: ["Pollo · 130 g", "Merluza · 170 g"] },
              { nombre: "Hidratos", alimentos: ["Arroz (en crudo) · 70 g"] },
            ],
          },
        ],
      },
      { nombre: "Descanso", objetivo: { kcal: 1650 } },
    ],
    semana: {
      lunes: "dia de entreno",
      martes: "Descanso",
      miercoles: "Día de Entreno",
      jueves: "Descanso",
      viernes: "Día de entreno",
      sabado: "Descanso",
      domingo: "Descanso",
    },
    suplementos: ["Creatina monohidrato · 3 g al día"],
    indicaciones: [{ titulo: "Agua", texto: "Dos litros al día." }],
    ...cambios,
  })
const documento = (cambios?: Record<string, unknown>): DocumentoDieta =>
  aDocumento(entrada(cambios), idsDe())

describe("Una dieta escrita con sencillez", () => {
  it("se convierte en el documento estricto de la app", () => {
    const dieta = documento()
    expect(DocumentoDietaParaGuardarSchema.safeParse(dieta).success).toBe(true)
    const [entreno, descanso] = dieta.tiposDeDia
    expect(entreno!.objetivo).toEqual({ kcal: 1850, proteinaG: 125, hidratosG: 190, grasaG: 65 })
    expect(descanso!.objetivo).toEqual({
      kcal: 1650,
      proteinaG: null,
      hidratosG: null,
      grasaG: null,
    })
    expect(dieta.semana).toEqual(
      [entreno, descanso, entreno, descanso, entreno, descanso, descanso].map((tipo) => tipo!.id),
    )
    expect(entreno!.comidas[0]).toMatchObject({
      hora: "08:30",
      forma: "alternativas",
      grupos: [
        { nombre: "Saladas", alternativas: [{ titulo: "Tostadas" }, { titulo: "Tortilla" }] },
        { nombre: "Dulces", alternativas: [{ titulo: "Yogur" }] },
      ],
    })
    expect(entreno!.comidas[1]).toMatchObject({ forma: "intercambio" })
    expect(dieta.suplementos).toEqual([{ nombre: "Creatina monohidrato", dosis: "3 g al día" }])
  })

  it("lo que se lee es lo que se puede volver a enviar, y conserva los identificadores", () => {
    const dieta = documento()
    const leida = leerDocumento(dieta)
    const otra = aDocumento(DietaDeEntrada.parse(leida), idsDe(...dieta.tiposDeDia))
    expect(leerDocumento(otra)).toEqual(leida)
    expect(otra.semana).toEqual(dieta.semana)
    expect(cambiosEntre(dieta, otra)).toEqual(["Nada de lo que ve el cliente cambia"])
  })

  it("no se fía de un identificador inventado ni repetido", () => {
    const base = documento()
    const id = base.tiposDeDia[0]!.id
    const tipos = entrada().tipos_de_dia.map((tipo) => ({ ...tipo, id }))
    const dieta = documento({ tipos_de_dia: tipos })
    expect(new Set(dieta.tiposDeDia.map((tipo) => tipo.id)).size).toBe(2)
    expect(dieta.tiposDeDia.some((tipo) => tipo.id === id)).toBe(false)
  })

  it.each([
    ["Pan integral · 60 g", "Pan integral", "60 g"],
    ["Arroz (en crudo) · 70 g", "Arroz (en crudo)", "70 g"],
    ["60 g de pan integral", "Pan integral", "60 g"],
    ["Pan integral 60 g", "Pan integral", "60 g"],
    ["Pan integral (60 g)", "Pan integral", "60 g"],
    ["Pan integral: 60 g", "Pan integral", "60 g"],
    ["Yogur 0 % 150 g", "Yogur 0 %", "150 g"],
    ["Frutos secos 30-40 g", "Frutos secos", "30-40 g"],
    ["Tomate, al gusto", "Tomate", "al gusto"],
    ["Pieza de fruta", "Pieza de fruta", null],
    ["3 galletas", "3 galletas", null],
  ])("«%s» se entiende como alimento y cantidad", (linea, nombre, cantidad) => {
    expect(separarCantidad(linea)).toEqual({ nombre, cantidad })
  })

  it.each([
    ["un día sin tipo", { semana: { lunes: "Descanso" } }, /martes, miercoles/],
    [
      "un tipo que no existe",
      { semana: { ...entrada().semana, lunes: "Partido" } },
      /«Partido».*«Descanso»/,
    ],
    [
      "una comida sin forma",
      { tipos_de_dia: [{ nombre: "Todos", comidas: [{ nombre: "Cena" }] }] },
      /«Cena» de «Todos».*opciones/,
    ],
    ["un tipo de día vacío", { tipos_de_dia: [{ nombre: "Todos" }] }, /ni objetivo/],
    ["creatina dos veces", { suplementos: ["Creatina", "Creatina HCl"] }, /repetidos/],
    [
      "un alimento larguísimo",
      {
        tipos_de_dia: [
          {
            nombre: "Todos",
            comidas: [{ nombre: "Cena", opciones: [{ titulo: "A", alimentos: ["x".repeat(81)] }] }],
          },
        ],
      },
      /demasiado largo/,
    ],
  ])("explica qué falla con %s", (_caso, cambios, mensaje) => {
    expect(() => documento(cambios)).toThrow(ErrorDeHerramienta)
    expect(() => documento(cambios)).toThrow(mensaje)
  })

  it("cuenta lo que cambia para el cliente y avisa de cifras que no cuadran", () => {
    const antes = documento()
    const tipos = entrada().tipos_de_dia
    const ahora = documento({
      nombre: "Déficit · fase 2",
      tipos_de_dia: [
        {
          ...tipos[0]!,
          objetivo: { ...tipos[0]!.objetivo, kcal: 2500 },
          comidas: [
            { ...tipos[0]!.comidas[0]!, hora: "09:00" },
            { nombre: "Cena", opciones: [{ titulo: "Ensalada", alimentos: ["Lechuga"] }] },
          ],
        },
        tipos[1]!,
      ],
      suplementos: [],
    })
    const cambios = cambiosEntre(antes, ahora).join("\n")
    expect(cambios).toContain("«Déficit suave» a «Déficit · fase 2»")
    expect(cambios).toMatch(/objetivo de 1850 kcal.* a 2500 kcal/)
    expect(cambios).toMatch(/se añade «Cena»; cambia «Desayuno»; se quita «Comida»/)
    expect(cambios).toContain("Suplementos: antes Creatina monohidrato; ahora ninguno")
    expect(avisosDe(antes)).toEqual([])
    expect(avisosDe(ahora)).toEqual([expect.stringContaining("2500 kcal, pero sus macros suman")])
  })
})

describe("La adherencia", () => {
  const dieta = (
    documentoDeDieta: DocumentoDieta,
    cambios: Partial<DietaVigente>,
  ): DietaVigente => ({
    id: "nueva",
    publicadaEn: "2026-12-01T10:00:00.000Z",
    archivadaEn: null,
    documento: documentoDeDieta,
    ...cambios,
  })
  const marcar = (fecha: string, d: DietaVigente, comida: number) => ({
    fecha,
    comidaId: d.documento.tiposDeDia[0]!.comidas[comida]!.id,
    dietaId: d.id,
    eleccion: { tipo: "hecha" as const },
    registradaEn: `${fecha}T12:00:00.000Z`,
  })

  it("compara cada día con la dieta que tocaba y deja hoy aparte", () => {
    const vieja = dieta(documento(), { id: "vieja", archivadaEn: "2026-12-09T18:00:00.000Z" })
    const nueva = dieta(documento(), { publicadaEn: "2026-12-09T18:00:00.000Z" })
    // Lunes 7, miércoles 9 (cambio de dieta por la tarde) y viernes 11, que es hoy.
    const { total, hoy, porComida, dias } = calcularAdherencia(
      [nueva, vieja],
      [
        marcar("2026-12-07", vieja, 0),
        marcar("2026-12-09", vieja, 0),
        marcar("2026-12-09", vieja, 1),
        marcar("2026-12-11", nueva, 0),
      ],
      ["2026-11-30", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"],
      "2026-12-11",
    )
    expect(total).toEqual({ marcadas: 3, previstas: 4, dias_completos: 1, dias_con_menu: 2 })
    expect(porComida).toEqual([
      { comida: "Desayuno", marcadas: 2, previstas: 2 },
      { comida: "Comida", marcadas: 1, previstas: 2 },
    ])
    expect(dias.map((dia) => dia.marcadas)).toEqual(["1 de 2", "2 de 2"])
    expect(hoy).toMatchObject({ dia: "viernes", marcadas: "1 de 2", sin_marcar: ["Comida"] })
  })
})
