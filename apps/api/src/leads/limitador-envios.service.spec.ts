import { HttpException } from "@nestjs/common"
import { jest } from "@jest/globals"

import { ENVIOS_POR_ORIGEN, ENVIOS_TOTALES, LimitadorDeEnvios } from "./limitador-envios.service.js"

const INICIO = 1_000_000
const MINUTO = 60_000

describe("LimitadorDeEnvios", () => {
  let limitador: LimitadorDeEnvios
  let ahora: jest.SpiedFunction<typeof Date.now>

  beforeEach(() => {
    limitador = new LimitadorDeEnvios()
    ahora = jest.spyOn(Date, "now").mockReturnValue(INICIO)
  })
  afterEach(() => {
    ahora.mockRestore()
  })

  function enviar(origen: string, veces: number): void {
    for (let i = 0; i < veces; i++) limitador.admitir(origen)
  }
  function rechazo(origen: string): { estado: number; cuerpo: unknown } {
    try {
      limitador.admitir(origen)
    } catch (error) {
      if (error instanceof HttpException)
        return { estado: error.getStatus(), cuerpo: error.getResponse() }
    }
    throw new Error("Se esperaba un rechazo")
  }

  it("frena el sexto envío de una dirección y dice cuánto falta, sin afectar a las demás", () => {
    enviar("a", ENVIOS_POR_ORIGEN)
    ahora.mockReturnValue(INICIO + 4 * MINUTO)
    expect(rechazo("a")).toEqual({
      estado: 429,
      cuerpo: { mensaje: expect.any(String), reintentarEnSegundos: 360 },
    })
    expect(() => limitador.admitir("b")).not.toThrow()
  })

  it("libera el hueco cuando caduca el envío más antiguo", () => {
    enviar("a", 1)
    ahora.mockReturnValue(INICIO + 5 * MINUTO)
    enviar("a", ENVIOS_POR_ORIGEN - 1)
    ahora.mockReturnValue(INICIO + 10 * MINUTO)
    enviar("a", 1)
    expect(rechazo("a").cuerpo).toMatchObject({ reintentarEnSegundos: 300 })
  })

  it("los rechazados no alargan la espera", () => {
    enviar("a", ENVIOS_POR_ORIGEN)
    for (let i = 0; i < 20; i++) rechazo("a")
    ahora.mockReturnValue(INICIO + 10 * MINUTO)
    expect(() => limitador.admitir("a")).not.toThrow()
  })

  it("tiene un tope global aunque cada envío llegue de una dirección distinta", () => {
    for (let i = 0; i < ENVIOS_TOTALES; i++) limitador.admitir(`origen-${String(i)}`)
    expect(rechazo("otra").cuerpo).toMatchObject({ reintentarEnSegundos: 600 })
    ahora.mockReturnValue(INICIO + 10 * MINUTO)
    expect(() => limitador.admitir("otra")).not.toThrow()
  })
})
