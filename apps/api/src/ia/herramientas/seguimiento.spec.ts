import type { DiaDeSeguimiento } from "@alpha-omega/shared"
import { z } from "zod"

import { operacionDe } from "./ayuda-seguimiento.js"
import { resumirPeso } from "./seguimiento-calculos.js"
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

  it("toda la que es delicada se puede comprobar antes, y por defecto lo que se pide se hace", () => {
    for (const { tipo, entrada, nombre } of HERRAMIENTAS_DE_SEGUIMIENTO)
      if (tipo === "delicada")
        expect([nombre, "solo_comprobar" in entrada.shape]).toEqual([nombre, true])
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

  it("el peso se resume con medias de siete días", () => {
    const dia = (fecha: string, pesoKg: number | null): DiaDeSeguimiento => ({
      fecha,
      pesoKg,
      pasos: null,
      suenoMin: null,
      creatina: null,
      suplementos: [],
    })
    const hoy = "2026-12-20"
    expect(resumirPeso([dia(hoy, null)], hoy)).toBeUndefined()
    expect(
      resumirPeso(
        [
          dia("2026-12-10", 70),
          dia("2026-12-12", 71),
          dia("2026-12-15", 69),
          dia("2026-12-19", 70),
        ],
        hoy,
      ),
    ).toEqual({
      ultimo: "70 kg el 2026-12-19",
      media_ultimos_7_dias_kg: 69.5,
      media_7_dias_anteriores_kg: 70.5,
      cambio_semanal: "-1 kg",
      media_por_semana: [
        "semana del 2026-12-07: 70.5 kg (2 días)",
        "semana del 2026-12-14: 69.5 kg (2 días)",
      ],
    })
  })
})
