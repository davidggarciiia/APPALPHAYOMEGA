import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import Perfil from "../../app/perfil"
import { ErrorDePermiso, ErrorDeRed, guardarPerfil, leerPerfil } from "../lib/api"
import { useSesion } from "../sesion"
import { TarjetaConsentimiento } from "../consentimiento"

const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "1.4.2" } },
}))
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: () => false,
  }),
}))
jest.mock("expo-router/react-navigation", () => ({
  NavigationContext: jest.requireActual<typeof import("react")>("react").createContext(null),
  usePreventRemove: () => undefined,
}))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({
  ...jest.requireActual("../lib/api"),
  leerPerfil: jest.fn(),
  guardarPerfil: jest.fn(),
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))
jest.mock("../consentimiento", () => ({ TarjetaConsentimiento: jest.fn(() => null) }))

const perfil = {
  id: "cliente",
  email: "cliente@prueba.local",
  nombre: "Cliente",
  apellidos: "Demo",
  rol: "cliente" as const,
  estado: "activo" as const,
  telefono: "+34 600 000 000",
  fechaNacimiento: "1995-04-12",
  fotoUrl: null,
}
const pedir = jest.fn()
const actualizarNombre = jest.fn()
beforeEach(() => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: perfil, tokenAcceso: "token" },
    salir: jest.fn(),
    pedir,
    actualizarNombre,
  } as unknown as ReturnType<typeof useSesion>)
  jest.mocked(leerPerfil).mockResolvedValue(perfil)
})

it("muestra la identidad guardada y actualiza el resumen tras editar los datos", async () => {
  jest.mocked(guardarPerfil).mockResolvedValue({ ...perfil, nombre: "Alex" })
  await render(<Perfil />)
  expect(await screen.findByText("Cliente Demo")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Editar datos personales" }))
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Alex")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByText("Alex Demo")).toBeOnTheScreen()
  expect(actualizarNombre).toHaveBeenCalledWith({
    id: perfil.id,
    nombre: "Alex",
    apellidos: "Demo",
  })
  expect(guardarPerfil).toHaveBeenCalledWith(pedir, {
    nombre: "Alex",
    apellidos: perfil.apellidos,
    fechaNacimiento: perfil.fechaNacimiento,
  })
  expect(screen.getByText(perfil.telefono)).toBeOnTheScreen()
  expect(screen.queryByLabelText("Nombre")).toBeNull()
})

it("conserva los datos escritos cuando cambia el token de acceso", async () => {
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Nombre pendiente")
  const sesion = jest.mocked(useSesion).mock.results[0]!.value as ReturnType<typeof useSesion>
  jest.mocked(useSesion).mockReturnValue({
    ...sesion,
    estado: { fase: "dentro", usuario: perfil, tokenAcceso: "renovado" },
  })
  await screen.rerender(<Perfil />)
  expect(screen.getByDisplayValue("Nombre pendiente")).toBeOnTheScreen()
  expect(leerPerfil).toHaveBeenCalledTimes(1)
})

it("conserva la edición cuando guardar falla y permite cancelar sin cambiar el perfil", async () => {
  jest.mocked(guardarPerfil).mockRejectedValue(new Error("No disponible"))
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Cambio sin guardar")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(/No se han podido guardar/),
  )
  expect(screen.getByDisplayValue("Cambio sin guardar")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.getByText("Cliente Demo")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Editar datos personales" }))
  expect(screen.getByDisplayValue("Cliente")).toBeOnTheScreen()
})

it("presenta un esqueleto mientras espera el perfil", async () => {
  jest.mocked(leerPerfil).mockReturnValue(new Promise(() => undefined))
  await render(<Perfil />)
  expect(screen.getByLabelText("Cargando tu perfil")).toHaveProp("accessibilityState", {
    busy: true,
  })
  expect(
    screen.getAllByTestId("esqueleto", { includeHiddenElements: true }).length,
  ).toBeGreaterThan(1)
  // Solo el grupo anuncia la carga. Los bloques no deben ser controles separados.
  expect(screen.getAllByRole("progressbar")).toHaveLength(1)
  expect(screen.getByRole("progressbar", { name: "Cargando tu perfil" })).toBeOnTheScreen()
})

it("un cliente sin teléfono puede completar el perfil sin que se le pida ni se envíe", async () => {
  const sinTelefono = { ...perfil, telefono: null }
  jest.mocked(leerPerfil).mockResolvedValue(sinTelefono)
  jest.mocked(guardarPerfil).mockResolvedValue({ ...sinTelefono, apellidos: "Nuevos" })
  await render(<Perfil />)
  await screen.findByText("Cliente Demo")
  expect(screen.queryByText("TELÉFONO")).toBeNull()
  expect(screen.queryByText("Sin completar")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Editar datos personales" }))
  expect(screen.queryByLabelText("Teléfono")).toBeNull()
  await fireEvent.changeText(screen.getByLabelText("Apellidos"), "Nuevos")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByText("Cliente Nuevos")).toBeOnTheScreen()
  expect(jest.mocked(guardarPerfil).mock.calls[0]?.[1]).not.toHaveProperty("telefono")
})

it("mantiene los teclados de teléfono y fecha en la edición de un profesional", async () => {
  const profesional = { ...perfil, rol: "entrenador" as const }
  jest.mocked(leerPerfil).mockResolvedValue(profesional)
  jest.mocked(guardarPerfil).mockResolvedValue({ ...profesional, telefono: null })
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  expect(screen.getByLabelText("Teléfono")).toHaveProp("keyboardType", "phone-pad")
  expect(screen.getByLabelText("Fecha de nacimiento")).toHaveProp(
    "keyboardType",
    "numbers-and-punctuation",
  )
  await fireEvent.changeText(screen.getByLabelText("Teléfono"), "")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() =>
    expect(guardarPerfil).toHaveBeenCalledWith(pedir, expect.objectContaining({ telefono: null })),
  )
})

