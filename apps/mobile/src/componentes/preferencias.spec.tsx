import * as SecureStore from "expo-secure-store"
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { Preferencias } from "./preferencias"

jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const ajuste = () => screen.getByRole("button", { name: /Animación de inicio/ })
const rapido = () => screen.getByRole("radio", { name: /Inicio rápido/ })
const completo = () => screen.getByRole("radio", { name: /Vídeo completo/ })
const guardar = jest.mocked(SecureStore.setItemAsync)
const leer = jest.mocked(SecureStore.getItemAsync)
it("permite elegir el inicio rápido y conserva la selección al volver a abrir el panel", async () => {
  leer.mockResolvedValue(null)
  guardar.mockResolvedValue()
  await render(<Preferencias />)
  await fireEvent.press(ajuste())
  expect(completo()).toBeChecked()
  await fireEvent.press(rapido())
  await waitFor(() => expect(screen.queryByRole("radio")).toBeNull())
  expect(guardar).toHaveBeenCalledWith("alphaomega.inicio", "rapido")
  expect(ajuste()).toHaveProp("accessibilityLabel", "Animación de inicio, Rápida")
  await fireEvent.press(ajuste())
  expect(rapido()).toBeChecked()
  await fireEvent.press(rapido())
  expect(guardar).toHaveBeenCalledTimes(1)
})
it("ante un fallo de escritura mantiene el modo activo y deja reintentar", async () => {
  leer.mockResolvedValue("rapido")
  guardar.mockRejectedValueOnce(new Error("sin acceso")).mockResolvedValue()
  await render(<Preferencias />)
  await fireEvent.press(ajuste())
  await fireEvent.press(completo())
  expect(await screen.findByRole("alert")).toHaveTextContent(/preferencia/)
  expect(rapido()).toBeChecked()
  await fireEvent.press(completo())
  await waitFor(() => expect(screen.queryByRole("radio")).toBeNull())
  expect(guardar).toHaveBeenCalledTimes(2)
  expect(ajuste()).toHaveProp("accessibilityLabel", "Animación de inicio, Completa")
})
