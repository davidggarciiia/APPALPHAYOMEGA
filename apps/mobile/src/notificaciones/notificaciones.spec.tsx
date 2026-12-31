import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { AppState, Platform, type AppStateStatus } from "react-native"
import Notificaciones from "../../app/notificaciones"
import type { ListadoNovedades, ListadoAvisosSeguimiento } from "@alpha-omega/shared"
import { useSesion } from "../sesion"
import { listarUsuarios } from "../lib/api"
import { ErrorDePermiso, ErrorDelServidor } from "../lib/http"
import { ProveedorNotificaciones, BotonNotificaciones } from "./contexto"
import { BandejaNotificaciones } from "./bandeja"

let mockRuta = "/"
const mockPush = jest.fn()
const mockEntrenamiento = { novedades: jest.fn(), leerNovedades: jest.fn() }
const mockSeguimiento = { avisos: jest.fn(), leerAvisos: jest.fn() }
jest.mock("expo-router", () => ({
  usePathname: () => mockRuta,
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))
jest.mock("../lib/api", () => ({ listarUsuarios: jest.fn() }))
jest.mock("../entrenamiento/use-entrenamiento", () => ({
  useEntrenamiento: () => mockEntrenamiento,
}))
jest.mock("../seguimiento/use-valoraciones", () => ({ useValoraciones: () => mockSeguimiento }))

const novedades: ListadoNovedades = {
  novedades: ["fecha_cambiada", "entrenamiento_enviado", "molestia"].map((tipo, i) => ({
    id: `aviso-${i}`,
    tipo: tipo as "fecha_cambiada",
    clienteId: "cliente",
    sesionId: "sesion",
    sesionNombre: "Fuerza A",
    autor: { id: "autor", nombre: "Lara García", rol: "cliente" },
    creadaEn: "2026-10-28T10:00:00.000Z",
    leidaEn: null,
  })),
  total: 3,
  sinLeer: 3,
}
const avisos: ListadoAvisosSeguimiento = {
  avisos: [
    {
      id: "foto",
      clienteId: "cliente",
      tipo: "fotosRecibidas",
      autor: { id: "cliente", nombre: "Lara García" },
      creadoEn: "2026-10-28T10:00:00.000Z",
      vigente: true,
      leidoEn: null,
      destino: { tipo: "solicitud", solicitudId: "solicitud" },
    },
  ],
  sinLeer: 1,
}

beforeEach(() => {
  jest.spyOn(AppState, "addEventListener").mockImplementation(() => ({ remove: jest.fn() }))
  mockRuta = "/"
  jest.mocked(useSesion).mockReturnValue({
    estado: {
      fase: "dentro",
      usuario: { id: "cliente", nombre: "Lara", apellidos: "García", rol: "cliente" },
    },
    pedir: jest.fn().mockRejectedValue(new ErrorDelServidor(404)),
  } as unknown as ReturnType<typeof useSesion>)
  mockEntrenamiento.novedades.mockResolvedValue(novedades)
  mockEntrenamiento.leerNovedades.mockResolvedValue({ leidas: 1 })
  mockSeguimiento.avisos.mockResolvedValue({ avisos: [], sinLeer: 0 })
  mockSeguimiento.leerAvisos.mockResolvedValue({ avisos: [], sinLeer: 0 })
  jest.mocked(listarUsuarios).mockResolvedValue({
    usuarios: [
      {
        id: "cliente",
        nombre: "Lara",
        apellidos: "García",
        email: "lara@prueba.local",
        rol: "cliente",
        estado: "activo",
      },
    ],
    total: 1,
  })
})

/** Adelanta el reloj que usa la vigencia de la carga, sin tocar los temporizadores. */
function adelantarReloj(ms: number): jest.SpyInstance<number, []> {
  const real = Date.now.bind(Date)
  return jest.spyOn(Date, "now").mockImplementation(() => real() + ms)
}

function Pantalla() {
  return (
    <ProveedorNotificaciones>
      <BotonNotificaciones />
      <BandejaNotificaciones />
    </ProveedorNotificaciones>
  )
}

it.each(["cliente", "entrenador"] as const)(
  "abre la bandeja desde el botón accesible del %s sin confirmar lecturas al entrar",
  async (rol) => {
    const sesion = jest.mocked(useSesion).getMockImplementation()!()
    jest.mocked(useSesion).mockReturnValue({
      ...sesion,
      estado: { ...sesion.estado, usuario: { id: rol, nombre: "Ana", apellidos: "Pérez", rol } },
    } as ReturnType<typeof useSesion>)
    await render(<Pantalla />)
    const boton = await screen.findByRole("button", { name: "Notificaciones, 3 sin leer" })
    expect(boton).toHaveStyle({ minWidth: 44, minHeight: 44 })
    expect(
      screen.getByTestId("contador-notificaciones", { includeHiddenElements: true }),
    ).toHaveTextContent("3")
    expect(screen.queryByTestId("punto-notificaciones", { includeHiddenElements: true })).toBeNull()
    await fireEvent.press(boton)
    expect(mockPush).toHaveBeenCalledWith("/notificaciones")
    expect(mockEntrenamiento.leerNovedades).not.toHaveBeenCalled()
  },
)

it.each([
  [18, "18"],
  [99, "99"],
  [100, "99+"],
  [120, "99+"],
])("muestra una sola pastilla para %i sin leer y anuncia el total real", async (total, visible) => {
  mockEntrenamiento.novedades.mockResolvedValue({ ...novedades, sinLeer: total })
  await render(<Pantalla />)
  expect(
    await screen.findByRole("button", { name: `Notificaciones, ${total} sin leer` }),
  ).toBeOnTheScreen()
  expect(
    screen.getAllByTestId("contador-notificaciones", { includeHiddenElements: true }),
  ).toHaveLength(1)
  expect(
    screen.getByTestId("contador-notificaciones", { includeHiddenElements: true }),
  ).toHaveTextContent(visible)
  expect(screen.queryByTestId("punto-notificaciones", { includeHiddenElements: true })).toBeNull()
})

it("oculta punto y contador cuando no hay notificaciones sin leer", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  await render(<Pantalla />)
  expect(await screen.findByText("Todo al día")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Notificaciones" })).toBeOnTheScreen()
  expect(
    screen.queryByTestId("contador-notificaciones", { includeHiddenElements: true }),
  ).toBeNull()
  expect(screen.queryByTestId("punto-notificaciones", { includeHiddenElements: true })).toBeNull()
})

it("una respuesta histórica solo de revisiones deja la campana y la bandeja vacías", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({
    novedades: [{ ...novedades.novedades[0]!, tipo: "sesion_revisada" }],
    total: 1,
    sinLeer: 1,
  })
  await render(<Pantalla />)
  expect(await screen.findByText("Todo al día")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Notificaciones" })).toBeOnTheScreen()
  expect(
    screen.queryByTestId("contador-notificaciones", { includeHiddenElements: true }),
  ).toBeNull()
  expect(screen.queryAllByText(/revisó|revisada/i)).toHaveLength(0)
  expect(mockEntrenamiento.leerNovedades).not.toHaveBeenCalled()
})

it("el contador histórico conserva comentarios y molestias sin contar las revisiones", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({
    novedades: [
      { ...novedades.novedades[0]!, id: "revision", tipo: "sesion_revisada" },
      {
        ...novedades.novedades[0]!,
        id: "revision-leida",
        tipo: "sesion_revisada",
        leidaEn: "2026-10-30T10:01:00Z",
      },
      { ...novedades.novedades[0]!, id: "comentario", tipo: "comentario" },
      novedades.novedades[2]!,
    ],
    total: 4,
    sinLeer: 3,
  })
  await render(<Pantalla />)
  expect(
    await screen.findByRole("button", { name: "Notificaciones, 2 sin leer" }),
  ).toBeOnTheScreen()
  expect(screen.getByText("Lara García comentó Fuerza A")).toBeOnTheScreen()
  expect(screen.getByText("Lara García comunicó una molestia en Fuerza A")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: /comentó Fuerza A/ }))
  expect(mockEntrenamiento.leerNovedades).toHaveBeenCalledWith("sesion", {
    novedadIds: ["comentario"],
  })
  expect(screen.getByRole("button", { name: "Notificaciones, 1 sin leer" })).toBeOnTheScreen()
})

