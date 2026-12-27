import { Platform } from "react-native"
import { entregarPdf, entregarEnMovil } from "./exportar"

const mockEscribir = jest.fn()
const mockCompartir = jest.fn()
const mockPrevisualizar = jest.fn()
const mockBorrar = jest.fn()
const mockDisponible = jest.fn()

jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  Directory: class {
    create = jest.fn()
    exists = true
    delete = mockBorrar
  },
  File: class {
    uri = "file:///cache/Rutina.pdf"
    write = mockEscribir
    preview = mockPrevisualizar
  },
}))
jest.mock("expo-crypto", () => ({ randomUUID: () => "unico" }))

const contenido = new Uint8Array([37, 80, 68, 70])

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.runOnlyPendingTimers()
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it("entrega los bytes en el menú nativo y elimina la copia temporal después de la lectura", async () => {
  mockDisponible.mockResolvedValue(true)
  await entregarEnMovil("Fuerza.pdf", contenido, {
    isAvailableAsync: mockDisponible,
    shareAsync: mockCompartir,
  })
  expect(mockEscribir).toHaveBeenCalledWith(contenido)
  expect(mockCompartir).toHaveBeenCalledWith("file:///cache/Rutina.pdf", {
    dialogTitle: "Exportar rutina",
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
  })
  expect(mockBorrar).not.toHaveBeenCalled()
  jest.runOnlyPendingTimers()
  expect(mockBorrar).toHaveBeenCalledTimes(1)
})

it("si el menú no está disponible, abre el visor del dispositivo", async () => {
  await entregarEnMovil("Fuerza.pdf", contenido, null)
  expect(mockPrevisualizar).toHaveBeenCalledWith({ mimeType: "application/pdf" })
  expect(mockCompartir).not.toHaveBeenCalled()
})

it("descarga en web con un nombre seguro y revoca el enlace local sin abrir ventanas", async () => {
  jest.replaceProperty(Platform, "OS", "web")
  const enlace = { href: "", download: "", click: jest.fn(), remove: jest.fn() }
  const crear = jest.spyOn(URL, "createObjectURL").mockReturnValue("blob:rutina")
  const revocar = jest.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
  const anterior = Object.getOwnPropertyDescriptor(globalThis, "document")
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => enlace, body: { appendChild: jest.fn() } },
  })
  try {
    await entregarPdf("../Tracción & fuerza \u002F 1", contenido)
    expect(crear).toHaveBeenCalledWith(expect.objectContaining({ type: "application/pdf" }))
    expect(enlace.download).toBe("Alpha-Omega-Traccion-fuerza-1.pdf")
    expect(enlace.href).toBe("blob:rutina")
    expect(enlace.click).toHaveBeenCalledTimes(1)
    expect(enlace.remove).toHaveBeenCalledTimes(1)
    jest.runOnlyPendingTimers()
    expect(revocar).toHaveBeenCalledWith("blob:rutina")
    expect(mockCompartir).not.toHaveBeenCalled()
  } finally {
    if (anterior) Object.defineProperty(globalThis, "document", anterior)
    else Reflect.deleteProperty(globalThis, "document")
  }
})

it("una cancelación mientras se comprueba el menú limpia el archivo sin compartirlo", async () => {
  const operacion = new AbortController()
  mockDisponible.mockImplementationOnce(async () => {
    operacion.abort()
    return true
  })
  await entregarEnMovil(
    "Fuerza.pdf",
    contenido,
    { isAvailableAsync: mockDisponible, shareAsync: mockCompartir },
    operacion.signal,
  )
  expect(mockEscribir).toHaveBeenCalledTimes(1)
  expect(mockBorrar).toHaveBeenCalledTimes(1)
  expect(mockCompartir).not.toHaveBeenCalled()
  expect(mockPrevisualizar).not.toHaveBeenCalled()
})
it("si se abandona la pantalla antes de entregar, ni crea el archivo ni abre el visor", async () => {
  const operacion = new AbortController()
  operacion.abort()
  await entregarEnMovil("Fuerza.pdf", contenido, null, operacion.signal)
  expect(mockEscribir).not.toHaveBeenCalled()
  expect(mockPrevisualizar).not.toHaveBeenCalled()
  jest.replaceProperty(Platform, "OS", "web")
  const crear = jest.spyOn(URL, "createObjectURL")
  await entregarPdf("Fuerza", contenido, operacion.signal)
  expect(crear).not.toHaveBeenCalled()
})
it("si falla la escritura local, la carpeta se elimina de inmediato", async () => {
  mockEscribir.mockRejectedValueOnce(new Error("sin espacio"))
  await expect(entregarEnMovil("Fuerza.pdf", contenido, null)).rejects.toThrow("sin espacio")
  expect(mockBorrar).toHaveBeenCalledTimes(1)
  expect(mockCompartir).not.toHaveBeenCalled()
  expect(mockPrevisualizar).not.toHaveBeenCalled()
})
