import type { SerieEvolucion } from "@alpha-omega/shared"
import { z } from "zod"

import { operacionDe } from "./ayuda-seguimiento.js"
import { pesosDe, resumirPeso, saltoDePeso } from "./seguimiento-calculos.js"
import { HERRAMIENTAS_DE_SEGUIMIENTO } from "./seguimiento.js"

describe("Las herramientas de seguimiento", () => {
  it("tienen nombre propio en snake_case y una entrada que se puede publicar", () => {
    const nombres = HERRAMIENTAS_DE_SEGUIMIENTO.map(({ nombre }) => nombre)
    expect(new Set(nombres).size).toBe(nombres.length)
    for (const { nombre, entrada } of HERRAMIENTAS_DE_SEGUIMIENTO) {
      expect(nombre).toMatch(/^[a-z]+(_[a-z]+)*$/)
      expect(z.toJSONSchema(entrada, { io: "input" })).toMatchObject({ type: "object" })
    }
  })

  it("toda la que es delicada solo comprueba si no se le dice otra cosa; un borrador se guarda", () => {
    const porDefecto = ({ entrada }: (typeof HERRAMIENTAS_DE_SEGUIMIENTO)[number]) =>
      (entrada.shape.solo_comprobar as z.ZodType | undefined)?.parse(undefined)
    for (const una of HERRAMIENTAS_DE_SEGUIMIENTO)
      if (una.tipo === "delicada") expect([una.nombre, porDefecto(una)]).toEqual([una.nombre, true])
    const borrador = HERRAMIENTAS_DE_SEGUIMIENTO.find((h) => h.nombre === "guardar_borrador_dieta")!
    expect(porDefecto(borrador)).toBe(false)
  })

  it("el nutricionista no recibe las que la API le negaría", () => {
    const suyas = HERRAMIENTAS_DE_SEGUIMIENTO.filter((h) => h.roles.includes("nutricionista"))
    expect(suyas.map(({ nombre }) => nombre).sort()).toEqual([
      "cambiar_comida_dieta",
      "cambiar_pauta_dieta",
      "descartar_borrador_dieta",
      "guardar_borrador_dieta",
      "mis_clientes",
      "publicar_dieta",
      "registrar_medida",
      "ver_adherencia_dieta",
      "ver_dieta",
      "ver_seguimiento",
    ])
  })

  it("la misma operación da el mismo identificador, y vale para la API", () => {
    const una = operacionDe("medida", "a", 1, null)
    expect(z.uuid().safeParse(una).success).toBe(true)
    expect(operacionDe("medida", "a", 1, null)).toBe(una)
    expect(operacionDe("medida", "a", 2, null)).not.toBe(una)
  })

  describe("El peso", () => {
    const hoy = "2026-12-20"
    const serie = (
      clave: string,
      origen: SerieEvolucion["origen"],
      puntos: Record<string, number>,
      nombre = "Peso",
    ): SerieEvolucion => ({
      clave,
      nombre,
      unidad: "kg",
      bloque: null,
      origen,
      metodo: null,
      clasificada: false,
      puntos: Object.entries(puntos).map(([fecha, valor]) => ({
        fecha,
        valor,
        publicacionId: null,
        valoracionId: null,
        corregido: false,
      })),
    })
    const diario = (puntos: Record<string, number>) =>
      serie("h:dia:pesoKg", "autorregistro", puntos, "Peso en ayunas")

    it("se resume con medias de siete días", () => {
      expect(resumirPeso([], "2026-11-23", hoy)).toBeUndefined()
      const pesos = pesosDe([
        diario({ "2026-12-10": 70, "2026-12-12": 71, "2026-12-15": 69, "2026-12-19": 70 }),
      ])
      expect(resumirPeso(pesos, "2026-11-23", hoy)).toEqual({
        ultimo: "70 kg el 2026-12-19, apuntado por el cliente",
        cambio_desde_el_primero: "0 kg frente a 70 kg el 2026-12-10, apuntado por el cliente",
        media_ultimos_7_dias_kg: 69.5,
        media_7_dias_anteriores_kg: 70.5,
        cambio_semanal: "-1 kg",
        media_por_semana: [
          "semana del 2026-12-07: 70,5 kg (2 días)",
          "semana del 2026-12-14: 69,5 kg (2 días)",
        ],
      })
    })

    it("junta todas las procedencias, dice de quién es cada dato y avisa si no cuadran", () => {
      const pesos = pesosDe([
        serie("c:peso:1", "valoracion", { "2026-12-01": 62.9 }),
        serie("c:masa:1", "valoracion", { "2026-12-01": 28 }, "Peso muscular"),
        serie("h:medida:pesoKg:autorregistro", "autorregistro", { "2026-12-18": 66.5 }),
        serie("h:medida:pesoKg:historico", "historico", { "2026-12-17": 62.4 }),
        diario({ "2026-12-18": 66.6, "2026-12-19": 66.7 }),
      ])
      expect(resumirPeso(pesos, "2026-11-23", hoy)).toMatchObject({
        ultimo: "66,7 kg el 2026-12-19, apuntado por el cliente",
        cambio_desde_el_primero: "+0,1 kg frente a 66,6 kg el 2026-12-18, apuntado por el cliente",
        ultimo_de_la_otra_fuente: "62,4 kg el 2026-12-17, tomado por el equipo",
        no_cuadran: expect.stringContaining("4,3 kg"),
      })
    })

    it("tres kilos en dos semanas son raros; en tres meses, no", () => {
      const salto = (fecha: string, valor: number) =>
        saltoDePeso({ fecha: hoy, valor: 69.4 }, { fecha, valor }).raro
      expect(salto("2026-12-06", 66.4)).toBe(true)
      expect(salto("2026-12-06", 66.5)).toBe(false)
      expect(salto("2026-09-20", 66.4)).toBe(false)
      expect(salto("2026-09-20", 64.4)).toBe(true)
    })
  })
})
