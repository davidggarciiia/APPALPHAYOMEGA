import { DocumentoDietaParaGuardarSchema, type DocumentoDieta } from "@alpha-omega/shared"

import { ErrorDeHerramienta } from "../herramienta.js"
import { calcularAdherencia, type DietaVigente } from "./dieta-adherencia.js"
import { DietaDeEntrada, aDocumento, idsDe, separarCantidad } from "./dieta-entrada.js"
import { avisosDe, cambiosEntre, dietaEntera, leerDocumento } from "./dieta-lectura.js"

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
    ["un día sin tipo", { semana: { lunes: "Descanso" } }, /martes, miércoles/],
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
    [
      "dos tipos de día iguales",
      { tipos_de_dia: ["Entreno", "entreno"].map((nombre) => ({ nombre, objetivo: { kcal: 1 } })) },
      /dos tipos de día que se llaman «entreno»/,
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
    expect(cambiosEntre(antes, ahora)).toEqual([
      "Toda la dieta · el título: antes «Déficit suave»; ahora «Déficit · fase 2»",
      "Toda la dieta · se quita el suplemento «Creatina monohidrato»: 3 g al día",
      "«Día de entreno» · el objetivo: antes 1850 kcal (±100), 125 g de proteína, 190 g de hidratos, 65 g de grasa; ahora 2500 kcal (±100), 125 g de proteína, 190 g de hidratos, 65 g de grasa",
      "«Día de entreno» · «Desayuno»: la hora: antes 08:30; ahora 09:00",
      "«Día de entreno» · se añade «Cena», un plato a elegir | «Ensalada»: Lechuga",
      "«Día de entreno» · se quita «Comida», tabla de intercambio, un alimento de cada columna | «Proteína»: Pollo · 130 g / Merluza · 170 g | «Hidratos»: Arroz (en crudo) · 70 g",
    ])
    expect(avisosDe(antes)).toEqual([])
    expect(avisosDe(ahora)).toEqual([expect.stringContaining("2500 kcal, pero sus macros suman")])
  })
})

