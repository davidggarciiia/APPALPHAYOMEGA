import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { useLocalSearchParams } from "expo-router"
import { AccessibilityInfo, StyleSheet } from "react-native"

import Activar from "../../app/activar"
import Login from "../../app/login"
import { useSesion } from "../sesion"
import { activarCuenta, ErrorDelServidor } from "./api"

const mockReplace = jest.fn()
jest.mock("expo-router", () => ({
  useLocalSearchParams: jest.fn(),
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react")
  return {
    ...jest.requireActual("react-native-reanimated/mock"),
    useSharedValue: (valor: unknown) => React.useState(() => ({ value: valor }))[0],
  }
})
jest.mock("./direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("./api", () => ({ ...jest.requireActual("./api"), activarCuenta: jest.fn() }))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const CONTRASENA = "Contrasena-segura-2026"

async function rellenarContrasenas(): Promise<void> {
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), CONTRASENA)
  await fireEvent.changeText(screen.getByLabelText("Repítela"), CONTRASENA)
}

describe("activar cuenta", () => {
  beforeEach(() => {
    mockReplace.mockClear()
    jest
      .mocked(useSesion)
      .mockReturnValue({ estado: { fase: "fuera" } } as ReturnType<typeof useSesion>)
    jest.mocked(useLocalSearchParams).mockReturnValue({ token: "token-del-correo" })
  })

  it("al activar confirma el éxito y deja entrar con un botón, sin saltar al login a ciegas", async () => {
    jest.mocked(activarCuenta).mockResolvedValue(undefined)
    await render(<Activar />)
    await rellenarContrasenas()
    await fireEvent.press(screen.getByRole("button", { name: "ACTIVAR MI CUENTA" }))
    expect(await screen.findByText("Cuenta activada")).toBeOnTheScreen()
    expect(activarCuenta).toHaveBeenCalledWith("token-del-correo", CONTRASENA)
    expect(mockReplace).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: "ENTRAR" }))
    expect(mockReplace).toHaveBeenCalledWith("/login")
  })

  it("lleva el correo del enlace, y solo el correo, al login ya escrito", async () => {
    jest.mocked(activarCuenta).mockResolvedValue(undefined)
    jest.mocked(useLocalSearchParams).mockReturnValue({
      token: "token-del-correo",
      email: "lucia@prueba.local",
    })
    await render(<Activar />)
    await rellenarContrasenas()
    await fireEvent.press(screen.getByRole("button", { name: "ACTIVAR MI CUENTA" }))
    await screen.findByText("Cuenta activada")
    await fireEvent.press(screen.getByRole("button", { name: "ENTRAR" }))
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/login",
      params: { email: "lucia@prueba.local" },
    })
    expect(JSON.stringify(mockReplace.mock.calls)).not.toContain(CONTRASENA)
  })

  it("ignora un correo del enlace que no lo es", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ token: "t", email: "no-es-un-correo" })
    await render(<Activar />)
    await fireEvent.press(screen.getByRole("button", { name: "VOLVER A ENTRAR" }))
    expect(mockReplace).toHaveBeenCalledWith("/login")
  })

  it("con un enlace que ya no sirve explica el motivo y deja una salida", async () => {
    jest.mocked(activarCuenta).mockRejectedValue(new ErrorDelServidor(400))
    await render(<Activar />)
    await rellenarContrasenas()
    await fireEvent.press(screen.getByRole("button", { name: "ACTIVAR MI CUENTA" }))
    expect(await screen.findByText(/Este enlace ya no sirve/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "VOLVER A ENTRAR" }))
    expect(mockReplace).toHaveBeenCalledWith("/login")
  })

  it("sin token no es un callejón sin salida", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({})
    await render(<Activar />)
    expect(screen.getByText("Enlace incompleto")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "VOLVER A ENTRAR" }))
    expect(mockReplace).toHaveBeenCalledWith("/login")
  })

  it("dos «Go» seguidos del teclado envían una sola vez", async () => {
    let terminar = (): void => undefined
    jest.mocked(activarCuenta).mockImplementation(
      () =>
        new Promise<void>((resolver) => {
          terminar = resolver
        }),
    )
    await render(<Activar />)
    await rellenarContrasenas()
    const repetida = screen.getByLabelText("Repítela")
    await fireEvent(repetida, "submitEditing")
    await fireEvent(repetida, "submitEditing")
    await waitFor(() => expect(activarCuenta).toHaveBeenCalledTimes(1))
    terminar()
    expect(await screen.findByText("Cuenta activada")).toBeOnTheScreen()
  })
})