it("permite volver al inicio aunque falle la carga del perfil", async () => {
  jest.mocked(leerPerfil).mockRejectedValueOnce(new Error("Sin conexión"))
  await render(<Perfil />)
  expect(await screen.findByRole("alert")).toHaveTextContent(/No hemos podido cargar tu perfil/)
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockReplace).toHaveBeenCalledWith("/")
})

it("el entrenador tiene su perfil común, sin consentimiento, y cierra sesión desde aquí", async () => {
  const entrenador = { ...perfil, nombre: "Carlos", rol: "entrenador" as const }
  const salir = jest.fn()
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: entrenador, tokenAcceso: "token" },
    salir,
    pedir,
  } as unknown as ReturnType<typeof useSesion>)
  jest.mocked(leerPerfil).mockResolvedValue(entrenador)
  await render(<Perfil />)
  expect(await screen.findByRole("header", { name: "Carlos Demo" })).toBeOnTheScreen()
  expect(screen.getByText("entrenador")).toBeOnTheScreen()
  expect(screen.getByText("activo")).toBeOnTheScreen()
  expect(TarjetaConsentimiento).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar sesión" }))
  expect(salir).toHaveBeenCalledTimes(1)
})

it("mantiene el consentimiento en el perfil del cliente", async () => {
  await render(<Perfil />)
  await screen.findByRole("header", { name: "Cliente Demo" })
  expect(TarjetaConsentimiento).toHaveBeenCalled()
})

it("reintenta la carga fallida y permite editar después", async () => {
  jest.mocked(leerPerfil).mockRejectedValueOnce(new Error("Sin red"))
  await render(<Perfil />)
  await screen.findByRole("alert")
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(await screen.findByRole("header", { name: "Cliente Demo" })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Editar datos personales" }))
  expect(screen.queryByLabelText("Teléfono")).toBeNull()
  expect(screen.getByLabelText("Fecha de nacimiento")).toBeOnTheScreen()
})

it("el entrenador llega a la gestión del nutricionista desde su perfil, también en móvil", async () => {
  const entrenador = { ...perfil, nombre: "Carlos", rol: "entrenador" as const }
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: entrenador, tokenAcceso: "token" },
    salir: jest.fn(),
    pedir,
  } as unknown as ReturnType<typeof useSesion>)
  jest.mocked(leerPerfil).mockResolvedValue(entrenador)
  await render(<Perfil />)
  const fila = await screen.findByRole("button", { name: /^Nutricionista/ })
  expect(fila).toHaveStyle({ minHeight: 64 })
  await fireEvent.press(fila)
  expect(mockPush).toHaveBeenCalledWith("/nutricionista")
})

