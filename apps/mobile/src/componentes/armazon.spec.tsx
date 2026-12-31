import { useAccionHoy } from "./accion-hoy"
import { useState } from "react"
import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { BackHandler, Platform, TextInput } from "react-native"
import { useCanGoBack, usePathname } from "expo-router"

import { useSesion } from "../sesion"
import { Armazon } from "./armazon"

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
}
let mockAncho = 430
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockAncho, height: 800, scale: 1, fontScale: 1 }),
}))
jest.mock("expo-router", () => ({
  useCanGoBack: jest.fn(),
  usePathname: jest.fn(),
  useRouter: () => mockRouter,
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))
jest.mock("./iconos", () => ({ Icono: () => null }))

function Borrador(): React.JSX.Element {
  const [nombre, setNombre] = useState("")
  return <TextInput accessibilityLabel="Nombre del plan" value={nombre} onChangeText={setNombre} />
}
function Pantalla(): React.JSX.Element {
  return (
    <Armazon>
      <Borrador />
    </Armazon>
  )
}

function AccionPrueba() {
  useAccionHoy("sesion-3", "Continuar Torso")
  return null
}
function SinSesion() {
  useAccionHoy(undefined, "")
  return null
}
it("el botón central abre la sesión de hoy desde cualquier pestaña hasta que deja de haberla", async () => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "cliente", rol: "cliente", nombre: "Alex" } },
  } as ReturnType<typeof useSesion>)
  const en = (ruta: string, contenido: React.JSX.Element) => {
    jest.mocked(usePathname).mockReturnValue(ruta)
    return <Armazon>{contenido}</Armazon>
  }
  const vista = await render(en("/", <AccionPrueba />))
  await vista.rerender(en("/progreso", <Borrador />))
  await fireEvent.press(screen.getByRole("button", { name: "Continuar Torso" }))
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/entrenamiento/[id]",
    params: { id: "sesion-3" },
  })
  await vista.rerender(en("/", <SinSesion />))
  await vista.rerender(en("/progreso", <Borrador />))
  expect(screen.queryByRole("button", { name: "Continuar Torso" })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Ir al entrenamiento de hoy" }))
  expect(mockRouter.replace).toHaveBeenCalledWith("/")
})
it("el rayo lleva a la sesión prioritaria y ofrece citas cuando no hay sesión", async () => {
  jest.mocked(usePathname).mockReturnValue("/")
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "cliente", rol: "cliente", nombre: "Alex" } },
  } as ReturnType<typeof useSesion>)
  const vista = await render(
    <Armazon>
      <AccionPrueba />
    </Armazon>,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Continuar Torso" }))
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/entrenamiento/[id]",
    params: { id: "sesion-3" },
  })
  await vista.rerender(
    <Armazon>
      <Borrador />
    </Armazon>,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Consultar mis citas" }))
  expect(mockRouter.push).toHaveBeenCalledWith("/reservas")
})

beforeEach(() => {
  mockAncho = 390
  jest.mocked(useCanGoBack).mockReturnValue(true)
  jest.mocked(usePathname).mockReturnValue("/cartera")
  jest.mocked(useSesion).mockReturnValue({
    estado: {
      fase: "dentro",
      usuario: {
        id: "entrenador",
        nombre: "Entrenador",
        apellidos: null,
        email: "entrenador@prueba.local",
        rol: "entrenador",
        estado: "activo",
      },
      tokenAcceso: "token",
    },
  } as ReturnType<typeof useSesion>)
})

it("ofrece los cuatro destinos del entrenador y selecciona Inicio solo en la raíz", async () => {
  jest.mocked(usePathname).mockReturnValue("/")
  await render(<Pantalla />)
  expect(screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel)).toEqual([
    "Inicio",
    "Clientes",
    "Rutinas",
    "Ejercicios",
  ])
  expect(screen.getByRole("tab", { name: "Inicio" }).props.accessibilityState).toEqual({
    selected: true,
  })

  mockRouter.replace.mockClear()
  await fireEvent.press(screen.getByRole("tab", { name: "Inicio" }))
  expect(mockRouter.replace).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("tab", { name: "Clientes" }))
  expect(mockRouter.replace).toHaveBeenCalledWith("/cartera")

  jest.mocked(usePathname).mockReturnValue("/cartera")
  await screen.rerender(<Pantalla />)
  expect(screen.getByRole("tab", { name: "Inicio" }).props.accessibilityState).toEqual({
    selected: false,
  })
  expect(screen.getByRole("tab", { name: "Clientes" }).props.accessibilityState).toEqual({
    selected: true,
  })
})