it("descuenta solo revisiones recibidas y conserva el acceso a páginas no consultadas", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({
    novedades: [{ ...novedades.novedades[0]!, tipo: "sesion_revisada" }],
    total: 3,
    sinLeer: 3,
  })
  await render(<Pantalla />)
  expect(
    await screen.findByRole("button", { name: "Notificaciones, 2 sin leer" }),
  ).toBeOnTheScreen()
  expect(screen.queryByText("Todo al día")).toBeNull()
  expect(screen.getByRole("button", { name: "Ver más novedades" })).toBeOnTheScreen()
  expect(mockEntrenamiento.novedades).toHaveBeenCalledTimes(1)
})

it("sustituye las novedades de la ficha: conserva los tres eventos, confirma solo el abierto y navega con nombre completo", async () => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "entrenador", rol: "entrenador" } },
    pedir: jest.fn().mockRejectedValue(new ErrorDelServidor(404)),
  } as unknown as ReturnType<typeof useSesion>)
  mockRuta = "/notificaciones"
  await render(<Pantalla />)
  expect(await screen.findByText("Lara García cambió el día de Fuerza A")).toBeOnTheScreen()
  expect(screen.queryByText("Lara García envió Fuerza A")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: /Ver 3 avisos de Lara García/ }))
  expect(await screen.findByText("Lara García envió Fuerza A")).toBeOnTheScreen()
  expect(mockEntrenamiento.leerNovedades).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: /comunicó una molestia en Fuerza A/ }))
  await waitFor(() =>
    expect(mockEntrenamiento.leerNovedades).toHaveBeenCalledWith("sesion", {
      novedadIds: ["aviso-2"],
    }),
  )
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/entrenamiento/[id]",
    params: { id: "sesion", nombre: "Lara García" },
  })
  expect(screen.getByRole("button", { name: "Notificaciones, 2 sin leer" })).toBeOnTheScreen()
})

