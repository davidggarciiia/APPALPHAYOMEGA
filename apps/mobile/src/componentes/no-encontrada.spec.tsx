import { fireEvent, render, screen } from "@testing-library/react-native"
import NoEncontrada from "../../app/+not-found"

const mockReplace = jest.fn()
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: mockReplace }) }))

it("una ruta que no existe lo explica y devuelve al inicio", async () => {
  await render(<NoEncontrada />)
  expect(screen.getByText("No la encontramos")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Volver al inicio" }))
  expect(mockReplace).toHaveBeenCalledWith("/")
})