it.each(["/", "/cartera"])(
  "el entrenador distingue la portada y la cartera en %s",
  async (ruta) => {
    jest.mocked(usePathname).mockReturnValue(ruta)
    await render(<Pantalla />)
    if (ruta === "/") expect(screen.queryByRole("header")).toBeNull()
    else expect(screen.getByRole("header", { name: "Mis clientes" })).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "E, tu perfil" })).toBeOnTheScreen()
    expect(screen.queryByRole("image", { name: "Alpha & Omega Training" }) !== null).toBe(
      ruta === "/",
    )
  },
)

it.each([
  ["/rutinas", "Mis rutinas"],
  ["/rutinas/nueva", "Nueva rutina"],
  ["/rutinas/123", "Editar rutina"],
])("distingue la lista y el editor en %s", async (ruta, titulo) => {
  jest.mocked(usePathname).mockReturnValue(ruta)
  await render(<Pantalla />)
  expect(screen.getByRole("header", { name: titulo })).toBeOnTheScreen()
})

it("reserva la cabecera de Notificaciones para volver y su título en móvil", async () => {
  jest.mocked(usePathname).mockReturnValue("/notificaciones")
  await render(<Pantalla />)
  expect(screen.getByRole("header", { name: "Notificaciones" })).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: /tu perfil/ })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockRouter.back).toHaveBeenCalled()
})

it("actualiza Volver con el historial sin consultar navegación imperativa durante el render", async () => {
  jest.mocked(usePathname).mockReturnValue("/notificaciones")
  jest.mocked(useCanGoBack).mockReturnValue(true)
  await render(<Pantalla />)
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockRouter.back).toHaveBeenCalledTimes(1)
  expect(mockRouter.replace).not.toHaveBeenCalled()

  jest.mocked(useCanGoBack).mockReturnValue(false)
  await screen.rerender(<Pantalla />)
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockRouter.back).toHaveBeenCalledTimes(1)
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/")
  expect(mockRouter.canGoBack).not.toHaveBeenCalled()
})

it.each([
  ["/rutinas/nueva", "/rutinas"],
  ["/catalogo/press", "/catalogo"],
  ["/cliente/nuevo", "/cartera"],
  ["/nutricionista", "/"],
])("sin historial, la flecha de %s sube a %s", async (ruta, destino) => {
  jest.mocked(usePathname).mockReturnValue(ruta)
  jest.mocked(useCanGoBack).mockReturnValue(false)
  await render(<Pantalla />)
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockRouter.dismissTo).toHaveBeenCalledWith(destino)
})

describe("botón atrás de Android en las pestañas", () => {
  const plataforma = Platform.OS
  let pulsar: Parameters<typeof BackHandler.addEventListener>[1] | null = null
  const retirar = jest.fn(() => {
    pulsar = null
  })
  beforeEach(() => {
    pulsar = null
    Platform.OS = "android"
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_evento, accion) => {
      pulsar = accion
      return { remove: retirar }
    })
  })
  afterEach(() => {
    Platform.OS = plataforma
    jest.restoreAllMocks()
  })

  it("vuelve a Inicio desde otra pestaña y desde Inicio deja salir", async () => {
    jest.mocked(usePathname).mockReturnValue("/cartera")
    jest.mocked(useCanGoBack).mockReturnValue(false)
    await render(<Pantalla />)
    await act(() => {
      expect(pulsar?.({} as never)).toBe(true)
    })
    expect(mockRouter.replace).toHaveBeenCalledWith("/")

    jest.mocked(usePathname).mockReturnValue("/")
    await screen.rerender(<Pantalla />)
    expect(retirar).toHaveBeenCalled()
    expect(pulsar).toBeNull()
  })

  it("no se adelanta al historial cuando la pestaña se abrió desde otra pantalla", async () => {
    jest.mocked(usePathname).mockReturnValue("/progreso")
    jest.mocked(useCanGoBack).mockReturnValue(true)
    await render(<Pantalla />)
    expect(pulsar).toBeNull()
  })
})