it("mantiene el contador al cambiar de pestaña sin recorrer de nuevo toda la cartera", async () => {
  const vista = await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 3 sin leer" })
  const llamadas = mockEntrenamiento.novedades.mock.calls.length
  mockRuta = "/nutricion"
  await vista.rerender(<Pantalla />)
  expect(mockEntrenamiento.novedades).toHaveBeenCalledTimes(llamadas)
  // Una carga de hace pocos segundos sirve: abrir la bandeja no repite las peticiones.
  mockRuta = "/notificaciones"
  await vista.rerender(<Pantalla />)
  expect(mockEntrenamiento.novedades).toHaveBeenCalledTimes(llamadas)
  // Pasado el margen, volver a la bandeja sí actualiza.
  const reloj = adelantarReloj(60_000)
  try {
    mockRuta = "/nutricion"
    await vista.rerender(<Pantalla />)
    mockRuta = "/notificaciones"
    await vista.rerender(<Pantalla />)
    await waitFor(() => expect(mockEntrenamiento.novedades).toHaveBeenCalledTimes(llamadas + 1))
  } finally {
    reloj.mockRestore()
  }
})

it("actualiza la campana al volver del segundo plano sin cambiar de ruta", async () => {
  let cambiar!: (estado: AppStateStatus) => void
  const quitar = jest.fn()
  const escuchar = jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_tipo, listener) => {
      cambiar = listener
      return { remove: quitar }
    })
  try {
    const vista = await render(<Pantalla />)
    await screen.findByRole("button", { name: "Notificaciones, 3 sin leer" })
    mockEntrenamiento.novedades.mockResolvedValue({ ...novedades, sinLeer: 4 })
    // Volver enseguida no repite la carga reciente...
    await act(async () => {
      cambiar("background")
      cambiar("active")
    })
    expect(screen.getByRole("button", { name: "Notificaciones, 3 sin leer" })).toBeOnTheScreen()
    // ...pero tras un rato en segundo plano sí actualiza la campana.
    const reloj = adelantarReloj(60_000)
    await act(async () => {
      cambiar("background")
      cambiar("active")
    })
    reloj.mockRestore()
    expect(
      await screen.findByRole("button", { name: "Notificaciones, 4 sin leer" }),
    ).toBeOnTheScreen()
    await vista.unmount()
    expect(quitar).toHaveBeenCalled()
  } finally {
    escuchar.mockRestore()
  }
})

it("actualiza el contador al leer una notificación de la segunda página", async () => {
  const eventos = Array.from({ length: 9 }, (_, i) => ({
    ...novedades.novedades[0]!,
    id: `pagina-${i}`,
    sesionNombre: `Fuerza ${i + 1}`,
  }))
  mockEntrenamiento.novedades.mockImplementation(async (_id, desde = 0) => ({
    novedades: eventos.slice(desde, desde + 8),
    total: 9,
    sinLeer: 9,
  }))
  await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 9 sin leer" })
  await fireEvent.press(screen.getByRole("button", { name: "Ver más novedades" }))
  await fireEvent.press(await screen.findByRole("button", { name: /cambió el día de Fuerza 9/ }))
  expect(mockEntrenamiento.leerNovedades).toHaveBeenCalledWith("sesion", {
    novedadIds: ["pagina-8"],
  })
  expect(screen.getByRole("button", { name: "Notificaciones, 8 sin leer" })).toBeOnTheScreen()
})

it("lleva fotos recibidas del entrenador a la ficha de Progreso conservando su lectura", async () => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "entrenador", rol: "entrenador" } },
    pedir: jest.fn().mockRejectedValue(new ErrorDelServidor(404)),
  } as unknown as ReturnType<typeof useSesion>)
  mockSeguimiento.avisos.mockResolvedValue(avisos)
  mockRuta = "/notificaciones"
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: /Ver 4 avisos de Lara García/ }))
  expect(mockSeguimiento.leerAvisos).not.toHaveBeenCalled()
  await fireEvent.press(await screen.findByRole("button", { name: /Lara García envió fotos/ }))
  expect(mockSeguimiento.leerAvisos).toHaveBeenCalledWith("cliente", ["foto"])
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/entrenador/cliente/[id]",
    params: { id: "cliente", pestana: "progreso" },
  })
})

it("muestra vacío sin contador y permite reintentar una carga fallida", async () => {
  mockEntrenamiento.novedades.mockRejectedValueOnce(new Error("Sin red"))
  const vista = await render(<Pantalla />)
  await screen.findByText("No se pudieron cargar las notificaciones.")
  expect(screen.queryByText("Todo al día")).toBeNull()
  mockEntrenamiento.novedades.mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar notificaciones" }))
  expect(await screen.findByText("Todo al día")).toBeOnTheScreen()
  expect(screen.queryByTestId("punto-notificaciones", { includeHiddenElements: true })).toBeNull()
  expect(
    screen.queryByTestId("contador-notificaciones", { includeHiddenElements: true }),
  ).toBeNull()
  await act(async () => vista.unmount())
})