it("el cliente no ve la gestión del nutricionista", async () => {
  await render(<Perfil />)
  await screen.findByRole("header", { name: "Cliente Demo" })
  expect(screen.queryByRole("button", { name: /^Nutricionista/ })).toBeNull()
})

it.each(["entrenador", "nutricionista"] as const)(
  "el %s llega a la conexión con su IA desde su perfil",
  async (rol) => {
    const profesional = { ...perfil, nombre: "Carlos", rol }
    jest.mocked(useSesion).mockReturnValue({
      estado: { fase: "dentro", usuario: profesional, tokenAcceso: "token" },
      salir: jest.fn(),
      pedir,
    } as unknown as ReturnType<typeof useSesion>)
    jest.mocked(leerPerfil).mockResolvedValue(profesional)
    await render(<Perfil />)
    await fireEvent.press(await screen.findByRole("button", { name: /^Conecta tu IA/ }))
    expect(mockPush).toHaveBeenCalledWith("/conecta-ia")
    const agenda = screen.queryByRole("button", { name: /^Agenda/ })
    if (rol === "entrenador") expect(agenda).toBeOnTheScreen()
    else expect(agenda).toBeNull()
  },
)

it("el cliente no ve la conexión con una IA", async () => {
  await render(<Perfil />)
  await screen.findByRole("header", { name: "Cliente Demo" })
  expect(screen.queryByRole("button", { name: /^Conecta tu IA/ })).toBeNull()
})

it("muestra la versión de la app", async () => {
  await render(<Perfil />)
  expect(await screen.findByText("Versión 1.4.2")).toBeOnTheScreen()
})

it("pide y muestra la fecha de nacimiento como DD/MM/AAAA y la guarda en el formato de la API", async () => {
  jest.mocked(guardarPerfil).mockResolvedValue({ ...perfil, fechaNacimiento: "1990-03-05" })
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  const campo = screen.getByLabelText("Fecha de nacimiento")
  expect(campo).toHaveProp("placeholder", "DD/MM/AAAA")
  expect(campo).toHaveProp("value", "12/04/1995")
  await fireEvent.changeText(campo, "5/3/1990")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() =>
    expect(guardarPerfil).toHaveBeenCalledWith(
      pedir,
      expect.objectContaining({ fechaNacimiento: "1990-03-05" }),
    ),
  )
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  expect(screen.getByLabelText("Fecha de nacimiento")).toHaveProp("value", "05/03/1990")
})

it("rechaza una fecha inválida sin llamar a la API y permite vaciarla", async () => {
  jest.mocked(guardarPerfil).mockResolvedValue({ ...perfil, fechaNacimiento: null })
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  await fireEvent.changeText(screen.getByLabelText("Fecha de nacimiento"), "31/02/1995")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByText(/válida con el formato DD/)).toBeOnTheScreen()
  expect(guardarPerfil).not.toHaveBeenCalled()
  await fireEvent.changeText(screen.getByLabelText("Fecha de nacimiento"), "")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() =>
    expect(guardarPerfil).toHaveBeenCalledWith(
      pedir,
      expect.objectContaining({ fechaNacimiento: null }),
    ),
  )
})

it("permite consultar citas y saldo desde el perfil", async () => {
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: /^Mis citas/ }))
  expect(mockPush).toHaveBeenCalledWith("/reservas")
})

const editarPerfil = async () => {
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Alejandro")
}

it("protege las ediciones al volver y permite continuar sin borrar los datos", async () => {
  await editarPerfil()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockReplace).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Seguir editando" }))
  expect(screen.getByDisplayValue("Alejandro")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  await fireEvent.press(screen.getByRole("button", { name: "Salir sin guardar" }))
  expect(mockReplace).toHaveBeenCalledWith("/")
  expect(guardarPerfil).not.toHaveBeenCalled()
})

it("volver sin cambios no exige confirmar", async () => {
  await render(<Perfil />)
  await fireEvent.press(await screen.findByRole("button", { name: "Editar datos personales" }))
  await fireEvent.press(screen.getByRole("button", { name: "Volver" }))
  expect(mockReplace).toHaveBeenCalledWith("/")
  expect(screen.queryByText("Seguir editando")).toBeNull()
})

