import { VERSION_CONSENTIMIENTO } from "@alpha-omega/shared"

import { almacenDispositivo } from "./entrenamiento/almacen-dispositivo"
import { memoriaDeConsentimiento } from "./memoria-consentimiento"

jest.mock("./entrenamiento/almacen-dispositivo", () => ({
  almacenDispositivo: { leer: jest.fn(), guardar: jest.fn(), borrar: jest.fn() },
}))
const leer = jest.mocked(almacenDispositivo.leer)
const memoria = memoriaDeConsentimiento("cuenta")
const aceptadoEn = "2026-09-24T10:00:00.000Z"

it("solo vale lo aceptado para la versión vigente del texto", async () => {
  leer.mockResolvedValueOnce({ version: VERSION_CONSENTIMIENTO, aceptadoEn })
  expect(await memoria.leer()).toEqual({ aceptadoEn })
  leer.mockResolvedValueOnce({ version: "version-anterior", aceptadoEn })
  expect(await memoria.leer()).toBeNull()
  leer.mockResolvedValueOnce(null)
  expect(await memoria.leer()).toBeNull()
})

it("guarda la versión junto a la fecha y sabe olvidarla", async () => {
  await memoria.guardar(aceptadoEn)
  expect(almacenDispositivo.guardar).toHaveBeenCalledWith("cuenta", "consentimiento", {
    version: VERSION_CONSENTIMIENTO,
    aceptadoEn,
  })
  await memoria.olvidar()
  expect(almacenDispositivo.borrar).toHaveBeenCalledWith("cuenta", "consentimiento")
})