it("retira los avisos anteriores si falla la comprobación de acceso al volver a la bandeja", async () => {
  const vista = await render(<Pantalla />)
  await screen.findByText("Lara García cambió el día de Fuerza A")
  mockEntrenamiento.novedades.mockRejectedValueOnce(new Error("Acceso revocado"))
  mockRuta = "/notificaciones"
  const reloj = adelantarReloj(60_000)
  await vista.rerender(<Pantalla />)
  await screen.findByText("No se pudieron cargar las notificaciones.")
  reloj.mockRestore()
  expect(screen.queryByText("Lara García cambió el día de Fuerza A")).toBeNull()
  expect(screen.getByRole("button", { name: "Notificaciones" })).toBeOnTheScreen()
})

it("los avisos de fotos y valoraciones abren la parte de Progreso a la que se refieren", async () => {
  const base = avisos.avisos[0]!
  const listado = {
    avisos: [
      {
        ...base,
        id: "pedidas",
        tipo: "fotosSolicitadas",
        autor: { id: "e", nombre: "Carlos Gil" },
      },
      {
        ...base,
        id: "publicada",
        tipo: "valoracionPublicada",
        autor: { id: "e", nombre: "Carlos Gil" },
      },
      {
        ...base,
        id: "dieta",
        tipo: "dietaPublicada",
        destino: { tipo: "dieta", dietaId: "d" },
        autor: { id: "e", nombre: "Carlos Gil" },
      },
    ],
    sinLeer: 3,
  } satisfies ListadoAvisosSeguimiento
  mockSeguimiento.avisos.mockResolvedValue(listado)
  mockSeguimiento.leerAvisos.mockResolvedValue(listado)
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: /Carlos Gil te pidió fotos/ }))
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/progreso?abrir=fotos"))
  await fireEvent.press(screen.getByRole("button", { name: /publicó tu valoración/ }))
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/progreso?abrir=valoraciones"))
  await fireEvent.press(screen.getByRole("button", { name: /publicó tu dieta/ }))
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/nutricion"))
})

it("marca todo como leído por lotes y vuelve a pedir el estado real", async () => {
  mockSeguimiento.avisos.mockResolvedValue(avisos)
  await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 4 sin leer" })
  mockEntrenamiento.novedades.mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  mockSeguimiento.avisos.mockResolvedValue({ avisos: [], sinLeer: 0 })
  await fireEvent.press(screen.getByRole("button", { name: "Marcar todo como leído, 4 sin leer" }))
  await waitFor(() =>
    expect(mockEntrenamiento.leerNovedades).toHaveBeenCalledWith("sesion", {
      novedadIds: ["aviso-0", "aviso-1", "aviso-2"],
    }),
  )
  expect(mockSeguimiento.leerAvisos).toHaveBeenCalledWith("cliente", ["foto"])
  expect(await screen.findByText("Todo al día")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: /Marcar todo como leído/ })).toBeNull()
})

it("no ofrece marcar todo como leído sin nada pendiente y avisa si falla", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  const vista = await render(<Pantalla />)
  await screen.findByText("Todo al día")
  expect(screen.queryByRole("button", { name: /Marcar todo como leído/ })).toBeNull()
  mockEntrenamiento.novedades.mockResolvedValue(novedades)
  mockEntrenamiento.leerNovedades.mockRejectedValue(new Error("Sin red"))
  const reloj = adelantarReloj(60_000)
  mockRuta = "/notificaciones"
  await vista.rerender(<Pantalla />)
  reloj.mockRestore()
  await fireEvent.press(
    await screen.findByRole("button", { name: "Marcar todo como leído, 3 sin leer" }),
  )
  expect(await screen.findByText(/No se han podido marcar todas como leídas/)).toBeOnTheScreen()
})

it("tirar para refrescar vuelve a pedir los avisos aunque la carga sea reciente", async () => {
  await render(
    <ProveedorNotificaciones>
      <Notificaciones />
    </ProveedorNotificaciones>,
  )
  await screen.findByText("3 novedades sin leer")
  const llamadas = mockEntrenamiento.novedades.mock.calls.length
  const refresco = screen.getByTestId("lista-notificaciones").props.refreshControl
  expect(refresco).toBeTruthy()
  await act(async () => refresco.props.onRefresh())
  await waitFor(() => expect(mockEntrenamiento.novedades).toHaveBeenCalledTimes(llamadas + 1))
})

const cita = {
  id: "cita",
  reservaId: "reserva",
  servicio: "entrenoPersonal",
  clienteId: "cliente",
  tipo: "asignada",
  duracionMinutos: 60,
  fecha: "2026-10-28",
  horaInicio: "10:30",
  creadaEn: "2026-10-26T10:00:00.000Z",
  leidaEn: null,
}

function iniciarCon(pedir: jest.Mock, rol = "cliente") {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: rol, nombre: "Lara", rol } },
    pedir,
  } as unknown as ReturnType<typeof useSesion>)
}

