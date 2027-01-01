import { Platform } from "react-native"
import { abrirInstalacion } from "./instalar-app"

const assign = jest.fn()

function navegador(datos: { standalone?: boolean; instalada?: boolean }): void {
  Object.assign(window, {
    navigator: { standalone: datos.standalone },
    matchMedia: () => ({ matches: datos.instalada ?? false }),
    location: { assign },
  })
}

describe("abrirInstalacion", () => {
  const original = { ...window }
  afterEach(() => {
    jest.restoreAllMocks()
    Object.assign(window, {
      navigator: original.navigator,
      matchMedia: original.matchMedia,
      location: original.location,
    })
    assign.mockClear()
  })

  it("no se ofrece dentro de la app del móvil", () => {
    expect(abrirInstalacion()).toBeNull()
  })

  it("lleva a la página de descarga desde el navegador", () => {
    jest.replaceProperty(Platform, "OS", "web")
    navegador({})
    abrirInstalacion()?.()
    expect(assign).toHaveBeenCalledWith("/descargar")
  })

  it.each([{ standalone: true }, { instalada: true }])("calla si ya está instalada %#", (datos) => {
    jest.replaceProperty(Platform, "OS", "web")
    navegador(datos)
    expect(abrirInstalacion()).toBeNull()
  })
})
