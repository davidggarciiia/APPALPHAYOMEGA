import { fireEvent, render, screen } from "@testing-library/react-native"
import EditarDieta from "../../app/nutricion/cliente/[id]/editar"

const mockUsuario = { id: "profesional-a", rol: "nutricionista" }
const mockApi = { guardar: jest.fn() }
jest.mock("../sesion", () => ({
  useSesion: () => ({ estado: { fase: "dentro", usuario: mockUsuario } }),
}))
jest.mock("./api", () => ({ useNutricion: () => mockApi }))
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "20000000-0000-4000-8000-000000000000", origen: "nueva" }),
  useRouter: () => ({ canGoBack: () => true, back: jest.fn() }),
}))
jest.mock("expo-crypto", () => ({
  randomUUID: () => jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID(),
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual<typeof import("react-native")>("react-native").View,
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))

it("el cambio de profesional limpia la edición local aunque la ruta apunte al mismo cliente", async () => {
  const vista = await render(<EditarDieta />)
  await fireEvent.changeText(screen.getByLabelText("Nombre de la dieta"), "Borrador local")
  mockUsuario.id = "profesional-b"
  await vista.rerender(<EditarDieta />)
  expect(screen.queryByDisplayValue("Borrador local")).toBeNull()
  expect(screen.getByLabelText("Nombre de la dieta")).toHaveDisplayValue("")
  expect(mockApi.guardar).not.toHaveBeenCalled()
  mockUsuario.rol = "cliente"
  await vista.rerender(<EditarDieta />)
  expect(screen.queryByLabelText("Nombre de la dieta")).toBeNull()
  expect(mockApi.guardar).not.toHaveBeenCalled()
})