it("en inicio de entrenador solo pide el contador y abrir carga la bandeja sin esperar a la caché", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ sinLeer: 103 })
    .mockResolvedValueOnce({
      clientes: [
        { id: "cliente", nombre: "Lara García", entrenamiento: novedades, seguimiento: avisos },
      ],
      siguiente: null,
    })
  iniciarCon(pedir, "entrenador")
  const vista = await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 103 sin leer" })
  expect(pedir.mock.calls.map(([ruta]) => ruta)).toEqual(["/notificaciones/entrenador/sin-leer"])
  expect(listarUsuarios).not.toHaveBeenCalled()
  expect(mockEntrenamiento.novedades).not.toHaveBeenCalled()
  expect(mockSeguimiento.avisos).not.toHaveBeenCalled()
  mockRuta = "/notificaciones"
  await vista.rerender(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 4 sin leer" })
  expect(pedir.mock.calls.map(([ruta]) => ruta)).toEqual([
    "/notificaciones/entrenador/sin-leer",
    "/notificaciones/entrenador",
  ])
  expect(await screen.findByText("Lara García cambió el día de Fuerza A")).toBeOnTheScreen()
})

it("el contador lento de inicio no sustituye a la bandeja ya abierta", async () => {
  let resolver!: (valor: unknown) => void
  const pendiente = new Promise((ok) => {
    resolver = ok
  })
  const pedir = jest
    .fn()
    .mockReturnValueOnce(pendiente)
    .mockResolvedValueOnce({ clientes: [], siguiente: null })
  iniciarCon(pedir, "entrenador")
  const vista = await render(<Pantalla />)
  mockRuta = "/notificaciones"
  await vista.rerender(<Pantalla />)
  await screen.findByText("Todo al día")
  await act(async () => resolver({ sinLeer: 8 }))
  expect(screen.getByRole("button", { name: "Notificaciones" })).toBeOnTheScreen()
  expect(pedir.mock.calls[0]![2]!.signal.aborted).toBe(true)
})

it("muestra la cita asignada, confirma solo esa lectura y abre su fecha exacta", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ avisos: [cita], sinLeer: 1, total: 1 })
    .mockResolvedValueOnce({ ...cita, leidaEn: "2026-10-27T14:30:00Z" })
  iniciarCon(pedir)
  await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 4 sin leer" })
  expect(pedir).toHaveBeenCalledTimes(1)
  await fireEvent.press(
    await screen.findByRole("button", { name: /Reserva confirmada.*10:30.*sin leer/ }),
  )
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/reservas",
      params: { fecha: cita.fecha, reservaId: cita.reservaId },
    }),
  )
  expect(pedir.mock.calls[1][0]).toBe("/reservas/avisos/cita/lectura")
  expect(pedir.mock.calls[1][2].method).toBe("PATCH")
  expect(mockEntrenamiento.leerNovedades).not.toHaveBeenCalled()
  expect(screen.getByRole("button", { name: "Notificaciones, 3 sin leer" })).toBeOnTheScreen()
})

it("una cancelación sin otros avisos ocupa la bandeja y si falla la lectura no altera el contador", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ avisos: [{ ...cita, tipo: "cancelada" }], sinLeer: 1, total: 1 })
    .mockRejectedValueOnce(new Error("Sin red"))
  iniciarCon(pedir)
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: /Reserva cancelada/ }))
  expect(screen.queryByText("Todo al día")).toBeNull()
  expect(screen.getByRole("button", { name: "Notificaciones, 1 sin leer" })).toBeOnTheScreen()
  expect(await screen.findByText(/No se pudo guardar la lectura/)).toBeOnTheScreen()
})

it("marcar todo recupera páginas antiguas sin duplicar ids ni marcar revisiones históricas", async () => {
  const antigua = { ...novedades.novedades[0], id: "antigua" }
  mockEntrenamiento.novedades
    .mockResolvedValueOnce({ ...novedades, total: 5, sinLeer: 5 })
    .mockResolvedValueOnce({
      novedades: [antigua, { ...antigua, id: "revision", tipo: "sesion_revisada" }],
      total: 5,
      sinLeer: 5,
    })
    .mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ avisos: [{ ...cita, leidaEn: cita.creadaEn }], total: 2, sinLeer: 1 })
    .mockResolvedValueOnce({ avisos: [{ ...cita, id: "antigua" }], total: 2, sinLeer: 1 })
    .mockResolvedValueOnce({ ...cita, id: "antigua", leidaEn: cita.creadaEn })
    .mockResolvedValue({ avisos: [], total: 0, sinLeer: 0 })
  iniciarCon(pedir)
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: /Marcar todo como leído/ }))
  await waitFor(() =>
    expect(mockEntrenamiento.leerNovedades).toHaveBeenCalledWith("sesion", {
      novedadIds: ["aviso-0", "aviso-1", "aviso-2", "antigua"],
    }),
  )
  expect(mockEntrenamiento.novedades).toHaveBeenCalledWith("cliente", 3, expect.any(AbortSignal))
  await screen.findByText("Todo al día")
  expect(pedir.mock.calls.map(([ruta]) => ruta)).toEqual(
    expect.arrayContaining(["/reservas/avisos/antigua/lectura"]),
  )
})

