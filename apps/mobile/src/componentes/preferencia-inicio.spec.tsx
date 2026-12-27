import * as SecureStore from "expo-secure-store"
import { act, renderHook } from "@testing-library/react-native"
import { guardarModoInicio, useModoInicial } from "./preferencia-inicio"

jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }))
const lectura = jest.mocked(SecureStore.getItemAsync)
const escritura = jest.mocked(SecureStore.setItemAsync)

afterEach(() => {
  jest.useRealTimers()
})

it.each([null, "otro", "completo"])(
  "conserva la presentación completa cuando el ajuste es %s",
  async (valor) => {
    lectura.mockResolvedValue(valor)
    const { result } = await renderHook(useModoInicial)
    expect(result.current).toBe("completo")
  },
)

it("el modo rápido se guarda en el dispositivo y se aplica en el próximo arranque", async () => {
  escritura.mockResolvedValue()
  await guardarModoInicio("rapido")
  expect(escritura).toHaveBeenCalledWith("alphaomega.inicio", "rapido")
  lectura.mockResolvedValue("rapido")
  const { result } = await renderHook(useModoInicial)
  expect(result.current).toBe("rapido")
  expect(lectura).toHaveBeenCalledWith("alphaomega.inicio")
})

it("tolera el almacén no disponible al abrir pero avisa si no se puede guardar", async () => {
  lectura.mockRejectedValue(new Error("lectura"))
  escritura.mockRejectedValue(new Error("escritura"))
  const { result } = await renderHook(useModoInicial)
  expect(result.current).toBe("completo")
  await expect(guardarModoInicio("rapido")).rejects.toThrow("escritura")
})

it("una lectura colgada no retrasa la sesión ni puede volver a activar el vídeo", async () => {
  jest.useFakeTimers()
  let resolver = (_: string): void => undefined
  lectura.mockReturnValue(
    new Promise((res) => {
      resolver = res
    }),
  )
  const { result } = await renderHook(useModoInicial)
  expect(result.current).toBeNull()
  await act(async () => {
    await jest.advanceTimersByTimeAsync(320)
  })
  expect(result.current).toBe("rapido")
  await act(async () => resolver("completo"))
  expect(result.current).toBe("rapido")
})