it("una cuenta distinta desmonta el formulario de inmediato y cancela la lectura anterior", async () => {
  await editarPerfil()
  const peticion = jest.mocked(leerPerfil).mock.calls[0]?.[1]
  expect(peticion?.aborted).toBe(false)
  const sesion = jest.mocked(useSesion).mock.results[0]!.value as ReturnType<typeof useSesion>
  const siguiente = { ...perfil, id: "otro", nombre: "Mario", email: "otro@prueba.local" }
  jest.mocked(useSesion).mockReturnValue({
    ...sesion,
    estado: { fase: "dentro", usuario: siguiente, tokenAcceso: "otro" },
  })
  let completar = (_: typeof siguiente): void => undefined
  jest.mocked(leerPerfil).mockReturnValue(
    new Promise((res) => {
      completar = res
    }),
  )
  await screen.rerender(<Perfil />)
  expect(peticion?.aborted).toBe(true)
  expect(screen.queryByDisplayValue("Alejandro")).toBeNull()
  expect(screen.queryByText(perfil.email)).toBeNull()
  expect(screen.getByRole("progressbar", { name: "Cargando tu perfil" })).toBeOnTheScreen()
  await act(async () => completar(siguiente))
  expect(screen.getByText("Mario Demo")).toBeOnTheScreen()
  expect(screen.queryByLabelText("Nombre")).toBeNull()
})

it("descarta la respuesta si no corresponde al titular de la cuenta", async () => {
  jest.mocked(leerPerfil).mockResolvedValue({ ...perfil, id: "ajeno", nombre: "Otro perfil" })
  await render(<Perfil />)
  expect(screen.queryByText(/Otro perfil/)).toBeNull()
  expect(screen.queryByText(perfil.email)).toBeNull()
  expect(screen.getByRole("alert")).toBeOnTheScreen()
})

it.each([new ErrorDePermiso(), { ...perfil, id: "otra", nombre: "Extraño" }])(
  "retira también el formulario si se pierde el acceso al guardar (%p)",
  async (error) => {
    if (error instanceof Error) jest.mocked(guardarPerfil).mockRejectedValue(error)
    else jest.mocked(guardarPerfil).mockResolvedValue(error)
    await editarPerfil()
    await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
    expect(await screen.findByRole("alert")).toBeOnTheScreen()
    expect(screen.queryByText(perfil.email)).toBeNull()
    expect(screen.queryByText(/Extraño/)).toBeNull()
    expect(screen.queryByDisplayValue("Alejandro")).toBeNull()
  },
)

it("conserva el nombre tras una caída de red y reintenta solo al volver a guardar", async () => {
  jest
    .mocked(guardarPerfil)
    .mockRejectedValueOnce(new ErrorDeRed())
    .mockResolvedValue({ ...perfil, nombre: "Alejandro" })
  await editarPerfil()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByRole("alert")).toHaveTextContent(/conexión/)
  expect(screen.getByDisplayValue("Alejandro")).toBeOnTheScreen()
  expect(guardarPerfil).toHaveBeenCalledTimes(1)
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByText("Datos guardados")).toBeOnTheScreen()
  expect(guardarPerfil).toHaveBeenCalledTimes(2)
})

it("dos confirmaciones con Intro en el mismo instante solo guardan una vez", async () => {
  let terminar = (_: typeof perfil): void => undefined
  jest.mocked(guardarPerfil).mockReturnValue(
    new Promise((res) => {
      terminar = res
    }),
  )
  await editarPerfil()
  const guardar = screen.getByRole("button", { name: "Guardar cambios" })
  const ultimo = screen.getByLabelText("Fecha de nacimiento")
  await act(async () => {
    ultimo.props.onSubmitEditing()
    ultimo.props.onSubmitEditing()
  })
  expect(guardar).toBeDisabled()
  expect(guardarPerfil).toHaveBeenCalledTimes(1)
  await act(async () => terminar({ ...perfil, nombre: "Alejandro" }))
  expect(await screen.findByText("Alejandro Demo")).toBeOnTheScreen()
})