it("ordena por pendientes y actividad y deja ocultar a quien está al día", async () => {
  const buzon = (id: string, nombre: string, sinLeer: number, dia: number) => ({
    id,
    nombre,
    entrenamiento: {
      novedades: [
        {
          ...novedades.novedades[0],
          clienteId: id,
          leidaEn: sinLeer ? null : "2026-10-29T10:00:00Z",
          creadaEn: `2026-10-${dia}T10:00:00Z`,
        },
      ],
      sinLeer,
      total: 1,
    },
    seguimiento: { avisos: [], sinLeer: 0 },
  })
  mockRuta = "/notificaciones"
  iniciarCon(
    jest.fn().mockResolvedValue({
      clientes: [buzon("a", "Ana", 0, 28), buzon("b", "Berta", 1, 25), buzon("c", "Cris", 1, 26)],
      siguiente: null,
    }),
    "entrenador",
  )
  await render(<Pantalla />)
  await screen.findByText("Cris")
  const nombres = () => screen.getAllByRole("header").map((n) => n.props.children)
  expect(nombres()).toEqual(["Cris", "Berta", "Ana"])
  await fireEvent.press(screen.getByRole("button", { name: "Con pendientes, 2 clientes" }))
  expect(nombres()).toEqual(["Cris", "Berta"])
  await fireEvent.press(screen.getByRole("button", { name: "Todos, 3 clientes" }))
  expect(nombres()).toEqual(["Cris", "Berta", "Ana"])
})

it("el primer tramo limita las tarjetas montadas sin ocultar el total pendiente", async () => {
  const clientes = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    nombre: `Entrena ${i}`,
    entrenamiento: novedades,
    seguimiento: { avisos: [], sinLeer: 0 },
  }))
  mockRuta = "/notificaciones"
  iniciarCon(jest.fn().mockResolvedValue({ clientes, siguiente: null }), "entrenador")
  await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 33 sin leer" })
  expect(screen.getAllByRole("header")).toHaveLength(6)
  await fireEvent.press(screen.getByRole("button", { name: "Mostrar más clientes, quedan 5" }))
  expect(screen.getAllByRole("header")).toHaveLength(11)
})

it("pide otra página de reservas y una ya leída se abre sin PATCH", async () => {
  const anterior = {
    ...cita,
    id: "otra",
    reservaId: "otra-reserva",
    tipo: "cancelada",
    leidaEn: cita.creadaEn,
  }
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ avisos: [cita], total: 2, sinLeer: 1 })
    .mockResolvedValueOnce({ avisos: [anterior], total: 2, sinLeer: 1 })
  iniciarCon(pedir)
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: "Ver más reservas" }))
  await fireEvent.press(await screen.findByRole("button", { name: /Reserva cancelada/ }))
  expect(pedir.mock.calls[1][0]).toContain("desplazamiento=1")
  expect(pedir).toHaveBeenCalledTimes(2)
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/reservas",
    params: { fecha: cita.fecha, reservaId: "otra-reserva" },
  })
})

it("oculta los datos al revocar el permiso durante la lectura de la reserva", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ avisos: [cita], total: 1, sinLeer: 1 })
    .mockRejectedValueOnce(new ErrorDePermiso())
  iniciarCon(pedir)
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: /Reserva confirmada/ }))
  expect(await screen.findByRole("alert")).toHaveTextContent(/permiso/)
  expect(screen.queryByText("Reserva confirmada")).toBeNull()
  expect(mockPush).not.toHaveBeenCalled()
  expect(screen.getByRole("button", { name: "Notificaciones" })).toBeOnTheScreen()
})

it("si falla solo la agenda mantiene entrenamiento y ofrece actualizar sin dar todo por leído", async () => {
  const pedir = jest
    .fn()
    .mockRejectedValueOnce(new ErrorDelServidor(503))
    .mockResolvedValueOnce({ avisos: [cita], sinLeer: 1, total: 1 })
  iniciarCon(pedir)
  await render(<Pantalla />)
  await screen.findByText("Lara García cambió el día de Fuerza A")
  expect(screen.getByRole("button", { name: "Notificaciones, 3 sin leer" })).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: /Marcar todo/ })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar avisos de reservas" }))
  expect(
    await screen.findByRole("button", { name: "Notificaciones, 4 sin leer" }),
  ).toBeOnTheScreen()
})

it("un fallo de reservas no anuncia que esté todo al día", async () => {
  mockEntrenamiento.novedades.mockResolvedValue({ novedades: [], total: 0, sinLeer: 0 })
  iniciarCon(jest.fn().mockRejectedValueOnce(new ErrorDelServidor(500)))
  await render(<Pantalla />)
  await screen.findByRole("button", { name: "Reintentar avisos de reservas" })
  expect(screen.queryByText("Todo al día")).toBeNull()
})