describe("Lo que se enseña antes de publicar", () => {
  /** La dieta de partida con cambios en su primer tipo de día. */
  const con = (desayuno: Record<string, unknown>, comida: Record<string, unknown>, resto = {}) => {
    const [entreno, descanso] = entrada().tipos_de_dia
    const comidas = [
      { ...entreno!.comidas[0]!, ...desayuno },
      { ...entreno!.comidas[1]!, ...comida },
    ]
    return documento({ tipos_de_dia: [{ ...entreno!, comidas }, descanso], ...resto })
  }

  it("dice qué alimento, cantidad, texto y día cambian, antes y ahora", () => {
    const cambios = cambiosEntre(
      documento(),
      con(
        {
          opciones: [
            { titulo: "Tostadas", grupo: "Saladas", alimentos: ["Pan integral · 80 g", "Pavo"] },
            { titulo: "Yogur", grupo: "Dulces", alimentos: ["Yogur griego · 150 g"] },
          ],
        },
        {
          indicacion: "Come despacio",
          intercambio: undefined,
          opciones: [{ titulo: "Lentejas", alimentos: ["Lentejas · 80 g"], macros: { kcal: 300 } }],
        },
        {
          indicaciones: [{ titulo: "Agua", texto: "Tres litros al día." }],
          semana: { ...entrada().semana, sabado: "Día de entreno" },
        },
      ),
    )
    expect(cambios).toEqual([
      "Toda la dieta · la indicación «Agua»: antes “Dos litros al día.”; ahora “Tres litros al día.”",
      "«Día de entreno» · «Desayuno»: la opción «Tostadas»: antes Pan integral · 60 g + Pavo (grupo «Saladas»); ahora Pan integral · 80 g + Pavo (grupo «Saladas») | se quita la opción «Tortilla»: Huevo · 2 ud (grupo «Saladas»)",
      "«Día de entreno» · «Comida»: se añade la indicación: “Come despacio” | la forma: antes tabla de intercambio, un alimento de cada columna; ahora un plato a elegir | se añade la opción «Lentejas»: Lentejas · 80 g (300 kcal) | se quita la columna «Proteína»: Pollo · 130 g / Merluza · 170 g | se quita la columna «Hidratos»: Arroz (en crudo) · 70 g",
      "Semana: sábado pasa de «Descanso» a «Día de entreno»",
    ])
  })

  it("no calla una comida añadida ni una opción repetida que se parecen a otra", () => {
    const antes = con({}, {})
    const [desayuno, comida] = antes.tiposDeDia[0]!.comidas
    const conComidas = (...comidas: DocumentoDieta["tiposDeDia"][number]["comidas"]) => ({
      ...antes,
      tiposDeDia: [{ ...antes.tiposDeDia[0]!, comidas }, antes.tiposDeDia[1]!],
    })
    // El desayuno pasa a llamarse «Brunch» y se añade otro «Desayuno» igual que el que había.
    const copia = { ...desayuno!, id: "otro" }
    expect(
      cambiosEntre(antes, conComidas({ ...desayuno!, nombre: "Brunch" }, copia, comida!)),
    ).toEqual([
      "«Día de entreno» · «Brunch»: antes se llamaba «Desayuno»",
      expect.stringContaining("se añade «Desayuno» (08:30)"),
    ])
    expect(cambiosEntre(antes, conComidas(comida!, desayuno!))).toEqual([
      "«Día de entreno» · cambia el orden de las comidas",
    ])
    const dosIguales = con(
      { opciones: ["Pan", "Avena"].map((a) => ({ titulo: "Igual", alimentos: [a] })) },
      {},
    )
    expect(dietaEntera(dosIguales).join()).toContain("«Igual»: Pan | «Igual»: Avena")
    expect(cambiosEntre(antes, dosIguales).join()).toContain("la opción «Igual» (2): Avena")
  })

  it("la primera dieta se enseña entera, y lo que se repite entre días, una vez", () => {
    const [entreno] = entrada().tipos_de_dia
    const lineas = dietaEntera(
      documento({
        tipos_de_dia: [entreno, { ...entreno!, nombre: "Descanso", objetivo: { kcal: 1650 } }],
      }),
    )
    expect(lineas).toEqual([
      "Toda la dieta · el título: «Déficit suave»",
      "Toda la dieta · la indicación «Agua»: “Dos litros al día.”",
      "Toda la dieta · el suplemento «Creatina monohidrato»: 3 g al día",
      "Toda la dieta · marcar sus comidas como hechas: puede",
      "«Día de entreno» · objetivo: 1850 kcal (±100), 125 g de proteína, 190 g de hidratos, 65 g de grasa",
      "«Día de entreno», «Descanso» · «Desayuno» (08:30), un plato a elegir | «Tostadas»: Pan integral · 60 g + Pavo (grupo «Saladas») | «Tortilla»: Huevo · 2 ud (grupo «Saladas») | «Yogur»: Yogur griego · 150 g (grupo «Dulces»)",
      "«Día de entreno», «Descanso» · «Comida», tabla de intercambio, un alimento de cada columna | «Proteína»: Pollo · 130 g / Merluza · 170 g | «Hidratos»: Arroz (en crudo) · 70 g",
      "«Descanso» · objetivo: 1650 kcal (±100)",
      "Semana: lunes «Día de entreno», martes «Descanso», miércoles «Día de entreno», jueves «Descanso», viernes «Día de entreno», sábado «Descanso», domingo «Descanso»",
    ])
  })

  it("avisa de un menú lejos del objetivo, de opciones que no cuadran y de un objetivo de 0", () => {
    const opcion = (titulo: string, kcal: number, proteina_g = 0) => ({
      titulo,
      alimentos: ["Algo"],
      macros: { kcal, proteina_g, hidratos_g: 0, grasa_g: 0 },
    })
    const dia = (objetivo: object, ...opciones: object[]) =>
      avisosDe(
        documento({
          semana: undefined,
          tipos_de_dia: [
            {
              nombre: "Todos",
              objetivo,
              comidas: opciones.map((o, i) => ({ nombre: `C${i}`, opciones: [o] })),
            },
          ],
        }),
      )
    expect(dia({ kcal: 2000 }, opcion("A", 1000, 250), opcion("B", 1140, 285))).toEqual([])
    expect(dia({ kcal: 2000 }, opcion("A", 1000, 250), opcion("B", 1160, 290))).toEqual([
      "«Todos»: con la primera opción de cada comida suma 2160 kcal (objetivo 2000): más de un 7 % de diferencia.",
    ])
    // Con una comida sin cifras no hay total que comparar.
    expect(
      dia({ kcal: 2000 }, opcion("A", 400, 100), { titulo: "B", alimentos: ["Algo"] }),
    ).toEqual([])
    expect(dia({ kcal: 0 }, opcion("A", 600, 100))).toEqual([
      "«Todos»: el objetivo es de 0 kcal.",
      "Opciones que no cuadran: «A» de «C0» dice 600 kcal y sus macros suman 400.",
    ])
  })

  it("la semana admite los días con tilde", () => {
    const { miercoles, sabado, ...resto } = entrada().semana!
    const semana = { ...resto, miércoles: miercoles, Sábado: sabado }
    expect(leerDocumento(documento({ semana }))).toEqual({
      ...leerDocumento(documento()),
      tipos_de_dia: expect.anything(),
    })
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

  it("cuenta desde el primer día marcado, no desde que se pregunta", () => {
    const una = dieta(documento(), {})
    // Entrena lunes, miércoles y viernes: hay menú el 2, 4, 7, 9 y 11.
    const marcas = [marcar("2026-12-07", una, 0), marcar("2026-12-09", una, 1)]
    const desde = (dia: number) =>
      calcularAdherencia(
        [una],
        marcas,
        Array.from({ length: 13 - dia }, (_, i) => `2026-12-${String(dia + i).padStart(2, "0")}`),
        "2026-12-12",
      )
    expect(desde(1)).toMatchObject({ desde: "2026-12-07", sinContar: 2 })
    expect(desde(1).total).toMatchObject({ marcadas: 2, previstas: 6 })
    expect(desde(5)).toMatchObject({ sinContar: 0, total: desde(1).total })
    expect(desde(10)).toMatchObject({ desde: undefined, sinContar: 1, total: { previstas: 0 } })
  })
})
