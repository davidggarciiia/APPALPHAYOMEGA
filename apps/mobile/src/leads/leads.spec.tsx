import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native"
import { AppState, Linking, Share, type AppStateStatus } from "react-native"
import type { ActualizarLead, EstadoLead, Lead, ListadoLeads } from "@alpha-omega/shared"

import RutaLeads from "../../app/leads"
import { ErrorDePermiso, ErrorDePeticion, ErrorDeRed } from "../lib/http"
import { useSesion } from "../sesion"
import { altaCreada, datosDeAlta } from "./alta-desde-lead"
import { BandejaLeads } from "./leads"

let mockVisita = 0
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (efecto: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import("react")>("react")
    useEffect(efecto, [efecto, mockVisita])
  },
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const lead = (n: number, cambios: Partial<Lead> = {}): Lead => ({
  id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  nombre: `Persona ${n}`,
  telefono: "+34612345678",
  intereses: ["prueba"],
  nivel: null,
  edad: null,
  origen: null,
  campana: null,
  estado: "nuevo",
  nota: null,
  creadoEn: new Date(Date.UTC(2026, 11, 31, 10) - n * 3_600_000).toISOString(),
  contactadoEn: null,
  ...cambios,
})
const LARA = lead(1, {
  nombre: "Lara Gómez",
  intereses: ["prueba", "nutricion"],
  nivel: "principiante",
  edad: 34,
  origen: "ig",
})
const LUIS = lead(2, { nombre: "Luis" })

/** Un servidor de verdad en pequeño: así las pruebas miran lo que queda guardado. */
let guardados: Lead[]
let porPagina: number
let fallar: ((metodo: string, ruta: string) => Error | undefined) | undefined
const pedir = jest.fn(
  async (ruta: string, _esquema: unknown, opciones: RequestInit = {}): Promise<unknown> => {
    const metodo = opciones.method ?? "GET"
    const error = fallar?.(metodo, ruta)
    if (error) throw error
    const direccion = new URL(ruta, "http://api.test")
    const id = direccion.pathname.split("/")[2]
    if (metodo === "DELETE") {
      guardados = guardados.filter((l) => l.id !== id)
      return null
    }
    if (metodo === "PATCH") {
      const cambio = JSON.parse(String(opciones.body)) as ActualizarLead
      guardados = guardados.map((l) => (l.id === id ? { ...l, ...cambio } : l))
      return guardados.find((l) => l.id === id)
    }
    const cuenta = (estado: EstadoLead): number =>
      guardados.filter((l) => l.estado === estado).length
    const suyos = guardados.filter((l) => l.estado === direccion.searchParams.get("estado"))
    const desde = suyos.findIndex((l) => l.id === direccion.searchParams.get("despuesDe")) + 1
    return {
      leads: suyos.slice(desde, desde + porPagina),
      hayMas: suyos.length > desde + porPagina,
      recuento: {
        nuevo: cuenta("nuevo"),
        contactado: cuenta("contactado"),
        cliente: cuenta("cliente"),
        descartado: cuenta("descartado"),
      },
    } satisfies ListadoLeads
  },
)
const abrir = jest.fn()
const vista = (): React.JSX.Element => <BandejaLeads pedir={pedir as never} abrir={abrir} />
const guardado = ({ id }: Lead): Lead | undefined => guardados.find((l) => l.id === id)
const pulsar = async (nombre: string | RegExp): Promise<void> => {
  await fireEvent.press(await screen.findByRole("button", { name: nombre }))
}
const lecturas = (): string[] =>
  pedir.mock.calls.filter(([, , o]) => !o?.method).map(([ruta]) => ruta)
let actividad: ((fase: AppStateStatus) => void)[]
const pasarA = (fase: AppStateStatus): Promise<void> =>
  act(async () => actividad.forEach((avisar) => avisar(fase)))

beforeEach(() => {
  guardados = [LARA, LUIS]
  porPagina = 50
  fallar = undefined
  actividad = []
  AppState.currentState = "active"
  jest.spyOn(AppState, "addEventListener").mockImplementation((_tipo, avisar) => {
    actividad.push(avisar as (fase: AppStateStatus) => void)
    return { remove: () => (actividad = actividad.filter((otro) => otro !== avisar)) }
  })
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined)
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
  delete process.env.EXPO_PUBLIC_WEB_URL
})