it("al volver desde segundo plano con la bandeja anterior carga el detalle aunque haya un contador en curso", async () => {
  mockRuta = "/notificaciones"
  let cambiar!: (estado: AppStateStatus) => void
  jest.spyOn(AppState, "addEventListener").mockImplementation((_tipo, listener) => {
    cambiar = listener
    return { remove: jest.fn() }
  })
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ clientes: [], siguiente: null })
    .mockReturnValueOnce(new Promise(() => undefined))
    .mockResolvedValueOnce({
      clientes: [{ id: "cliente", nombre: "Lara", entrenamiento: novedades, seguimiento: avisos }],
      siguiente: null,
    })
  iniciarCon(pedir, "entrenador")
  const vista = await render(<Pantalla />)
  await screen.findByText("Todo al día")
  mockRuta = "/"
  await vista.rerender(<Pantalla />)
  const reloj = adelantarReloj(60_000)
  try {
    await act(async () => {
      cambiar("background")
      cambiar("active")
    })
    expect(pedir.mock.calls[1][0]).toBe("/notificaciones/entrenador/sin-leer")
    mockRuta = "/notificaciones"
    await vista.rerender(<Pantalla />)
    await screen.findByText("Lara García cambió el día de Fuerza A")
    expect(pedir.mock.calls[1][2].signal.aborted).toBe(true)
  } finally {
    reloj.mockRestore()
  }
})

it("en web las etiquetas accesibles incluyen también el texto visible de cada aviso", async () => {
  const plataforma = Object.getOwnPropertyDescriptor(Platform, "OS")!
  Object.defineProperty(Platform, "OS", { configurable: true, value: "web" })
  try {
    iniciarCon(jest.fn().mockResolvedValue({ avisos: [cita], total: 1, sinLeer: 1 }))
    mockSeguimiento.avisos.mockResolvedValue(avisos)
    await render(<Pantalla />)
    for (const nombre of [
      /28\s*OCT\s*Reserva confirmada\s*Entreno personal\s*10:30 · 60 min.*sin leer/,
      /Lara García envió fotos.*Nueva/,
      /Lara García cambió el día de Fuerza A.*sin leer/,
    ]) {
      const aviso = await screen.findByRole("button", { name: nombre })
      expect(aviso.props.accessibilityLabel).toBeUndefined()
    }
  } finally {
    Object.defineProperty(Platform, "OS", plataforma)
  }
})

it.each([
  ["entrenamiento", /Lara García cambió el día de Fuerza A/],
  ["seguimiento", /Lara García envió fotos/],
  ["paginación", /Ver más novedades/],
] as const)(
  "una revocación en %s retira la bandeja y no navega al contenido",
  async (accion, boton) => {
    mockSeguimiento.avisos.mockResolvedValue(avisos)
    if (accion === "paginación") {
      mockEntrenamiento.novedades
        .mockResolvedValueOnce({ ...novedades, total: 7, sinLeer: 5 })
        .mockRejectedValueOnce(new ErrorDePermiso())
    } else if (accion === "seguimiento")
      mockSeguimiento.leerAvisos.mockRejectedValueOnce(new ErrorDePermiso())
    else mockEntrenamiento.leerNovedades.mockRejectedValueOnce(new ErrorDePermiso())
    await render(<Pantalla />)
    await fireEvent.press(await screen.findByRole("button", { name: boton }))
    await screen.findByText(/Ya no tienes permiso/)
    expect(screen.queryByText("Lara García envió fotos")).toBeNull()
    expect(screen.queryByText("Lara García cambió el día de Fuerza A")).toBeNull()
    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Notificaciones" })).toBeOnTheScreen()
  },
)

const idBuzon = "10000000-0000-4000-8000-000000000001"
const idMuestra = "10000000-0000-4000-8000-000000000002"
function resumenConPendiente(total = 3) {
  const muestra = {
    ...avisos.avisos[0]!,
    id: idMuestra,
    clienteId: idBuzon,
    leidoEn: "2026-10-28T15:00:00Z",
  }
  return {
    resumen: true,
    clientes: [
      {
        id: idBuzon,
        nombre: "Lara García",
        entrenamiento: { total: 0, sinLeer: 0, novedades: [] },
        seguimiento: { total, sinLeer: total - 2, avisos: [muestra] },
      },
    ],
    siguiente: null,
  }
}

it("marca las fotos pendientes del resumen con la referencia más reciente aunque ya esté leída", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce(resumenConPendiente())
    .mockResolvedValueOnce({ leidas: 1 })
    .mockResolvedValue({ resumen: true, clientes: [], siguiente: null })
  mockRuta = "/notificaciones"
  iniciarCon(pedir, "entrenador")
  await render(<Pantalla />)
  const marcar = await screen.findByRole("button", { name: "Marcar todo como leído, 1 sin leer" })
  await fireEvent.press(marcar)
  await screen.findByText("Todo al día")
  expect(pedir).toHaveBeenCalledTimes(3)
  expect(pedir).toHaveBeenNthCalledWith(
    2,
    "/notificaciones/entrenador/lecturas",
    expect.anything(),
    expect.objectContaining({
      method: "POST",
      signal: expect.anything(),
      body: JSON.stringify({
        clientes: [{ id: idBuzon, entrenamiento: null, fotos: { ultimaId: idMuestra, total: 3 } }],
      }),
    }),
  )
  expect(mockSeguimiento.leerAvisos).not.toHaveBeenCalled()
  expect(mockSeguimiento.avisos).not.toHaveBeenCalled()
})

