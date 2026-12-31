import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { useLocalSearchParams } from "expo-router"
import { AppState, type AppStateStatus } from "react-native"
import Activar from "../../app/activar"
import Recuperar from "../../app/recuperar"
import Restablecer from "../../app/restablecer"
import {
  activarCuenta,
  pedirEnlaceDeRecuperacion,
  restablecerContrasena,
  ErrorDelServidor,
  ErrorDeRed,
} from "../lib/api"
import { useSesion } from "../sesion"

const mockReplace = jest.fn()
const mockBack = jest.fn()
const mockPuedeVolver = jest.fn()
jest.mock("expo-router", () => ({
  useLocalSearchParams: jest.fn(),
  useRouter: () => ({ replace: mockReplace, back: mockBack, canGoBack: mockPuedeVolver }),
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({
  ...jest.requireActual("../lib/api"),
  activarCuenta: jest.fn(),
  pedirEnlaceDeRecuperacion: jest.fn(),
  restablecerContrasena: jest.fn(),
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const clave = "Prueba de enlace 2026"
const token = "enlace-de-prueba"
const entrar = (name: string) => fireEvent.press(screen.getByRole("button", { name }))
const campo = (etiqueta: string) => screen.getByLabelText(etiqueta)
const escribir = (etiqueta: string, valor: string) => fireEvent.changeText(campo(etiqueta), valor)
const rellenar = async () => {
  await escribir("Contraseña", clave)
  await escribir("Repítela", clave)
}
beforeEach(() => {
  mockPuedeVolver.mockReturnValue(false)
  jest
    .mocked(useSesion)
    .mockReturnValue({ estado: { fase: "fuera" } } as ReturnType<typeof useSesion>)
  jest.mocked(useLocalSearchParams).mockReturnValue({ token })
  jest.mocked(activarCuenta).mockResolvedValue(undefined)
  jest.mocked(pedirEnlaceDeRecuperacion).mockResolvedValue(undefined)
  jest.mocked(restablecerContrasena).mockResolvedValue(undefined)
})

describe.each([
  ["Activar", Activar, activarCuenta, "Activar mi cuenta", "Cuenta activada"],
  [
    "Restablecer",
    Restablecer,
    restablecerContrasena,
    "Cambiar mi contraseña",
    "Contraseña cambiada",
  ],
] as const)("%s", (nombre, Pantalla, enviar, accion, exito) => {
  it.each([undefined, "", "  ", ["uno", "dos"], "a".repeat(501)])(
    "rechaza localmente enlaces ausentes, ambiguos o fuera de contrato %#",
    async (valor) => {
      jest.mocked(useLocalSearchParams).mockReturnValue(valor === undefined ? {} : { token: valor })
      await render(<Pantalla />)
      expect(screen.getByRole("header", { name: "Enlace incompleto" })).toBeOnTheScreen()
      expect(screen.queryByLabelText("Contraseña")).toBeNull()
      expect(enviar).not.toHaveBeenCalled()
      if (nombre === "Restablecer") {
        await entrar("Pedir otro enlace")
        expect(mockReplace).toHaveBeenCalledWith("/recuperar")
      }
    },
  )

  it("comprueba la longitud, la coincidencia y el teclado sin enviar una contraseña inválida", async () => {
    await render(<Pantalla />)
    expect(campo("Contraseña")).toHaveProp("returnKeyType", "next")
    expect(campo("Contraseña")).toHaveProp("secureTextEntry", true)
    expect(campo("Repítela")).toHaveProp("autoComplete", "new-password")
    await escribir("Contraseña", "corta")
    await escribir("Repítela", "otra")
    await entrar(accion)
    expect(await screen.findByText(/Usa al menos 10 caracteres/)).toBeOnTheScreen()
    expect(screen.getByText("Las dos contraseñas no coinciden")).toBeOnTheScreen()
    expect(enviar).not.toHaveBeenCalled()
    await rellenar()
    expect(await screen.findByText("Las contraseñas coinciden")).toBeOnTheScreen()
  })

  it("permite comprobar lo escrito y vuelve a ocultarlo al pasar a segundo plano", async () => {
    let cambiar!: (estado: AppStateStatus) => void
    const escucha = jest.spyOn(AppState, "addEventListener").mockImplementation((_evento, fn) => {
      cambiar = fn
      return { remove: jest.fn() }
    })
    try {
      await render(<Pantalla />)
      await rellenar()
      await entrar("Mostrar contraseñas")
      expect(campo("Contraseña")).toHaveProp("secureTextEntry", false)
      expect(campo("Repítela")).toHaveProp("secureTextEntry", false)
      await act(async () => cambiar("background"))
      expect(campo("Contraseña")).toHaveProp("secureTextEntry", true)
      expect(campo("Repítela")).toHaveProp("secureTextEntry", true)
    } finally {
      escucha.mockRestore()
    }
  })

  it("al corregir la primera clave no mantiene errores de coincidencia obsoletos", async () => {
    await render(<Pantalla />)
    await escribir("Contraseña", clave)
    await escribir("Repítela", "corta")
    await entrar(accion)
    expect(await screen.findByText(/no coinciden/)).toBeOnTheScreen()
    await escribir("Contraseña", "corta")
    expect(await screen.findByText(/Usa al menos 10 caracteres/)).toBeOnTheScreen()
    expect(screen.queryByText(/no coinciden/)).toBeNull()
    expect(screen.queryByText("Las contraseñas coinciden")).toBeNull()
    await escribir("Contraseña", "b".repeat(201))
    await escribir("Repítela", "b".repeat(201))
    await entrar(accion)
    expect(await screen.findByText("Usa como máximo 200 caracteres.")).toBeOnTheScreen()
    expect(enviar).not.toHaveBeenCalled()
  })

  it("si hay una sesión abierta no conduce desde el enlace a una cuenta distinta", async () => {
    jest
      .mocked(useSesion)
      .mockReturnValue({ estado: { fase: "dentro" } } as ReturnType<typeof useSesion>)
    await render(<Pantalla />)
    await rellenar()
    await entrar(accion)
    expect(await screen.findByRole("header", { name: exito })).toBeOnTheScreen()
    expect(screen.getByText(/Para usar otra cuenta/)).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull()
    await entrar("Ir a mi perfil")
    expect(mockReplace).toHaveBeenCalledWith("/perfil")
  })

  it("una caída del servidor no invalida el enlace ni pierde los datos", async () => {
    jest.mocked(enviar).mockRejectedValueOnce(new ErrorDelServidor(503))
    await render(<Pantalla />)
    await rellenar()
    await entrar(accion)
    expect(await screen.findByRole("alert")).toHaveTextContent(/Inténtalo de nuevo/)
    expect(campo("Contraseña")).toHaveProp("value", clave)
    await entrar(accion)
    expect(await screen.findByRole("header", { name: exito })).toBeOnTheScreen()
    await entrar("Entrar")
    expect(mockReplace).toHaveBeenCalledWith("/login")
    expect(JSON.stringify(mockReplace.mock.calls)).not.toContain(clave)
    expect(JSON.stringify(mockReplace.mock.calls)).not.toContain(token)
  })

  it("si el servidor rechaza el enlace no vuelve a pedir una clave con el mismo token", async () => {
    jest.mocked(enviar).mockRejectedValueOnce(new ErrorDelServidor(400))
    await render(<Pantalla />)
    await rellenar()
    await entrar(accion)
    expect(await screen.findByText(/Este enlace ya no sirve/)).toBeOnTheScreen()
    expect(screen.queryByLabelText("Repítela")).toBeNull()
    if (nombre === "Restablecer") {
      await entrar("Pedir otro enlace")
      expect(mockReplace).toHaveBeenCalledWith("/recuperar")
    }
  })

  it("un nuevo enlace borra la entrada anterior e ignora confirmaciones tardías", async () => {
    let resolver!: () => void
    jest.mocked(enviar).mockReturnValueOnce(
      new Promise<void>((ok) => {
        resolver = ok
      }),
    )
    const vista = await render(<Pantalla />)
    await rellenar()
    await fireEvent(campo("Repítela"), "submitEditing")
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1))
    jest.mocked(useLocalSearchParams).mockReturnValue({ token: "otro" })
    await vista.rerender(<Pantalla />)
    await act(async () => resolver())
    expect(screen.queryByText(exito)).toBeNull()
    expect(campo("Contraseña")).toHaveProp("value", "")
    expect(campo("Repítela")).toHaveProp("value", "")
  })
})

it("el restablecimiento informa del cierre de sesión y protege envíos duplicados", async () => {
  let fin!: () => void
  jest.mocked(restablecerContrasena).mockReturnValueOnce(
    new Promise<void>((ok) => {
      fin = ok
    }),
  )
  await render(<Restablecer />)
  expect(screen.getByText(/se cerrarán tus sesiones/)).toBeOnTheScreen()
  await rellenar()
  await fireEvent(campo("Repítela"), "submitEditing")
  await fireEvent(campo("Repítela"), "submitEditing")
  expect(restablecerContrasena).toHaveBeenCalledWith(token, clave)
  expect(restablecerContrasena).toHaveBeenCalledTimes(1)
  await act(async () => fin())
  expect(await screen.findByText("Contraseña cambiada")).toBeOnTheScreen()
})

it("la recuperación confirma sin revelar la existencia de la cuenta y permite corregir el correo", async () => {
  await render(<Recuperar />)
  await escribir("Correo", "  Ana@prueba.local  ")
  await fireEvent(campo("Correo"), "submitEditing")
  expect(await screen.findByText("Mira tu correo")).toBeOnTheScreen()
  expect(screen.getByText(/Si existe una cuenta/)).toBeOnTheScreen()
  expect(screen.getByText("ana@prueba.local")).toBeOnTheScreen()
  expect(pedirEnlaceDeRecuperacion).toHaveBeenCalledWith("ana@prueba.local")
  await entrar("Corregir correo")
  expect(campo("Correo")).toHaveProp("value", "ana@prueba.local")
  expect(pedirEnlaceDeRecuperacion).toHaveBeenCalledTimes(1)
})

it("se puede volver al acceso desde la confirmación sin compartir la dirección escrita", async () => {
  await render(<Recuperar />)
  await escribir("Correo", "yo@prueba.local")
  await entrar("Enviarme el enlace")
  expect(await screen.findByText("Mira tu correo")).toBeOnTheScreen()
  await entrar("Entrar")
  expect(mockReplace).toHaveBeenCalledWith("/login")
})

it("la recuperación sin historial siempre tiene salida", async () => {
  await render(<Recuperar />)
  await entrar("Volver")
  expect(mockReplace).toHaveBeenCalledWith("/login")
  expect(mockBack).not.toHaveBeenCalled()
})

it("gestiona red y límite temporal sin revelar información de cuenta", async () => {
  jest
    .mocked(pedirEnlaceDeRecuperacion)
    .mockRejectedValueOnce(new ErrorDeRed())
    .mockRejectedValueOnce(new ErrorDelServidor(429))
  await render(<Recuperar />)
  await escribir("Correo", "ana@prueba.local")
  await entrar("Enviarme el enlace")
  expect(await screen.findByRole("alert")).toHaveTextContent(/conexión/)
  await entrar("Enviarme el enlace")
  expect(await screen.findByRole("alert")).toHaveTextContent(/Espera/)
  expect(campo("Correo")).toHaveProp("value", "ana@prueba.local")
})