it.each([
  "/entrenador/cliente/cliente",
  "/entrenador/cliente/cliente/plan",
  "/entrenador/cliente/cliente/sesiones",
  "/entrenador/cliente/cliente/progreso",
  "/entrenador/cliente/cliente/valoraciones",
  "/entrenador/cliente/cliente/molestias",
  "/entrenador/cliente/cliente/ejercicio/press",
  "/entrenamiento/sesion",
])("deja la cabecera propia a la pantalla empujada %s", async (ruta) => {
  jest.mocked(usePathname).mockReturnValue(ruta)
  await render(<Pantalla />)
  expect(screen.queryByRole("header")).toBeNull()
  expect(screen.queryByRole("button", { name: "Volver" })).toBeNull()
  expect(screen.queryByRole("tab")).toBeNull()
  expect(screen.getByLabelText("Nombre del plan")).toBeOnTheScreen()
})

it.each(["/", "/entrenamiento", "/nutricion", "/progreso"])(
  "el cliente ve %s sin títulos repetidos",
  async (ruta) => {
    jest.mocked(usePathname).mockReturnValue(ruta)
    jest.mocked(useSesion).mockReturnValue({
      estado: { fase: "dentro", usuario: { nombre: "David", rol: "cliente" } },
    } as ReturnType<typeof useSesion>)
    await render(<Pantalla />)
    expect(screen.queryByRole("header")).toBeNull()
    expect(screen.getByRole("button", { name: "D, tu perfil" })).toBeOnTheScreen()
    expect(screen.getAllByRole("tab")).toHaveLength(4)
  },
)

it.each([430, 1440])(
  "conserva la edición y la navegación al cruzar escritorio desde %i",
  async (ancho) => {
    mockAncho = ancho
    await render(<Pantalla />)
    expect(screen.queryByRole("button", { name: "Mi cuenta" }) !== null).toBe(ancho >= 1024)
    await fireEvent.changeText(screen.getByLabelText("Nombre del plan"), "Plan sin publicar")
    mockAncho = ancho === 430 ? 1440 : 430
    await screen.rerender(<Pantalla />)
    expect(screen.queryByRole("button", { name: "Mi cuenta" }) !== null).toBe(mockAncho >= 1024)
    expect(screen.getByDisplayValue("Plan sin publicar")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("tab", { name: "Ejercicios" }))
    expect(mockRouter.replace).toHaveBeenCalledWith("/catalogo")
    jest.mocked(usePathname).mockReturnValue("/catalogo")
    mockAncho = ancho
    await screen.rerender(<Pantalla />)
    expect(screen.getByDisplayValue("Plan sin publicar")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("tab", { name: "Clientes" }))
    expect(mockRouter.replace).toHaveBeenCalledWith("/cartera")
  },
)

it.each([
  ["/entrenador/cliente/abc", "Ficha de cliente"],
  ["/entrenador/cliente/abc/plan", "Plan de entrenamiento"],
  ["/entrenador/cliente/abc/sesiones", "Sesiones"],
  ["/entrenador/cliente/abc/progreso", "Progreso"],
  ["/entrenador/cliente/abc/valoraciones", "Valoraciones"],
  ["/entrenador/cliente/abc/molestias", "Molestias"],
  ["/entrenador/cliente/abc/ejercicio/press", "Ejercicio"],
  ["/entrenamiento/abc", "Tu plan"],
])(
  "en escritorio %s indica Clientes y delega «%s» y Volver en la pantalla protegida",
  async (ruta, titulo) => {
    mockAncho = 1440
    jest.mocked(usePathname).mockReturnValue(ruta)
    await render(<Pantalla />)
    expect(screen.queryByRole("button", { name: "Volver" })).toBeNull()
    expect(screen.queryByRole("header", { name: titulo })).toBeNull()
    expect(screen.getByRole("tab", { name: "Clientes" })).toBeSelected()
    expect(screen.getByRole("button", { name: "Mi cuenta" })).toBeOnTheScreen()
    // Desde una ficha se vuelve a la cartera que sigue debajo, sin montar otra.
    await fireEvent.press(screen.getByRole("tab", { name: "Clientes" }))
    expect(mockRouter.dismissTo).toHaveBeenCalledWith("/cartera")
  },
)

it.each([
  ["/entrenador/sesion/abc/ajustar", "Ajustar sesión"],
  ["/catalogo", "Ejercicios"],
  ["/cliente/nuevo", "Alta"],
  ["/cliente/abc", "Cuenta"],
])("en escritorio %s se titula «%s», no con un título fijo", async (ruta, titulo) => {
  mockAncho = 1440
  jest.mocked(usePathname).mockReturnValue(ruta)
  await render(<Pantalla />)
  expect(screen.getByRole("header", { name: titulo })).toBeOnTheScreen()
})