it("recarga tras un conflicto sin marcar la novedad recién llegada en un segundo toque", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce(resumenConPendiente())
    .mockRejectedValueOnce(new ErrorDelServidor(409))
    .mockResolvedValueOnce(resumenConPendiente(4))
    .mockResolvedValueOnce({ leidas: 2 })
    .mockResolvedValue({ resumen: true, clientes: [], siguiente: null })
  mockRuta = "/notificaciones"
  iniciarCon(pedir, "entrenador")
  await render(<Pantalla />)
  const marcar = await screen.findByRole("button", { name: /Marcar todo como leído, 1 sin leer/ })
  const reloj = jest.spyOn(Date, "now").mockReturnValue(1840000000000)
  try {
    await fireEvent.press(marcar)
    await screen.findByText(/La bandeja ha cambiado/)
    const nuevo = await screen.findByRole("button", { name: /Marcar todo como leído, 2 sin leer/ })
    reloj.mockReturnValue(1840000000090)
    await fireEvent.press(nuevo)
    expect(pedir).toHaveBeenCalledTimes(3)
    reloj.mockReturnValue(1840000000600)
    await fireEvent.press(nuevo)
    await screen.findByText("Todo al día")
    expect(pedir).toHaveBeenCalledTimes(5)
    expect(screen.queryByText(/La bandeja ha cambiado/)).toBeNull()
  } finally {
    reloj.mockRestore()
  }
})

it("una denegación al marcar el lote elimina los datos sin volver a intentarlo", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce(resumenConPendiente())
    .mockRejectedValueOnce(new ErrorDePermiso())
  mockRuta = "/notificaciones"
  iniciarCon(pedir, "entrenador")
  await render(<Pantalla />)
  await fireEvent.press(await screen.findByRole("button", { name: /Marcar todo como leído/ }))
  await screen.findByText(/Ya no tienes permiso/)
  expect(pedir).toHaveBeenCalledTimes(2)
  expect(screen.queryByText(/Lara García/)).toBeNull()
})

it("un cambio de nombre en la misma cuenta no vuelve a descargar los avisos", async () => {
  const sesion = jest.mocked(useSesion).getMockImplementation()!()
  const vista = await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 3 sin leer" })
  if (sesion.estado.fase !== "dentro") throw new Error("Falta la cuenta")
  jest.mocked(useSesion).mockReturnValue({
    ...sesion,
    estado: { ...sesion.estado, usuario: { ...sesion.estado.usuario, nombre: "Elena" } },
  })
  await vista.rerender(<Pantalla />)
  expect(mockEntrenamiento.novedades).toHaveBeenCalledTimes(1)
  expect(mockSeguimiento.avisos).toHaveBeenCalledTimes(1)
})

it("al abandonar la bandeja interrumpe el recorrido de páginas y mantiene el contador", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ sinLeer: 3 })
    .mockReturnValueOnce(new Promise(() => undefined))
    .mockResolvedValue({ clientes: [], siguiente: null })
  iniciarCon(pedir, "entrenador")
  const vista = await render(<Pantalla />)
  await screen.findByRole("button", { name: "Notificaciones, 3 sin leer" })
  mockRuta = "/notificaciones"
  await vista.rerender(<Pantalla />)
  expect(pedir).toHaveBeenCalledTimes(2)
  const signal = pedir.mock.calls[1][2].signal as AbortSignal
  expect(signal.aborted).toBe(false)
  mockRuta = "/cartera"
  await vista.rerender(<Pantalla />)
  expect(signal.aborted).toBe(true)
  expect(screen.getByRole("button", { name: "Notificaciones, 3 sin leer" })).toBeOnTheScreen()
  mockRuta = "/notificaciones"
  await vista.rerender(<Pantalla />)
  await screen.findByText("Todo al día")
  expect(pedir).toHaveBeenCalledTimes(3)
})

it("conserva los avisos identificados si el resumen se interrumpe y los retira en un 403", async () => {
  mockRuta = "/notificaciones"
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({
      clientes: [{ id: "cliente", nombre: "Lara", entrenamiento: novedades, seguimiento: avisos }],
      siguiente: null,
    })
    .mockRejectedValueOnce(new ErrorDelServidor(503))
    .mockRejectedValueOnce(new ErrorDePermiso())
  iniciarCon(pedir, "entrenador")
  await render(
    <ProveedorNotificaciones>
      <Notificaciones />
    </ProveedorNotificaciones>,
  )
  await screen.findByText("Lara")
  const refresco = screen.getByTestId("lista-notificaciones").props.refreshControl
  await act(async () => refresco.props.onRefresh())
  await screen.findByText("Sin actualizar. Se muestran los últimos avisos disponibles.")
  expect(screen.getByText("Lara")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: /Marcar todo como leído/ })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar notificaciones" }))
  await screen.findByText(/Ya no tienes permiso/)
  expect(screen.queryByText("Lara")).toBeNull()
})