it("muestra quién es, qué quiere y de dónde viene, con los nuevos por delante", async () => {
  jest.useFakeTimers({ now: new Date("2026-12-31T10:00:00Z"), doNotFake: ["queueMicrotask"] })
  await render(vista())
  const tarjeta = within(await screen.findByTestId(`lead-${LARA.id}`))
  expect(tarjeta.getByRole("header", { name: "Lara Gómez" })).toBeOnTheScreen()
  expect(tarjeta.getByText("Hace 1 h · Instagram")).toBeOnTheScreen()
  expect(tarjeta.getByText("Clase de prueba · Nutrición")).toBeOnTheScreen()
  expect(tarjeta.getByText("Principiante · 34 años")).toBeOnTheScreen()
  expect(screen.getAllByRole("header").map((h) => h.props.children)).toEqual(["Lara Gómez", "Luis"])
  expect(lecturas()).toEqual(["/leads?estado=nuevo"])
})

it("WhatsApp abre el saludo, pasa a contactado de un toque y se puede deshacer", async () => {
  await render(vista())
  await pulsar("WhatsApp a Lara Gómez")
  expect(Linking.openURL).toHaveBeenCalledWith(
    expect.stringMatching(/^https:\/\/wa\.me\/34612345678\?text=.*Lara/),
  )
  await waitFor(() => expect(guardado(LARA)?.estado).toBe("contactado"))
  expect(screen.getByRole("tab", { name: "Contactados · 1" })).toBeOnTheScreen()
  await waitFor(() => expect(screen.queryByText("Lara Gómez")).toBeNull())
  expect(screen.getByText("Lara pasa a Contactados")).toBeOnTheScreen()

  await pulsar("Deshacer")
  expect(await screen.findByText("Lara Gómez")).toBeOnTheScreen()
  await waitFor(() => expect(guardado(LARA)?.estado).toBe("nuevo"))
  expect(screen.getByRole("tab", { name: "Nuevos · 2" })).toBeOnTheScreen()
})

it("al volver de WhatsApp el plazo para deshacer empieza de nuevo", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] })
  await render(vista())
  await pulsar("WhatsApp a Lara Gómez")
  await pasarA("background")
  await act(async () => jest.advanceTimersByTime(60_000))
  await pasarA("active")
  expect(screen.getByRole("button", { name: "Deshacer" })).toBeEnabled()
  await act(async () => jest.advanceTimersByTime(5_200))
  expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull()
})

it("deshacer enseguida no adelanta al cambio que deshace", async () => {
  let soltar = (): void => undefined
  const normal = pedir.getMockImplementation()!
  await render(vista())
  await screen.findByText("Lara Gómez")
  pedir.mockImplementationOnce(async (...datos) => {
    await new Promise<void>((resolver) => (soltar = resolver))
    return normal(...datos)
  })
  await pulsar("WhatsApp a Lara Gómez")
  await pulsar("Deshacer")
  expect(guardado(LARA)?.estado).toBe("nuevo")
  await act(async () => soltar())
  await waitFor(() =>
    expect(
      pedir.mock.calls.filter(([, , o]) => o?.method === "PATCH").map(([, , o]) => o?.body),
    ).toEqual(['{"estado":"contactado"}', '{"estado":"nuevo"}']),
  )
  expect(guardado(LARA)?.estado).toBe("nuevo")
  expect(screen.getByText("Lara Gómez")).toBeOnTheScreen()
})