it("la barra lateral del entrenador llama Ejercicios a la pestaña del catálogo", async () => {
  mockAncho = 1440
  jest.mocked(usePathname).mockReturnValue("/")
  await render(<Pantalla />)
  expect(screen.getByRole("tab", { name: "Ejercicios" })).toBeOnTheScreen()
  expect(screen.queryByText(/catálogo/i)).toBeNull()
})

it.each([390, 1440])("los leads llevan su título y vuelven a Inicio a %i px", async (ancho) => {
  mockAncho = ancho
  jest.mocked(usePathname).mockReturnValue("/leads")
  jest.mocked(useCanGoBack).mockReturnValue(false)
  await render(<Pantalla />)
  expect(screen.getByRole("header", { name: "Leads" })).toBeOnTheScreen()
  if (ancho >= 1024) expect(screen.getByRole("tab", { name: "Leads" })).toBeSelected()
  else expect(screen.queryByRole("tab")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/")
})

it.each([390, 1440])("la conexión con la IA lleva su título a %i px", async (ancho) => {
  mockAncho = ancho
  jest.mocked(usePathname).mockReturnValue("/conecta-ia")
  await render(<Pantalla />)
  expect(screen.getByRole("header", { name: "Conecta tu IA" })).toBeOnTheScreen()
})

it("en móvil distingue el alta de una ficha ya creada", async () => {
  jest.mocked(usePathname).mockReturnValue("/cliente/nuevo")
  await render(<Pantalla />)
  expect(screen.getByRole("header", { name: "Alta" })).toBeOnTheScreen()
  expect(screen.queryByText("Ficha de cliente")).toBeNull()
})

it.each(["/entrenador/fotos", "/entrenador/cliente/abc/fotos"])(
  "en %s señala Fotos en la barra lateral y deja el título y la vuelta a la pantalla",
  async (ruta) => {
    mockAncho = 1440
    jest.mocked(usePathname).mockReturnValue(ruta)
    await render(<Pantalla />)
    const fotos = screen.getByRole("tab", { name: "Fotos" })
    expect(fotos).toBeSelected()
    expect(screen.queryByRole("button", { name: "Volver" })).toBeNull()
    expect(screen.queryByRole("header", { name: "Fotos de progreso" })).toBeNull()
    mockRouter.dismissTo.mockClear()
    await fireEvent.press(fotos)
    if (ruta === "/entrenador/fotos") expect(mockRouter.dismissTo).not.toHaveBeenCalled()
    else expect(mockRouter.dismissTo).toHaveBeenCalledWith("/entrenador/fotos")
  },
)

it("Fotos se apila sobre las pestañas para no desmontarlas", async () => {
  mockAncho = 1440
  mockRouter.replace.mockClear()
  jest.mocked(usePathname).mockReturnValue("/cartera")
  await render(<Pantalla />)
  await fireEvent.press(screen.getByRole("tab", { name: "Fotos" }))
  expect(mockRouter.push).toHaveBeenCalledWith("/entrenador/fotos")
  expect(mockRouter.replace).not.toHaveBeenCalled()
})

it.each([390, 1200])(
  "conserva la búsqueda del catálogo si se pulsa dos veces la pestaña en %i",
  async (ancho) => {
    mockRouter.replace.mockClear()
    jest.mocked(usePathname).mockReturnValue("/catalogo")
    mockAncho = ancho
    await render(<Pantalla />)
    await fireEvent.changeText(screen.getByLabelText("Nombre del plan"), "press banca")
    await fireEvent.press(screen.getByRole("tab", { name: "Ejercicios" }))
    expect(mockRouter.replace).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue("press banca")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("tab", { name: "Clientes" }))
    expect(mockRouter.replace).toHaveBeenCalledWith("/cartera")
  },
)

it.each([
  ["Álex", "Martín", "ÁM"],
  ["José Luis", "Castillo Vega", "JC"],
  ["María José", null, "MJ"],
  ["Alex", null, "A"],
])("usa las mismas iniciales en el avatar para %s %s", async (nombre, apellidos, esperadas) => {
  jest.mocked(usePathname).mockReturnValue("/")
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "cliente", rol: "cliente", nombre, apellidos } },
  } as ReturnType<typeof useSesion>)
  await render(<Pantalla />)
  expect(screen.getByRole("button", { name: esperadas + ", tu perfil" })).toBeOnTheScreen()
})
