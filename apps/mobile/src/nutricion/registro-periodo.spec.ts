import type { ComidaRegistrada, DietaPublicada } from "@alpha-omega/shared"
import { registroPeriodo, resumenDeRegistro } from "./registro-periodo"

const actual: DietaPublicada = {
  id: "vigente",
  clienteId: "cliente",
  publicadaEn: "2026-09-20T22:30:00Z",
  documento: {
    formato: 1,
    nombre: "Semana",
    semana: Array(7).fill("unico"),
    indicaciones: [],
    tiposDeDia: [
      {
        id: "unico",
        nombre: "Entreno",
        objetivo: null,
        comidas: [
          {
            id: "comida",
            nombre: "Desayuno",
            hora: null,
            indicacion: null,
            forma: "alternativas",
            grupos: [
              {
                nombre: null,
                alternativas: [
                  {
                    id: "a",
                    titulo: "Tostada",
                    nota: null,
                    macros: null,
                    alimentos: [{ nombre: "Pan", cantidad: null }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
}
const hecha: ComidaRegistrada = {
  fecha: "2026-09-21",
  dietaId: actual.id,
  comidaId: "comida",
  eleccion: { tipo: "alternativa", alternativaId: "a" },
  registradaEn: "2026-09-21T07:00:00Z",
}
const fechas = ["2026-09-20", "2026-09-21", "2026-09-22"]
it("cuenta solo días de menú desde la publicación en Madrid y distingue las comidas de otra dieta", () => {
  const antes = { ...hecha, fecha: fechas[0]!, dietaId: "previa" }
  const otra = { ...hecha, fecha: fechas[2]!, dietaId: "previa" }
  const dias = registroPeriodo(actual, [antes, hecha, otra], fechas)
  expect(dias[0]).toMatchObject({ estado: "anterior", anteriores: 1, esperadas: 0 })
  expect(dias[1]).toMatchObject({
    estado: "disponible",
    hechas: 1,
    esperadas: 1,
    platos: [{ nombre: "Desayuno", detalle: "Tostada", hecha: true }],
  })
  expect(dias[2]).toMatchObject({ estado: "disponible", anteriores: 1, hechas: 0 })
  expect(resumenDeRegistro(dias)).toEqual({ hechas: 1, esperadas: 2, completos: 1, conMenu: 2 })
})
it("el modo de consulta y los días solo de objetivos no bajan el cumplimiento", () => {
  const consulta = { ...actual, documento: { ...actual.documento, registroComidas: false } }
  const sinMenu = {
    ...actual,
    documento: {
      ...actual.documento,
      tiposDeDia: actual.documento.tiposDeDia.map((t) => ({ ...t, comidas: [] })),
    },
  }
  expect(registroPeriodo(consulta, [], fechas)[1]?.estado).toBe("consulta")
  expect(registroPeriodo(sinMenu, [], fechas)[1]?.estado).toBe("sinMenu")
  expect(resumenDeRegistro(registroPeriodo(consulta, [], fechas))).toEqual({
    hechas: 0,
    esperadas: 0,
    completos: 0,
    conMenu: 0,
  })
})
it("una lectura incompleta no presenta ceros y conservar el mismo id de comida no duplica el registro", () => {
  expect(registroPeriodo(actual, null, fechas)[1]?.estado).toBe("desconocido")
  expect(resumenDeRegistro(registroPeriodo(actual, null, fechas))).toBeNull()
  expect(registroPeriodo(actual, [hecha, hecha], fechas)[1]?.hechas).toBe(1)
})