it("si el servidor no guarda el cambio, vuelve a su sitio, avisa y deja reintentar", async () => {
  await render(vista())
  await screen.findByText("Lara Gómez")
  fallar = (metodo) => (metodo === "PATCH" ? new ErrorDeRed("sin red") : undefined)
  await pulsar("WhatsApp a Lara Gómez")
  expect(await screen.findByRole("alert")).toHaveTextContent(/No hemos podido conectar/)
  expect(screen.getByRole("tab", { name: "Nuevos · 2" })).toBeOnTheScreen()
  expect(screen.getByText("Lara Gómez")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull()

  fallar = undefined
  await pulsar("Reintentar")
  await waitFor(() => expect(guardado(LARA)?.estado).toBe("contactado"))
  expect(Linking.openURL).toHaveBeenCalledTimes(1)
})

it("explica por qué no se puede reabrir a quien ya ha vuelto a escribir", async () => {
  guardados = [{ ...LARA, estado: "descartado" }]
  await render(vista())
  await fireEvent.press(await screen.findByRole("tab", { name: "Descartados · 1" }))
  await pulsar("Más opciones de Lara Gómez")
  fallar = (metodo) =>
    metodo === "PATCH"
      ? new ErrorDePeticion({
          statusCode: 409,
          codigo: "estado_incompatible",
          message: "Esta persona ya tiene otra solicitud abierta",
        })
      : undefined
  await pulsar("Volver a Nuevos")
  expect(await screen.findByRole("alert")).toHaveTextContent(/otra solicitud abierta/)
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
  expect(screen.getByRole("tab", { name: "Descartados · 1" })).toBeOnTheScreen()
})

it("si WhatsApp no se abre, el lead sigue siendo nuevo", async () => {
  jest.mocked(Linking.openURL).mockRejectedValue(new Error("sin app"))
  await render(vista())
  await pulsar("WhatsApp a Lara Gómez")
  expect(await screen.findByText("No se ha podido abrir WhatsApp.")).toBeOnTheScreen()
  await waitFor(() => expect(pedir).toHaveBeenCalledTimes(3))
  expect(guardado(LARA)?.estado).toBe("nuevo")
  expect(screen.getByText("Lara Gómez")).toBeOnTheScreen()
})

it("llamar marca el teléfono y no cambia el estado", async () => {
  await render(vista())
  await pulsar("Llamar a Luis")
  expect(Linking.openURL).toHaveBeenCalledWith("tel:+34612345678")
  expect(guardado(LUIS)?.estado).toBe("nuevo")
})

it("los filtros piden cada estado y al volver enseñan lo ya leído sin esperar", async () => {
  guardados = [LARA, { ...LUIS, estado: "descartado" }]
  await render(vista())
  await screen.findByText("Lara Gómez")
  await fireEvent.press(screen.getByRole("tab", { name: "Descartados · 1" }))
  expect(await screen.findByText("Luis")).toBeOnTheScreen()
  expect(screen.queryByText("Lara Gómez")).toBeNull()
  await fireEvent.press(screen.getByRole("tab", { name: "Clientes · 0" }))
  expect(await screen.findByText("Aún sin clientes")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("tab", { name: "Nuevos · 1" }))
  expect(screen.getByText("Lara Gómez")).toBeOnTheScreen()
  await waitFor(() =>
    expect(lecturas()).toEqual(
      ["nuevo", "descartado", "cliente", "nuevo"].map((estado) => `/leads?estado=${estado}`),
    ),
  )
})

it("pide otra página al llegar al final, y un fallo ahí conserva lo leído", async () => {
  porPagina = 2
  guardados = [LARA, LUIS, lead(3), lead(4), lead(5)]
  await render(vista())
  await screen.findByText("Lara Gómez")
  fallar = () => new ErrorDeRed("sin red")
  await fireEvent(screen.getByTestId("lista-leads"), "endReached")
  expect(await screen.findByRole("alert")).toBeOnTheScreen()
  expect(screen.getByText("Luis")).toBeOnTheScreen()
  fallar = undefined
  await pulsar("Reintentar")
  expect(await screen.findByText("Persona 4")).toBeOnTheScreen()
  await fireEvent(screen.getByTestId("lista-leads"), "endReached")
  expect(await screen.findByText("Persona 5")).toBeOnTheScreen()
  expect(lecturas().slice(1)).toEqual([
    `/leads?estado=nuevo&despuesDe=${LUIS.id}`,
    `/leads?estado=nuevo&despuesDe=${LUIS.id}`,
    `/leads?estado=nuevo&despuesDe=${lead(4).id}`,
  ])
  expect(screen.queryByRole("button", { name: "Cargar más leads" })).toBeNull()
})

it("borrar para siempre pide confirmación y, si falla, no borra nada", async () => {
  await render(vista())
  await pulsar("Más opciones de Lara Gómez")
  await pulsar("Borrar para siempre")
  expect(screen.getByRole("header", { name: "¿Borrar a Lara?" })).toBeOnTheScreen()
  expect(guardado(LARA)).toBeDefined()
  await pulsar("Cancelar")
  expect(screen.getByLabelText("Nota")).toBeOnTheScreen()

  await pulsar("Borrar para siempre")
  fallar = (metodo) => (metodo === "DELETE" ? new Error("500") : undefined)
  await pulsar("Borrar para siempre")
  expect(await screen.findByText("No se ha podido borrar.")).toBeOnTheScreen()
  expect(guardado(LARA)).toBeDefined()

  fallar = undefined
  await pulsar("Borrar para siempre")
  await waitFor(() => expect(guardado(LARA)).toBeUndefined())
  await waitFor(() => expect(screen.queryByTestId(`lead-${LARA.id}`)).toBeNull())
  expect(screen.getByRole("tab", { name: "Nuevos · 1" })).toBeOnTheScreen()
})

it("guarda la nota al cerrar la hoja y descarta con deshacer", async () => {
  await render(vista())
  await pulsar("Más opciones de Lara Gómez")
  await fireEvent.changeText(screen.getByLabelText("Nota"), " Llamar el <jueves> ")
  await pulsar("Cerrar")
  await waitFor(() => expect(guardado(LARA)?.nota).toBe("Llamar el jueves"))
  expect(within(screen.getByTestId(`lead-${LARA.id}`)).getByText("Llamar el jueves")).toBeTruthy()

  await pulsar("Más opciones de Lara Gómez")
  await pulsar("Descartar")
  await waitFor(() => expect(guardado(LARA)?.estado).toBe("descartado"))
  await pulsar("Deshacer")
  await waitFor(() =>
    expect(guardado(LARA)).toMatchObject({ estado: "nuevo", nota: "Llamar el jueves" }),
  )
})

it("da de alta sin poner datos en la dirección y al volver lo marca como cliente", async () => {
  const pantalla = await render(vista())
  await pulsar("Más opciones de Lara Gómez")
  await pulsar("Dar de alta")
  expect(abrir).toHaveBeenCalledWith({ pathname: "/cliente/nuevo", params: { lead: LARA.id } })
  expect(datosDeAlta(LARA.id)).toEqual({ nombre: "Lara", apellidos: "Gómez" })
  expect(datosDeAlta(undefined)).toBeNull()

  mockVisita++
  await pantalla.rerender(vista())
  expect(guardado(LARA)?.estado).toBe("nuevo")

  altaCreada(LARA.id)
  mockVisita++
  await pantalla.rerender(vista())
  expect(await screen.findByText("Lara ya es cliente")).toBeOnTheScreen()
  await waitFor(() => expect(guardado(LARA)?.estado).toBe("cliente"))
  await waitFor(() => expect(screen.queryByText("Lara Gómez")).toBeNull())
})

it("vacía explica qué llegará y comparte el formulario solo si sabe su dirección", async () => {
  guardados = []
  const compartir = jest
    .spyOn(Share, "share")
    .mockResolvedValue({ action: "sharedAction", activityType: undefined })
  const pantalla = await render(vista())
  expect(await screen.findByText(/rellenen el formulario/)).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Compartir formulario" })).toBeNull()
  await pantalla.unmount()

  process.env.EXPO_PUBLIC_WEB_URL = "https://app.test/"
  await render(vista())
  await pulsar("Compartir formulario")
  expect(compartir).toHaveBeenCalledWith({ url: "https://app.test/unete" })
})

it("sin conexión deja reintentar, y sin permiso no deja contactos a la vista", async () => {
  fallar = () => new ErrorDeRed("sin red")
  await render(vista())
  expect(await screen.findByRole("alert")).toHaveTextContent(/Revisa tu conexión/)
  fallar = undefined
  await pulsar("Reintentar")
  expect(await screen.findByText("Lara Gómez")).toBeOnTheScreen()

  fallar = () => new ErrorDePermiso()
  await pasarA("active")
  expect(await screen.findByText(/No tienes permiso/)).toBeOnTheScreen()
  expect(screen.queryByText("Lara Gómez")).toBeNull()
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
})

it("la ruta solo abre los leads a una cuenta de entrenador", async () => {
  const como = (rol: string): void => {
    jest.mocked(useSesion).mockReturnValue({
      estado: { fase: "dentro", usuario: { id: rol, rol } },
      pedir,
    } as unknown as ReturnType<typeof useSesion>)
  }
  como("cliente")
  const pantalla = await render(<RutaLeads />)
  expect(screen.getByRole("alert")).toHaveTextContent(/cuenta de entrenador/)
  expect(pedir).not.toHaveBeenCalled()
  como("entrenador")
  await pantalla.rerender(<RutaLeads />)
  expect(await screen.findByText("Lara Gómez")).toBeOnTheScreen()
})