describe("entrar", () => {
  describe("posición al validar el formulario vacío", () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(async () => {
      await screen.unmount()
      jest.useRealTimers()
      jest.restoreAllMocks()
    })

    it.each([false, true])(
      "conserva ambos grupos sin desplazamiento tras 5 s y al repetir (movimiento reducido: %s)",
      async (reducido) => {
        jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(reducido)
        const entrar = jest.fn()
        jest.mocked(useSesion).mockReturnValue({
          entrar,
          sesionCaducada: false,
        } as unknown as ReturnType<typeof useSesion>)
        await render(<Login />)
        const iniciales = [
          screen.getByRole("header").parent,
          screen.getByLabelText("Correo").parent,
        ]

        for (let intento = 0; intento < 2; intento++) {
          await act(async () => {
            await fireEvent.press(screen.getByRole("button", { name: "ENTRAR" }))
          })
          expect(screen.getByText("Correo no válido")).toHaveProp("accessibilityRole", "alert")
          expect(screen.getByText("Escribe tu contraseña")).toHaveProp("accessibilityRole", "alert")
          await act(() => jest.advanceTimersByTime(5000))

          expect(screen.getByRole("header")).toBeOnTheScreen()
          expect(screen.getByLabelText("Correo")).toBeOnTheScreen()
          expect(screen.getByLabelText("Contraseña")).toBeOnTheScreen()
          const grupos = [screen.getByRole("header").parent, screen.getByLabelText("Correo").parent]
          grupos.forEach((grupo, indice) => {
            expect(grupo).toBe(iniciales[indice])
            expect(StyleSheet.flatten(grupo?.props.style)?.transform).toBeUndefined()
            for (const propiedad of ["entering", "exiting", "layout"])
              expect(grupo?.props[propiedad]).toBeUndefined()
          })
        }
        expect(entrar).not.toHaveBeenCalled()
      },
    )
  })

  it("explica que la cuenta la crea el entrenador", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({})
    jest.mocked(useSesion).mockReturnValue({
      entrar: jest.fn(),
      sesionCaducada: false,
    } as unknown as ReturnType<typeof useSesion>)
    await render(<Login />)
    expect(screen.getByText(/Tu entrenador crea tu cuenta/)).toBeOnTheScreen()
  })

  it("trae el correo ya escrito tras activar la cuenta y nunca la contraseña", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({
      email: "lucia@prueba.local",
      contrasena: "no-debe-aparecer",
    })
    jest.mocked(useSesion).mockReturnValue({
      entrar: jest.fn(),
      sesionCaducada: false,
    } as unknown as ReturnType<typeof useSesion>)
    await render(<Login />)
    expect(screen.getByLabelText("Correo")).toHaveProp("value", "lucia@prueba.local")
    expect(screen.getByLabelText("Contraseña")).toHaveProp("value", "")
  })

  it("no escribe en el campo un parámetro de correo que no lo es", async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ email: "<script>" })
    jest.mocked(useSesion).mockReturnValue({
      entrar: jest.fn(),
      sesionCaducada: false,
    } as unknown as ReturnType<typeof useSesion>)
    await render(<Login />)
    expect(screen.getByLabelText("Correo")).toHaveProp("value", "")
  })

  it("permite ver y ocultar la contraseña sin perder lo escrito", async () => {
    jest.mocked(useSesion).mockReturnValue({
      entrar: jest.fn(),
      sesionCaducada: false,
    } as unknown as ReturnType<typeof useSesion>)
    await render(<Login />)
    const contrasena = screen.getByLabelText("Contraseña")
    await fireEvent.changeText(contrasena, "Mi contraseña")
    expect(contrasena).toHaveProp("secureTextEntry", true)
    await fireEvent.press(screen.getByRole("button", { name: "Mostrar contraseña" }))
    expect(screen.getByDisplayValue("Mi contraseña")).toHaveProp("secureTextEntry", false)
    await fireEvent.press(screen.getByRole("button", { name: "Ocultar contraseña" }))
    expect(screen.getByDisplayValue("Mi contraseña")).toHaveProp("secureTextEntry", true)
    expect(screen.getByLabelText("Correo")).toHaveProp("keyboardType", "email-address")
    expect(screen.getByPlaceholderText("Correo")).toBeOnTheScreen()
    expect(screen.getByPlaceholderText("Contraseña")).toBeOnTheScreen()
    expect(screen.queryByText("TRAINING")).toBeNull()
  })

  it("dos «Go» seguidos del teclado entran una sola vez", async () => {
    let terminar = (): void => undefined
    const entrar = jest.fn(
      () =>
        new Promise<void>((resolver) => {
          terminar = resolver
        }),
    )
    jest.mocked(useSesion).mockReturnValue({
      entrar,
      sesionCaducada: false,
    } as unknown as ReturnType<typeof useSesion>)
    await render(<Login />)
    await fireEvent.changeText(screen.getByLabelText("Correo"), "cliente@prueba.local")
    await fireEvent.changeText(screen.getByLabelText("Contraseña"), "cualquiera")
    const contrasena = screen.getByLabelText("Contraseña")
    await fireEvent(contrasena, "submitEditing")
    await fireEvent(contrasena, "submitEditing")
    await waitFor(() => expect(entrar).toHaveBeenCalledTimes(1))
    await act(() => terminar())
  })
})
