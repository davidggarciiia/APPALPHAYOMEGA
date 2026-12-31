import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { AppState, Linking, Share, type AppStateStatus } from "react-native"
import type { ConexionesIa, ConexionIa } from "@alpha-omega/shared"

import RutaConectaIa from "../../app/conecta-ia"
import { ErrorDelServidor, ErrorDePermiso, ErrorDeRed } from "../lib/http"
import { useSesion } from "../sesion"
import { ConectaIa } from "./conecta-ia"
import { EJEMPLOS, GUIAS, PRESENTACION, PRIVACIDAD, resumenDeConexion } from "./textos"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))
const mockDireccion = { directa: true }
jest.mock("./compartir-direccion", () => {
  const real = jest.requireActual<typeof import("./compartir-direccion")>("./compartir-direccion")
  return {
    get COPIA_DIRECTA() {
      return mockDireccion.directa
    },
    llevarseDireccion: (direccion: string) =>
      mockDireccion.directa
        ? navigator.clipboard.writeText(direccion)
        : real.llevarseDireccion(direccion),
  }
})

const DIRECCION = "https://api.pruebas.example/mcp"
const CLAUDE: ConexionIa = {
  id: "10000000-0000-4000-8000-000000000001",
  ia: "claude",
  conectadaEn: "2026-12-31T08:00:00.000Z",
  usadaEn: "2026-12-31T10:00:00.000Z",
}
const CHATGPT: ConexionIa = {
  ...CLAUDE,
  id: "10000000-0000-4000-8000-000000000002",
  ia: "chatgpt",
}

let guardadas: ConexionIa[]
let fallar: ((metodo: string) => Error | undefined) | undefined
const pedir = jest.fn(
  async (ruta: string, _esquema: unknown, opciones: RequestInit = {}): Promise<unknown> => {
    const metodo = opciones.method ?? "GET"
    const error = fallar?.(metodo)
    if (error) throw error
    if (metodo === "DELETE") {
      const id = ruta.split("/")[2]
      guardadas = guardadas.filter((c) => c.id !== id)
      return null
    }
    return { direccion: DIRECCION, conexiones: guardadas } satisfies ConexionesIa
  },
)
const copiar = jest.fn<Promise<void>, [string]>()
let actividad: ((fase: AppStateStatus) => void)[]
const volverALaApp = (): Promise<void> =>
  act(async () => actividad.forEach((avisar) => avisar("active")))
const vista = (rol: "entrenador" | "nutricionista" = "entrenador"): React.JSX.Element => (
  <ConectaIa pedir={pedir as never} rol={rol} />
)
const pulsar = async (nombre: string): Promise<void> => {
  await fireEvent.press(await screen.findByRole("button", { name: nombre }))
}

beforeEach(() => {
  guardadas = []
  fallar = undefined
  actividad = []
  mockDireccion.directa = true
  AppState.currentState = "active"
  jest.spyOn(AppState, "addEventListener").mockImplementation((_tipo, avisar) => {
    actividad.push(avisar as (fase: AppStateStatus) => void)
    return { remove: () => (actividad = actividad.filter((otro) => otro !== avisar)) }
  })
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined)
  copiar.mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copiar },
  })
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it("explica para qué sirve, enseña la dirección y no ocupa sitio con conexiones que no hay", async () => {
  await render(vista())
  expect(await screen.findByText(DIRECCION)).toHaveProp("selectable", true)
  for (const ejemplo of EJEMPLOS.entrenador) expect(screen.getByText(ejemplo)).toBeOnTheScreen()
  expect(screen.getByText(/Las fotos, nunca/)).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: /^Desconectar/ })).toBeNull()
  expect(pedir).toHaveBeenCalledWith("/conexiones-ia", expect.anything(), expect.anything())
})

it("al nutricionista le propone frases de su trabajo", async () => {
  await render(vista("nutricionista"))
  expect(await screen.findByText(/Escribe una dieta/)).toBeOnTheScreen()
  expect(screen.queryByText(/leads/)).toBeNull()
})

it("copia la dirección, lo confirma y vuelve a su texto", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] })
  await render(vista())
  await pulsar("Copiar dirección")
  expect(copiar).toHaveBeenCalledWith(DIRECCION)
  expect(await screen.findByRole("button", { name: "Copiada" })).toBeOnTheScreen()
  expect(screen.getByText(/Ahora pégala en tu IA/)).toHaveProp("accessibilityLiveRegion", "polite")
  await act(async () => jest.advanceTimersByTime(3_000))
  expect(screen.getByRole("button", { name: "Copiar dirección" })).toBeOnTheScreen()
})

it("si no se puede copiar, dice cómo hacerlo a mano y no lo da por copiado", async () => {
  copiar.mockRejectedValue(new Error("sin permiso"))
  await render(vista())
  await pulsar("Copiar dirección")
  expect(await screen.findByRole("alert")).toHaveTextContent(/cópiala a mano/)
  expect(screen.queryByText(/^Copiada|Ya la tienes/)).toBeNull()
})

it("en el móvil abre el menú de compartir y no dice que la ha copiado", async () => {
  mockDireccion.directa = false
  const compartir = jest
    .spyOn(Share, "share")
    .mockResolvedValue({ action: "sharedAction", activityType: undefined })
  await render(vista())
  await pulsar("Compartir dirección")
  expect(compartir).toHaveBeenCalledWith({ url: DIRECCION })
  expect(screen.queryByText(/^Copiada|Ya la tienes/)).toBeNull()
})

it("empieza por Claude y en ChatGPT dice antes que nada que una cuenta personal no sirve", async () => {
  await render(vista())
  expect(await screen.findByRole("tab", { name: "Claude" })).toBeSelected()
  expect(screen.getByText(/^Recomendada: sirve cualquier cuenta/)).toBeOnTheScreen()
  expect(screen.getByText("Añadir conector personalizado")).toBeOnTheScreen()
  await pulsar("Abrir Claude")
  expect(Linking.openURL).toHaveBeenLastCalledWith("https://claude.ai/customize/connectors")

  await fireEvent.press(screen.getByRole("tab", { name: "ChatGPT" }))
  expect(screen.getByText("Hoy no se puede con una cuenta personal")).toBeOnTheScreen()
  expect(screen.queryByText("Añadir conector personalizado")).toBeNull()
  await pulsar("Abrir ChatGPT")
  expect(Linking.openURL).toHaveBeenLastCalledWith("https://chatgpt.com/plugins")
})

it("si el navegador no se abre, deja escrita la página", async () => {
  jest.mocked(Linking.openURL).mockRejectedValue(new Error("sin navegador"))
  await render(vista())
  await pulsar("Abrir Claude")
  expect(await screen.findByRole("alert")).toHaveTextContent(/claude\.ai\/customize\/connectors/)
})

it("nuestros textos no llevan jerga: solo aparece al citar un botón de otra web", () => {
  const propios = [
    PRESENTACION,
    PRIVACIDAD,
    ...Object.values(EJEMPLOS).flat(),
    ...GUIAS.flatMap(({ condicion, pasos }) => [
      condicion.titulo,
      condicion.texto,
      ...pasos.map((paso) => paso.replace(/\*\*[^*]+\*\*/g, "")),
    ]),
  ].join(" ")
  expect(propios).not.toMatch(/\b(mcp|oauth|token|servidor|api)\b/i)
  for (const { pasos } of GUIAS) expect(pasos.length).toBeLessThanOrEqual(4)
})

it("al volver de la IA aparece conectada sin tocar nada", async () => {
  await render(vista())
  await screen.findByText(DIRECCION)
  guardadas = [CLAUDE]
  await volverALaApp()
  expect(await screen.findByRole("header", { name: "Claude" })).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Desconectar Claude" })).toBeOnTheScreen()
})

it("dice desde cuándo está conectada, en el día de Madrid, y cuándo se usó", () => {
  const ahora = Date.parse("2026-12-31T12:00:00Z")
  expect(resumenDeConexion(CLAUDE, ahora)).toBe("Conectada el 31 dic\nUsada hace 2 h")
  expect(resumenDeConexion({ ...CLAUDE, conectadaEn: "2026-12-30T23:30:00Z" }, ahora)).toMatch(
    /^Conectada el 31 dic/,
  )
})

it("desconectar pide confirmación y quita solo la elegida", async () => {
  guardadas = [CLAUDE, CHATGPT]
  await render(vista())
  await pulsar("Desconectar Claude")
  expect(screen.getByRole("header", { name: "¿Desconectar Claude?" })).toBeOnTheScreen()
  await pulsar("Cancelar")
  expect(guardadas).toHaveLength(2)

  await pulsar("Desconectar Claude")
  await pulsar("Desconectar")
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Desconectar Claude" })).toBeNull(),
  )
  expect(guardadas).toEqual([CHATGPT])
  expect(screen.getByRole("button", { name: "Desconectar ChatGPT" })).toBeOnTheScreen()
})

it("si no se puede desconectar lo dice y sigue conectada; si ya no estaba, la retira", async () => {
  guardadas = [CLAUDE]
  await render(vista())
  await pulsar("Desconectar Claude")
  fallar = (metodo) => (metodo === "DELETE" ? new ErrorDeRed("sin red") : undefined)
  await pulsar("Desconectar")
  expect(await screen.findByRole("alert")).toHaveTextContent(/Revisa tu conexión/)
  expect(guardadas).toEqual([CLAUDE])

  fallar = (metodo) => (metodo === "DELETE" ? new ErrorDelServidor(404) : undefined)
  await pulsar("Desconectar")
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Desconectar Claude" })).toBeNull(),
  )
})

it("sin conexión deja reintentar, y un fallo posterior conserva lo que ya se veía", async () => {
  fallar = () => new ErrorDeRed("sin red")
  await render(vista())
  expect(await screen.findByRole("alert")).toHaveTextContent(/Revisa tu conexión/)
  expect(screen.queryByText(DIRECCION)).toBeNull()
  fallar = undefined
  await pulsar("Reintentar")
  expect(await screen.findByText(DIRECCION)).toBeOnTheScreen()

  fallar = () => new ErrorDeRed("sin red")
  await volverALaApp()
  expect(await screen.findByRole("alert")).toBeOnTheScreen()
  expect(screen.getByText(DIRECCION)).toBeOnTheScreen()
})

it("sin permiso no deja nada a la vista ni ofrece insistir", async () => {
  guardadas = [CLAUDE]
  await render(vista())
  await screen.findByText(DIRECCION)
  fallar = () => new ErrorDePermiso()
  await volverALaApp()
  expect(await screen.findByText(/No tienes permiso/)).toBeOnTheScreen()
  expect(screen.queryByText(DIRECCION)).toBeNull()
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
})

it("mientras carga lo anuncia una sola vez", async () => {
  pedir.mockReturnValueOnce(new Promise(() => undefined))
  await render(vista())
  expect(screen.getAllByRole("progressbar")).toHaveLength(1)
  expect(screen.getByRole("progressbar", { name: "Cargando tu conexión" })).toBeOnTheScreen()
})

it("la ruta solo se abre a entrenador y nutricionista", async () => {
  const como = (rol: string): void => {
    jest.mocked(useSesion).mockReturnValue({
      estado: { fase: "dentro", usuario: { id: rol, rol } },
      pedir,
    } as unknown as ReturnType<typeof useSesion>)
  }
  como("cliente")
  const pantalla = await render(<RutaConectaIa />)
  expect(screen.getByRole("alert")).toHaveTextContent(/cuenta de entrenador o de nutricionista/)
  como("empleado")
  await pantalla.rerender(<RutaConectaIa />)
  expect(screen.getByRole("alert")).toBeOnTheScreen()
  expect(pedir).not.toHaveBeenCalled()
  como("nutricionista")
  await pantalla.rerender(<RutaConectaIa />)
  expect(await screen.findByText(/Escribe una dieta/)).toBeOnTheScreen()
  como("entrenador")
  await pantalla.rerender(<RutaConectaIa />)
  expect(await screen.findByText(/plan de fuerza/)).toBeOnTheScreen()
})
