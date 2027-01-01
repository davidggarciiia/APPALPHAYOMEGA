import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { AccessibilityInfo, AppState, type AppStateStatus } from "react-native"
import { ResumenSemanalSchema, type ResumenSemanal } from "@alpha-omega/shared"
import { withTiming } from "react-native-reanimated"

import { ErrorDePermiso } from "../lib/http"
import { cargarTrabajo, type TrabajoEntrenador } from "./cargar-trabajo"
import { REFRESCO_RESUMEN_MS } from "./use-resumen-semanal"
import { InicioEntrenador } from "./inicio-entrenador"
import type { PropiedadesAviso } from "./aviso-pendientes"
import { habiaPendientes } from "./memoria-pendientes"
import { PACIENCIA_MS } from "./use-todo-a-la-vez"

let mockEnfocada = true
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) => {
    jest.requireActual<typeof import("react")>("react").useEffect(() => {
      if (mockEnfocada) return efecto()
    }, [efecto, mockEnfocada])
  },
}))
// Tienen su propia petición y sus pruebas en src/leads y src/solicitudes.
const mockAvisos: Record<string, PropiedadesAviso> = {}
jest.mock("../leads/leads-nuevos", () => ({
  LeadsNuevos: (props: PropiedadesAviso) => {
    mockAvisos.leads = props
    return null
  },
}))
jest.mock("../solicitudes/por-confirmar", () => ({
  EntrenosPorConfirmar: (props: PropiedadesAviso) => {
    mockAvisos.plan = props
    return null
  },
}))
jest.mock("./memoria-pendientes", () => ({ habiaPendientes: jest.fn(() => false) }))
jest.mock("./cargar-trabajo", () => ({
  cargarTrabajo: jest.fn(),
  ACTIVACIONES_POR_PAGINA: 8,
}))
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated/mock"),
  withTiming: jest.fn((valor: number) => valor),
}))

type Cliente = ResumenSemanal["clientes"][number]
const cliente: Cliente = {
  clienteId: "a",
  nombre: "Ana",
  apellidos: "López",
  sesionesPrevistas: 3,
  sesionesEnviadas: 2,
  ejercicios: [
    {
      ejercicioId: "press",
      nombre: "Press inclinado",
      mejorSerie: {
        sesionId: "s",
        fecha: "2026-10-28",
        pesoKg: 62.5,
        repeticiones: 10,
        rir: null,
        estimado1RM: 83.3,
      },
      mejorSerieAnterior: {
        sesionId: "p",
        fecha: "2026-10-20",
        pesoKg: 60,
        repeticiones: 9,
        rir: 2,
        estimado1RM: 78,
      },
      comparacion: {
        direccion: "sube",
        diferenciaKg: 2.5,
        diferenciaRepeticiones: 1,
        diferencia1RM: 5.3,
      },
      estado: "Progresa",
      record: true,
    },
  ],
  molestiasAbiertas: [],
}
const vacio: TrabajoEntrenador = {
  pendientes: { usuarios: [], total: 0 },
}
const resumen = (clientes: Cliente[] = []): ResumenSemanal => ({ semana: "2026-10-26", clientes })
const pedir = jest.fn()
const abrir = jest.fn()
const vista = (): React.JSX.Element => (
  <InicioEntrenador nombre="Carlos" pedir={pedir} abrir={abrir} />
)
let actividad: (estado: AppStateStatus) => void

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-10-29T10:00:00Z") })
  mockEnfocada = true
  AppState.currentState = "active"
  jest.spyOn(AppState, "addEventListener").mockImplementation((_evento, oyente) => {
    actividad = oyente
    return { remove: jest.fn() }
  })
  jest.mocked(cargarTrabajo).mockResolvedValue(vacio)
  pedir.mockResolvedValue(resumen())
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it("consulta el agregado actual y muestra el vacío sin títulos de relleno", async () => {
  await render(vista())
  expect(await screen.findByText("Aún no tienes clientes activos")).toBeOnTheScreen()
  expect(pedir).toHaveBeenCalledWith(
    "/entrenamiento/resumen-semanal?semana=2026-10-26",
    ResumenSemanalSchema,
    expect.objectContaining({ signal: expect.anything() }),
  )
  expect(screen.getByText("26 oct — 1 nov")).toBeOnTheScreen()
  expect(screen.queryByText("Qué toca hoy")).toBeNull()
  expect(screen.queryByText("Todo al día")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Ver todos los clientes" }))
  expect(abrir).toHaveBeenLastCalledWith("/cartera")
})

it("muestra serie, RIR desconocido, diferencia, estado y récord y abre la ficha", async () => {
  pedir.mockResolvedValue(resumen([cliente]))
  await render(vista())
  expect(await screen.findByText("Ana López")).toBeOnTheScreen()
  for (const texto of [
    "2 de 3 sesiones enviadas · 67 %",
    "62,5 kg × 10 @ RIR —",
    "Sube · +2,5 kg · +1 rep",
    "Progresa",
    "Récord",
  ])
    expect(screen.getByText(texto)).toBeOnTheScreen()
  expect(screen.queryByText(/Sube carga/)).toBeNull()
  expect(
    screen.getByRole("button", { name: "Ver todos los ejercicios de Ana López" }),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: /^Ver ficha de Ana López/ }))
  expect(abrir).toHaveBeenLastCalledWith({
    pathname: "/entrenador/cliente/[id]",
    params: { id: "a" },
  })
})

it("despliega solo una persona, abre su sesión y conserva una única lectura", async () => {
  pedir.mockResolvedValue(
    resumen([
      cliente,
      ...["Berta", "Caro", "Diana"].map((nombre) => ({ ...cliente, clienteId: nombre, nombre })),
    ]),
  )
  await render(vista())
  const ana = await screen.findByRole("button", { name: "Marcas de Ana López" })
  expect(ana).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }))
  await fireEvent.press(ana)
  expect(ana).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }))
  expect(screen.getAllByText("Press inclinado")).toHaveLength(1)
  await fireEvent.press(
    screen.getByRole("button", { name: /^Abrir sesión de Ana López. Press inclinado/ }),
  )
  expect(abrir).toHaveBeenLastCalledWith({
    pathname: "/entrenamiento/[id]",
    params: { id: "s", nombre: "Ana López", marca: "press" },
  })
  const otra = screen.getByRole("button", { name: "Marcas de Berta López" })
  await fireEvent.press(otra)
  expect(screen.queryByRole("button", { name: /^Abrir sesión de Ana López/ })).toBeNull()
  expect(screen.getAllByText("Press inclinado")).toHaveLength(1)
  await fireEvent.press(otra)
  expect(screen.queryByText("Press inclinado")).toBeNull()
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("ordena los 15 activos por atención y nombre, pinta por tramos y no duplica molestias", async () => {
  const sinEnvios = {
    ...cliente,
    clienteId: "b",
    nombre: "Berta",
    sesionesEnviadas: 0,
    ejercicios: [],
  }
  const baja = {
    ...cliente,
    clienteId: "c",
    nombre: "Carlos",
    ejercicios: [{ ...cliente.ejercicios[0]!, estado: "Baja" as const }],
  }
  const molestia = {
    ...cliente,
    clienteId: "z",
    nombre: "Zoe",
    molestiasAbiertas: [
      {
        id: "m",
        sesionId: "s",
        zona: "hombro" as const,
        intensidad: 5,
        nivel: "ambar" as const,
        creadaEn: "2026-10-28T10:00:00Z",
      },
      {
        id: "m2",
        sesionId: "s",
        zona: "codo" as const,
        intensidad: 3,
        nivel: "verde" as const,
        creadaEn: "2026-10-28T10:00:00Z",
      },
    ],
  }
  const resto = Array.from({ length: 11 }, (_, n) => ({
    ...cliente,
    clienteId: `n${n}`,
    nombre: `María ${n.toString().padStart(2, "0")}`,
  }))
  pedir.mockResolvedValue(resumen([cliente, ...resto, molestia, baja, sinEnvios]))
  await render(vista())
  const tarjetas = await screen.findAllByRole("button", { name: /^Ver ficha de/ })
  expect(tarjetas).toHaveLength(12)
  expect(screen.getByText("Mostrando 12 de 15")).toBeOnTheScreen()
  expect(tarjetas.slice(0, 4).map((t) => t.props.accessibilityLabel.split(". ")[0])).toEqual([
    "Ver ficha de Berta López",
    "Ver ficha de Carlos López",
    "Ver ficha de Zoe López",
    "Ver ficha de Ana López",
  ])
  expect(screen.getByText("Sin envíos esta semana")).toBeOnTheScreen()
  expect(screen.getAllByText("Hombro · 5 de 10 · abierta")).toHaveLength(1)
  expect(screen.getAllByText("Codo · 3 de 10 · abierta")).toHaveLength(1)
  await fireEvent.press(screen.getByRole("button", { name: /^Ver ficha de Zoe López/ }))
  expect(abrir).toHaveBeenLastCalledWith({
    pathname: "/entrenador/cliente/[id]",
    params: { id: "z" },
  })
  await fireEvent.press(screen.getByRole("button", { name: "Mostrar más clientes, quedan 3" }))
  expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(15)
  expect(screen.queryByText(/^Mostrando/)).toBeNull()
})

it("no considera atención una bajada aislada ni el martes sin envíos, pero sí un activo sin sesiones esta semana", async () => {
  jest.setSystemTime(new Date("2026-10-27T10:00:00Z"))
  pedir.mockResolvedValue(
    resumen([
      { ...cliente, nombre: "Zoe", sesionesEnviadas: 0 },
      {
        ...cliente,
        clienteId: "b",
        nombre: "Berta",
        ejercicios: [
          {
            ...cliente.ejercicios[0]!,
            estado: null,
            comparacion: {
              direccion: "baja",
              diferenciaKg: -2.5,
              diferenciaRepeticiones: -1,
              diferencia1RM: -5,
            },
          },
        ],
      },
      {
        ...cliente,
        clienteId: "c",
        nombre: "Ana",
        sesionesPrevistas: 0,
        sesionesEnviadas: 0,
        ejercicios: [],
      },
    ]),
  )
  await render(vista())
  expect(
    (await screen.findAllByRole("button", { name: /^Ver ficha de/ })).map(
      (t) => t.props.accessibilityLabel.split(". ")[0],
    ),
  ).toEqual(["Ver ficha de Ana López", "Ver ficha de Berta López", "Ver ficha de Zoe López"])
  expect(screen.queryByText("Sin envíos desde el lunes")).toBeNull()
  expect(screen.getAllByText("Sin plan esta semana")).toHaveLength(1)
  expect(screen.getByText("Baja · −2,5 kg · −1 rep")).toBeOnTheScreen()
})

it("distingue igualdad, falta de marca y primera marca sin inventar comparación", async () => {
  pedir.mockResolvedValue(
    resumen([
      {
        ...cliente,
        ejercicios: [
          {
            ...cliente.ejercicios[0]!,
            comparacion: {
              direccion: "igual",
              diferenciaKg: 0,
              diferenciaRepeticiones: 0,
              diferencia1RM: 0,
            },
            estado: "Estancado",
            record: false,
          },
          {
            ...cliente.ejercicios[0]!,
            ejercicioId: "sentadilla",
            nombre: "Sentadilla",
            mejorSerie: null,
            comparacion: null,
            estado: null,
            record: false,
          },
          {
            ...cliente.ejercicios[0]!,
            ejercicioId: "remo",
            nombre: "Remo",
            mejorSerieAnterior: null,
            comparacion: null,
            estado: null,
          },
        ],
      },
    ]),
  )
  await render(vista())
  for (const texto of ["Igual", "Estancado", "Sin marca esta semana", "Sin comparación anterior"])
    expect(await screen.findByText(texto)).toBeOnTheScreen()
})

it("ofrece crear el plan de quien no tiene sesiones esta semana y conserva activación y paginación", async () => {
  pedir.mockResolvedValue(
    resumen([{ ...cliente, sesionesPrevistas: 0, sesionesEnviadas: 0, ejercicios: [] }]),
  )
  jest.mocked(cargarTrabajo).mockResolvedValue({
    pendientes: { usuarios: [{ id: "p", nombre: "Paz", apellidos: "López" } as never], total: 9 },
  })
  await render(vista())
  expect(await screen.findByText("Sin plan esta semana")).toBeOnTheScreen()
  expect(screen.queryByText(/sesiones enviadas/)).toBeNull()
  expect(screen.queryByText(/Planes · /)).toBeNull()
  expect(screen.queryByRole("button", { name: /revisar/i })).toBeNull()
  expect(screen.queryByText(/sin revisar|revisada|por revisar/i)).toBeNull()
  expect(screen.getByRole("button", { name: /^Ver ficha de Ana López/ })).toHaveProp(
    "accessibilityLabel",
    expect.stringContaining("Sin plan esta semana"),
  )
  for (const [nombre, ruta] of [
    [
      "Crear plan para Ana López",
      { pathname: "/entrenador/cliente/[id]/plan", params: { id: "a" } },
    ],
    ["Activar a Paz López", { pathname: "/cliente/[id]", params: { id: "p" } }],
  ] as const) {
    await fireEvent.press(await screen.findByRole("button", { name: nombre }))
    expect(abrir).toHaveBeenLastCalledWith(ruta)
  }
  expect(screen.getByText("Pendientes de activar · 1–1 de 9")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Siguientes pendientes de activar" }))
  expect(cargarTrabajo).toHaveBeenLastCalledWith(
    pedir,
    8,
    expect.objectContaining({ aborted: false }),
  )
  await fireEvent.press(screen.getByRole("button", { name: "Pendientes de activar anteriores" }))
  expect(cargarTrabajo).toHaveBeenLastCalledWith(
    pedir,
    0,
    expect.objectContaining({ aborted: false }),
  )
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("con el plan ya preparado para más adelante no pide crear otro", async () => {
  pedir.mockResolvedValue(
    resumen([
      {
        ...cliente,
        sesionesPrevistas: 0,
        sesionesEnviadas: 0,
        ejercicios: [],
        planHasta: "2026-11-20",
      },
    ]),
  )
  await render(vista())
  expect(await screen.findByText(/^Plan preparado · esta semana no entrena/)).toBeOnTheScreen()
  expect(screen.queryByText("Sin plan esta semana")).toBeNull()
  expect(screen.queryByRole("button", { name: /Crear plan/ })).toBeNull()
})

it("solo marca sin plan la semana en curso: una anterior sin sesiones no es un hueco", async () => {
  const sinSesiones = { ...cliente, sesionesPrevistas: 0, sesionesEnviadas: 0, ejercicios: [] }
  pedir.mockResolvedValue(resumen([sinSesiones]))
  await render(vista())
  expect(await screen.findByText("Sin plan esta semana")).toBeOnTheScreen()
  pedir.mockResolvedValue({ ...resumen([sinSesiones]), semana: "2026-10-19" })
  await fireEvent.press(screen.getByRole("button", { name: "Semana anterior" }))
  expect(await screen.findByText("Sin envíos esta semana")).toBeOnTheScreen()
  expect(screen.queryByText("Sin plan esta semana")).toBeNull()
  expect(screen.queryByRole("button", { name: /Crear plan/ })).toBeNull()
})

describe("cartera numerosa", () => {
  const ana = (n: number): Cliente => ({
    ...cliente,
    clienteId: `c${n}`,
    nombre: n === 3 ? "Ángela" : `Cliente ${n.toString().padStart(2, "0")}`,
    apellidos: n === 3 ? "Núñez" : null,
  })
  const cartera = Array.from({ length: 30 }, (_, n) => ana(n))
  const conMolestia: Cliente = {
    ...ana(7),
    molestiasAbiertas: [
      {
        id: "m",
        sesionId: "s",
        zona: "hombro",
        intensidad: 5,
        nivel: "ambar",
        creadaEn: "2026-10-28T10:00:00Z",
      },
    ],
  }

  it("busca por nombre sin distinguir tildes ni mayúsculas y vuelve a empezar los tramos", async () => {
    pedir.mockResolvedValue(resumen(cartera))
    await render(vista())
    expect(await screen.findAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(12)
    await fireEvent.press(screen.getByRole("button", { name: /^Mostrar más clientes/ }))
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(24)
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente por nombre"), "angela NUNEZ")
    const tarjetas = screen.getAllByRole("button", { name: /^Ver ficha de/ })
    expect(tarjetas).toHaveLength(1)
    expect(tarjetas[0]).toHaveProp(
      "accessibilityLabel",
      expect.stringContaining("Ver ficha de Ángela Núñez"),
    )
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente por nombre"), "zzz")
    expect(screen.getByText("Nadie coincide con la búsqueda")).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente por nombre"), "")
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(12)
  })

  it("permite encontrar a alguien fuera del filtro sin borrar el nombre ni repetir consultas", async () => {
    pedir.mockResolvedValue(resumen([...cartera.slice(0, 7), conMolestia, ...cartera.slice(8)]))
    await render(vista())
    await fireEvent.press(await screen.findByRole("button", { name: "Requieren atención · 1" }))
    const campo = screen.getByLabelText("Buscar cliente por nombre")
    await fireEvent.changeText(campo, "NUNEZ")
    expect(screen.getByText("Hay un cliente fuera de este filtro")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Ver en Todos" }))
    expect(campo).toHaveDisplayValue("NUNEZ")
    expect(screen.getByText("Ángela Núñez")).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Todos · 30" })).toBeSelected()
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(cargarTrabajo).toHaveBeenCalledTimes(1)
  })

  it("separa la falta de plan de los planes sin envíos", async () => {
    pedir.mockResolvedValue(
      resumen([
        { ...ana(0), sesionesPrevistas: 0, sesionesEnviadas: 0, ejercicios: [] },
        { ...ana(1), sesionesEnviadas: 0, ejercicios: [] },
        ...cartera.slice(2),
      ]),
    )
    await render(vista())
    const filtros = await screen.findByRole("button", { name: "Filtros de clientes" })
    expect(screen.queryByText("Sin plan · 1")).toBeNull()
    await fireEvent.press(filtros)
    await fireEvent.press(await screen.findByText("Sin plan · 1"))
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(1)
    expect(screen.getByText("Cliente 00")).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Quitar filtro Sin plan" })).toBeOnTheScreen()
    await fireEvent.press(filtros)
    await fireEvent.press(screen.getByText("Sin envíos · 1"))
    expect(screen.getByText("Cliente 01")).toBeOnTheScreen()
    expect(screen.queryByText("Cliente 00")).toBeNull()
  })

  it("filtra a quienes acaban el plan, lleva a preparar el siguiente y no arrastra el filtro a otra semana", async () => {
    pedir.mockResolvedValue(resumen([{ ...ana(0), planHasta: "2026-10-30" }, ...cartera.slice(1)]))
    await render(vista())
    await fireEvent.press(await screen.findByRole("button", { name: "Filtros de clientes" }))
    await fireEvent.press(await screen.findByText("Acaban plan · 1"))
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(1)
    expect(screen.getByText("El plan acaba esta semana")).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole("button", { name: /^Preparar el siguiente plan de Cliente 00/ }),
    )
    expect(abrir).toHaveBeenLastCalledWith({
      pathname: "/entrenador/cliente/[id]/plan",
      params: { id: ana(0).clienteId },
    })
    pedir.mockResolvedValue({ ...resumen(cartera), semana: "2026-10-19" })
    await fireEvent.press(screen.getByRole("button", { name: "Semana anterior" }))
    expect(screen.queryByRole("button", { name: "Quitar filtro Acaban plan" })).toBeNull()
  })

  it("cuenta y filtra a quienes requieren atención, con los de atención primero", async () => {
    pedir.mockResolvedValue(resumen([...cartera.slice(0, 7), conMolestia, ...cartera.slice(8)]))
    await render(vista())
    const todos = await screen.findByRole("button", { name: "Todos · 30" })
    expect(todos).toBeSelected()
    const atencion = screen.getByRole("button", { name: "Requieren atención · 1" })
    expect(atencion).not.toBeSelected()
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })[0]).toHaveProp(
      "accessibilityLabel",
      expect.stringContaining("Ver ficha de Cliente 07"),
    )
    await fireEvent.press(atencion)
    expect(atencion).toBeSelected()
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(1)
    await fireEvent.changeText(screen.getByLabelText("Buscar cliente por nombre"), "Cliente 01")
    expect(screen.getByText("Hay un cliente fuera de este filtro")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Todos · 30" }))
    expect(screen.getAllByRole("button", { name: /^Ver ficha de/ })).toHaveLength(1)
  })

  it("avisa de que nadie requiere atención cuando el filtro queda vacío", async () => {
    pedir.mockResolvedValue(resumen(cartera))
    await render(vista())
    await fireEvent.press(await screen.findByRole("button", { name: "Requieren atención · 0" }))
    expect(screen.getByText("Ahora mismo nadie requiere atención")).toBeOnTheScreen()
  })

  it("no ofrece búsqueda ni filtros a una cartera pequeña", async () => {
    pedir.mockResolvedValue(resumen(cartera.slice(0, 5)))
    await render(vista())
    await screen.findAllByRole("button", { name: /^Ver ficha de/ })
    expect(screen.queryByLabelText("Buscar cliente por nombre")).toBeNull()
    expect(screen.queryByRole("button", { name: /^Requieren atención/ })).toBeNull()
  })
})

it("resume una semana sin marcas en una línea con la última sesión enviada", async () => {
  pedir.mockResolvedValue(
    resumen([
      {
        ...cliente,
        sesionesEnviadas: 0,
        ultimaFechaEnviada: "2026-10-23",
        ejercicios: Array.from({ length: 8 }, (_, n) => ({
          ...cliente.ejercicios[0]!,
          ejercicioId: `ejercicio-${n}`,
          nombre: `Ejercicio ${n}`,
          mejorSerie: null,
          comparacion: null,
          record: false,
        })),
      },
    ]),
  )
  await render(vista())
  const texto = "Sin envíos esta semana · último: viernes 23 oct"
  expect(await screen.findByText(texto)).toBeOnTheScreen()
  expect(screen.queryByText(/Ejercicio \d/)).toBeNull()
  expect(screen.queryByText("Sin marca esta semana")).toBeNull()
  expect(screen.queryByText("Sin envíos desde el lunes")).toBeNull()
  expect(screen.queryByRole("button", { name: /Ver todos los ejercicios/ })).toBeNull()
  expect(screen.getByRole("button", { name: /^Ver ficha de Ana López/ })).toHaveProp(
    "accessibilityLabel",
    expect.stringContaining(texto),
  )
})

it("no inventa una fecha si no hay historial ni confunde envíos sin marcas con falta de envíos", async () => {
  pedir.mockResolvedValue(
    resumen([
      { ...cliente, sesionesEnviadas: 0, ejercicios: [], ultimaFechaEnviada: null },
      { ...cliente, clienteId: "b", nombre: "Berta", ejercicios: [] },
    ]),
  )
  await render(vista())
  expect(await screen.findByText("Sin envíos esta semana")).toBeOnTheScreen()
  expect(screen.getByText("Sin marcas esta semana")).toBeOnTheScreen()
  expect(screen.queryByText(/último:/)).toBeNull()
  expect(screen.getByText("0/3")).toBeOnTheScreen()
  expect(screen.getByText("2/3")).toBeOnTheScreen()
})

it("muestra cuatro ejercicios como máximo, prioriza marcas e historial y enlaza a Progreso", async () => {
  const ejercicio = cliente.ejercicios[0]!
  pedir.mockResolvedValue(
    resumen([
      {
        ...cliente,
        ejercicios: [
          {
            ...ejercicio,
            ejercicioId: "ausente",
            nombre: "Ausente",
            mejorSerie: null,
            sesionesConMarca: 100,
          },
          ...[2, 4, 7, 1, 10].map((sesionesConMarca) => ({
            ...ejercicio,
            ejercicioId: `ejercicio-${sesionesConMarca}`,
            nombre: `Ejercicio ${sesionesConMarca}`,
            sesionesConMarca,
          })),
        ],
      },
    ]),
  )
  await render(vista())
  expect((await screen.findAllByText(/^Ejercicio /)).map((nodo) => nodo.props.children)).toEqual([
    "Ejercicio 10",
    "Ejercicio 7",
    "Ejercicio 4",
    "Ejercicio 2",
  ])
  expect(screen.queryByText("Ausente")).toBeNull()
  expect(screen.queryByText("Ejercicio 1")).toBeNull()
  const tarjeta = screen.getByRole("button", { name: /^Ver ficha de Ana López/ })
  expect(tarjeta.props.accessibilityLabel).not.toContain("Ausente")
  expect(tarjeta.props.accessibilityLabel).not.toContain("Ejercicio 1.")
  await fireEvent.press(
    screen.getByRole("button", { name: "Ver todos los ejercicios de Ana López" }),
  )
  expect(abrir).toHaveBeenLastCalledWith({
    pathname: "/entrenador/cliente/[id]/progreso",
    params: { id: "a" },
  })
})

it("cambia semanas sin aceptar respuestas tardías ni permitir semanas futuras", async () => {
  let resolver!: (datos: ResumenSemanal) => void
  pedir.mockReturnValueOnce(
    new Promise((r) => {
      resolver = r
    }),
  )
  await render(vista())
  expect(screen.getByLabelText("Cargando resumen semanal")).toHaveProp("accessibilityState", {
    busy: true,
  })
  pedir.mockResolvedValueOnce({
    ...resumen([{ ...cliente, ejercicios: [] }]),
    semana: "2026-10-19",
  })
  await fireEvent.press(screen.getByRole("button", { name: "Semana anterior" }))
  expect(pedir).toHaveBeenLastCalledWith(
    "/entrenamiento/resumen-semanal?semana=2026-10-19",
    ResumenSemanalSchema,
    expect.anything(),
  )
  expect(await screen.findByText("Sin marcas esta semana")).toBeOnTheScreen()
  await act(() => resolver(resumen([{ ...cliente, nombre: "Tardía" }])))
  expect(screen.queryByText("Tardía López")).toBeNull()
  expect(screen.getByText("19 oct — 25 oct")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Semana siguiente" }))
  expect(screen.getByRole("button", { name: "Semana siguiente" })).toBeDisabled()
})

it("reintenta un fallo y conserva marcas ante un error de actualización", async () => {
  pedir.mockRejectedValueOnce(new Error("Sin red"))
  await render(vista())
  expect(await screen.findByRole("alert")).toBeOnTheScreen()
  pedir.mockResolvedValueOnce(resumen([cliente]))
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(await screen.findByText("Ana López")).toBeOnTheScreen()
  pedir.mockRejectedValueOnce(new Error("Sin red"))
  await act(async () => {
    jest.advanceTimersByTime(REFRESCO_RESUMEN_MS)
  })
  expect(screen.getByRole("alert")).toBeOnTheScreen()
  expect(screen.getByText("Ana López")).toBeOnTheScreen()
})

it("oculta datos si se revoca el permiso y detiene reintentos automáticos", async () => {
  pedir.mockResolvedValueOnce(resumen([cliente]))
  await render(vista())
  pedir.mockRejectedValueOnce(new ErrorDePermiso())
  await act(async () => {
    jest.advanceTimersByTime(REFRESCO_RESUMEN_MS)
  })
  expect(screen.getByRole("alert")).toHaveTextContent(/No tienes permiso/)
  expect(screen.queryByText("Ana López")).toBeNull()
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
  await act(async () => {
    jest.advanceTimersByTime(3 * REFRESCO_RESUMEN_MS)
  })
  expect(pedir).toHaveBeenCalledTimes(2)
})

it("refresca cada minuto, no cada pocos segundos, sin recargar tareas ni solapar consultas", async () => {
  await render(vista())
  await act(async () => {
    jest.advanceTimersByTime(REFRESCO_RESUMEN_MS - 1)
  })
  expect(pedir).toHaveBeenCalledTimes(1)
  let resolver!: (datos: ResumenSemanal) => void
  pedir.mockReturnValueOnce(
    new Promise((r) => {
      resolver = r
    }),
  )
  await act(async () => {
    jest.advanceTimersByTime(1)
  })
  expect(pedir).toHaveBeenCalledTimes(2)
  await act(async () => {
    jest.advanceTimersByTime(3 * REFRESCO_RESUMEN_MS)
  })
  expect(pedir).toHaveBeenCalledTimes(2)
  await act(() => resolver(resumen()))
  await act(async () => {
    jest.advanceTimersByTime(REFRESCO_RESUMEN_MS)
  })
  expect(pedir).toHaveBeenCalledTimes(3)
  expect(cargarTrabajo).toHaveBeenCalledTimes(1)
})

it("pausa en segundo plano y al perder foco y refresca al volver", async () => {
  await render(vista())
  await act(() => actividad("background"))
  await act(async () => {
    jest.advanceTimersByTime(3 * REFRESCO_RESUMEN_MS)
  })
  expect(pedir).toHaveBeenCalledTimes(1)
  await act(() => actividad("active"))
  expect(pedir).toHaveBeenCalledTimes(2)
  mockEnfocada = false
  await screen.rerender(vista())
  await act(async () => {
    jest.advanceTimersByTime(3 * REFRESCO_RESUMEN_MS)
    actividad("active")
  })
  expect(pedir).toHaveBeenCalledTimes(2)
  mockEnfocada = true
  await screen.rerender(vista())
  expect(pedir).toHaveBeenCalledTimes(3)
})

it("no consulta inactiva y cancela al desmontar", async () => {
  AppState.currentState = "background"
  pedir.mockReturnValueOnce(new Promise(() => undefined))
  await render(vista())
  expect(pedir).not.toHaveBeenCalled()
  await act(() => actividad("active"))
  const signal = pedir.mock.calls[0]![2].signal as AbortSignal
  await screen.unmount()
  expect(signal.aborted).toBe(true)
  await act(async () => {
    jest.advanceTimersByTime(3 * REFRESCO_RESUMEN_MS)
  })
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("descarta una consulta cancelada en segundo plano aunque llegue después de reactivarse", async () => {
  let resolver!: (datos: ResumenSemanal) => void
  pedir.mockReturnValueOnce(
    new Promise((r) => {
      resolver = r
    }),
  )
  await render(vista())
  const signal = pedir.mock.calls[0]![2].signal as AbortSignal
  await act(() => actividad("background"))
  expect(signal.aborted).toBe(true)
  pedir.mockResolvedValueOnce(resumen([cliente]))
  await act(() => actividad("active"))
  await act(() => resolver(resumen([{ ...cliente, nombre: "Tardía" }])))
  expect(screen.getByText("Ana López")).toBeOnTheScreen()
  expect(screen.queryByText("Tardía López")).toBeNull()
})

describe("lo enseña todo de una vez", () => {
  const pendiente = { id: "p", nombre: "Paz", apellidos: null } as never
  const altas: TrabajoEntrenador = { pendientes: { usuarios: [pendiente], total: 1 } }
  const avisar = (aviso: string): Promise<void> => act(() => mockAvisos[aviso]?.alSaber?.(aviso))
  beforeEach(() => jest.mocked(cargarTrabajo).mockResolvedValue(altas))

  it("las altas esperan al resumen para no empujar la lista al llegar", async () => {
    let resolver!: (datos: ResumenSemanal) => void
    pedir.mockReturnValueOnce(new Promise((r) => (resolver = r)))
    await render(vista())
    await act(() => jest.advanceTimersByTimeAsync(5000))
    expect(screen.queryByRole("button", { name: "Activar a Paz" })).toBeNull()
    await act(() => resolver(resumen([cliente])))
    expect(screen.getByRole("button", { name: "Activar a Paz" })).toBeOnTheScreen()
    expect(screen.getByText("Ana López")).toBeOnTheScreen()
  })

  it("el resumen no espera más de la cuenta a unas altas que no llegan", async () => {
    jest.mocked(cargarTrabajo).mockReturnValue(new Promise(() => undefined))
    pedir.mockResolvedValue(resumen([cliente]))
    await render(vista())
    await act(() => jest.advanceTimersByTimeAsync(PACIENCIA_MS - 50))
    expect(screen.queryByText("Ana López")).toBeNull()
    await act(() => jest.advanceTimersByTimeAsync(60))
    expect(screen.getByText("Ana López")).toBeOnTheScreen()
  })

  it("la primera vez en el dispositivo espera también a los avisos", async () => {
    jest.mocked(habiaPendientes).mockReturnValue(null)
    pedir.mockResolvedValue(resumen([cliente]))
    await render(vista())
    await avisar("plan")
    expect(mockAvisos.leads?.oculto).toBe(true)
    expect(screen.queryByText("Ana López")).toBeNull()
    await avisar("leads")
    expect(mockAvisos.leads?.oculto).toBe(false)
    expect(screen.getByText("Ana López")).toBeOnTheScreen()
    expect(screen.getByText("26 oct — 1 nov")).toBeOnTheScreen()
    jest.mocked(habiaPendientes).mockReturnValue(false)
  })
})

it("mantiene el resumen si fallan tareas y ofrece su reintento independiente", async () => {
  jest.mocked(cargarTrabajo).mockRejectedValueOnce(new Error("Sin red"))
  pedir.mockResolvedValue(resumen([cliente]))
  await render(vista())
  expect(await screen.findByText("Ana López")).toBeOnTheScreen()
  expect(screen.getByRole("alert")).toHaveTextContent("No se pudieron cargar las tareas.")
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(cargarTrabajo).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole("alert")).toBeNull()
})

it("respeta movimiento reducido al mostrar tarjetas y cambiar de semana", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
  pedir.mockResolvedValue(resumen([cliente]))
  await render(vista())
  expect(await screen.findByText("Press inclinado")).toBeOnTheScreen()
  jest.mocked(withTiming).mockClear()
  pedir.mockResolvedValue({ ...resumen([cliente]), semana: "2026-10-19" })
  await fireEvent.press(screen.getByRole("button", { name: "Semana anterior" }))
  expect(withTiming).not.toHaveBeenCalled()
})

it("anuncia las cargas en el nombre accesible aunque el lector omita las indicaciones", async () => {
  pedir.mockResolvedValue(resumen([cliente]))
  await render(vista())
  const tarjeta = await screen.findByRole("button", {
    name: /^Abrir sesión de Ana López. Press inclinado/,
  })
  expect(tarjeta.props.accessibilityLabel).toContain("62,5 kg × 10 @ RIR —")
  expect(tarjeta.props.accessibilityLabel).toContain("Sube · +2,5 kg · +1 rep")
})

it("si falla solo el agregado no inventa cifras semanales y conserva los pendientes", async () => {
  pedir.mockRejectedValueOnce(new Error("Sin red"))
  jest.mocked(cargarTrabajo).mockResolvedValue({
    pendientes: { usuarios: [{ id: "p", nombre: "Paz", apellidos: "López" } as never], total: 1 },
  })
  await render(vista())
  expect(await screen.findByRole("button", { name: "Activar a Paz López" })).toBeOnTheScreen()
  expect(screen.queryByText(/sesiones enviadas/)).toBeNull()
  expect(screen.queryByRole("button", { name: /Crear plan/ })).toBeNull()
})

it("no vacía las altas mientras se actualizan ni permite dos recargas simultáneas", async () => {
  const pendiente = { id: "p", nombre: "Paz", apellidos: null } as never
  jest
    .mocked(cargarTrabajo)
    .mockResolvedValueOnce({ pendientes: { usuarios: [pendiente], total: 1 } })
  await render(vista())
  expect(await screen.findByRole("button", { name: "Activar a Paz" })).toBeOnTheScreen()
  let resolver!: (datos: TrabajoEntrenador) => void
  jest.mocked(cargarTrabajo).mockReturnValueOnce(
    new Promise((fin) => {
      resolver = fin
    }),
  )
  const actualizar = screen.getByRole("button", { name: "Actualizar el resumen semanal" })
  await fireEvent.press(actualizar)
  expect(screen.getByRole("button", { name: "Activar a Paz" })).toBeOnTheScreen()
  expect(actualizar).toBeDisabled()
  await fireEvent.press(actualizar)
  expect(cargarTrabajo).toHaveBeenCalledTimes(2)
  await act(() => resolver(vacio))
  expect(actualizar).toBeEnabled()
  expect(screen.queryByRole("button", { name: "Activar a Paz" })).toBeNull()
})

it("el cambio de cuenta no muestra los clientes ni las altas de la anterior", async () => {
  pedir.mockResolvedValue(resumen([cliente]))
  const pendiente = { id: "p", nombre: "Paz", apellidos: null } as never
  jest
    .mocked(cargarTrabajo)
    .mockResolvedValueOnce({ pendientes: { usuarios: [pendiente], total: 1 } })
  await render(vista())
  const señal = jest.mocked(cargarTrabajo).mock.calls[0]![2]!
  expect(await screen.findByText("Ana López")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Activar a Paz" })).toBeOnTheScreen()
  const otra = jest.fn(() => new Promise<never>(() => undefined))
  jest.mocked(cargarTrabajo).mockReturnValueOnce(new Promise(() => undefined))
  await screen.rerender(<InicioEntrenador nombre="Luis" pedir={otra} abrir={abrir} />)
  expect(señal.aborted).toBe(true)
  expect(screen.queryByText("Ana López")).toBeNull()
  expect(screen.queryByRole("button", { name: "Activar a Paz" })).toBeNull()
  const ultima = jest.mocked(cargarTrabajo).mock.calls.at(-1)![2]!
  await screen.unmount()
  expect(ultima.aborted).toBe(true)
})

it("actualiza a mano sin vaciar lo que se ve y muestra que está ocupado", async () => {
  pedir.mockResolvedValue(resumen([cliente]))
  await render(vista())
  expect(await screen.findByText("Ana López")).toBeOnTheScreen()
  let resolver!: (datos: ResumenSemanal) => void
  pedir.mockReturnValueOnce(
    new Promise((r) => {
      resolver = r
    }),
  )
  await fireEvent.press(screen.getByRole("button", { name: "Actualizar el resumen semanal" }))
  expect(pedir).toHaveBeenCalledTimes(2)
  expect(screen.getByText("Ana López")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Actualizar el resumen semanal" })).toBeDisabled()
  await act(() => resolver(resumen([{ ...cliente, nombre: "Berta" }])))
  expect(await screen.findByText("Berta López")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Actualizar el resumen semanal" })).toBeEnabled()
})

describe("seguimiento desde la semana", () => {
  const lesion: Cliente["molestiasAbiertas"][number] = {
    id: "m",
    sesionId: "s",
    zona: "codo",
    intensidad: 5,
    nivel: "ambar",
    creadaEn: "2026-10-28T10:00:00Z",
  }
  const descenso = { ...cliente.ejercicios[0]!, estado: "Baja" as const, record: false }

  it("permite empezar desde el vacío con alta de cliente y refresca las activaciones al actualizar", async () => {
    await render(vista())
    await fireEvent.press(
      await screen.findByRole("button", { name: "Dar de alta a mi primer cliente" }),
    )
    expect(abrir).toHaveBeenLastCalledWith("/cliente/nuevo")
    jest.mocked(cargarTrabajo).mockResolvedValueOnce({
      pendientes: { usuarios: [{ id: "p", nombre: "Paz", apellidos: null } as never], total: 1 },
    })
    await fireEvent.press(screen.getByRole("button", { name: "Actualizar el resumen semanal" }))
    expect(await screen.findByRole("button", { name: "Activar a Paz" })).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: "Dar de alta a mi primer cliente" })).toBeNull()
  })

  it("permite filtrar a los que tienen entregas pendientes desde el total de sesiones", async () => {
    pedir.mockResolvedValue(
      resumen([
        cliente,
        { ...cliente, clienteId: "b", nombre: "Berta", sesionesEnviadas: 3 },
        {
          ...cliente,
          clienteId: "c",
          nombre: "Cris",
          sesionesPrevistas: 0,
          sesionesEnviadas: 0,
          ejercicios: [],
        },
      ]),
    )
    await render(vista())
    const pendientes = await screen.findByRole("button", { name: /^Sesiones, 5 de 6 enviadas/ })
    await fireEvent.press(pendientes)
    expect(pendientes).toBeSelected()
    expect(screen.getByText("Ana López")).toBeOnTheScreen()
    expect(screen.queryByText("Berta López")).toBeNull()
    expect(screen.queryByText("Cris López")).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Todos · 3" }))
    expect(screen.getByText("Berta López")).toBeOnTheScreen()
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it("abre la persona correcta desde el motivo del aviso sin ocultar una bajada fuera de las cuatro marcas", async () => {
    const regulares = Array.from({ length: 5 }, (_, i) => ({
      ...cliente.ejercicios[0]!,
      nombre: "Marca " + i,
      ejercicioId: "d" + i,
      sesionesConMarca: 22,
    }))
    pedir.mockResolvedValue(
      resumen([
        { ...cliente, molestiasAbiertas: [lesion, { ...lesion, id: "m2" }] },
        { ...cliente, clienteId: "b", nombre: "Berta", ejercicios: [...regulares, descenso] },
      ]),
    )
    await render(vista())
    await fireEvent.press(await screen.findByRole("button", { name: "Molestias · 1" }))
    expect(screen.queryByText("Berta López")).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Ver molestias de Ana López" }))
    expect(abrir).toHaveBeenLastCalledWith({
      pathname: "/entrenador/cliente/[id]/molestias",
      params: { id: "a" },
    })
    await fireEvent.press(screen.getByRole("button", { name: "Descensos · 1" }))
    expect(screen.queryByText("Ana López")).toBeNull()
    expect(screen.getByText("Press inclinado")).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole("button", { name: "Ver descenso en Press inclinado de Berta López" }),
    )
    expect(abrir).toHaveBeenLastCalledWith({
      pathname: "/entrenador/cliente/[id]/ejercicio/[ejercicioId]",
      params: { id: "b", ejercicioId: "press" },
    })
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it("al compactar mantiene las molestias y los accesos sin repetir consultas", async () => {
    pedir.mockResolvedValue(
      resumen([
        { ...cliente, molestiasAbiertas: [lesion] },
        { ...cliente, clienteId: "b", nombre: "Berta" },
      ]),
    )
    await render(vista())
    await fireEvent.press(await screen.findByRole("button", { name: "Vista compacta" }))
    expect(screen.queryByText("Press inclinado")).toBeNull()
    expect(screen.getByText("Codo · 5 de 10 · abierta")).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Ver molestias de Ana López" })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Mostrar marcas" }))
    expect(screen.getAllByText("Press inclinado")).toHaveLength(2)
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it("abre la agenda de quien no ha enviado nada y permite volver desde una semana anterior", async () => {
    const sinEnvios = { ...cliente, sesionesEnviadas: 0, ejercicios: [] }
    pedir.mockResolvedValue(resumen([sinEnvios]))
    await render(vista())
    await fireEvent.press(await screen.findByRole("button", { name: "Ver semana de Ana López" }))
    expect(abrir).toHaveBeenLastCalledWith({
      pathname: "/entrenador/cliente/[id]/entrenos",
      params: { id: "a" },
    })
    pedir.mockResolvedValueOnce({ ...resumen([sinEnvios]), semana: "2026-10-19" })
    await fireEvent.press(screen.getByRole("button", { name: "Semana anterior" }))
    expect(screen.queryByRole("button", { name: "Ver semana de Ana López" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Volver a esta semana" }))
    expect(await screen.findByRole("button", { name: "Ver semana de Ana López" })).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: "Volver a esta semana" })).toBeNull()
  })

  it("no deja al entrenador en una página vacía al activar al último cliente", async () => {
    const paz = { id: "p", nombre: "Paz", apellidos: null } as never
    const ayer = { pendientes: { usuarios: [paz], total: 9 } }
    jest
      .mocked(cargarTrabajo)
      .mockResolvedValueOnce(ayer)
      .mockResolvedValueOnce({ pendientes: { usuarios: [], total: 8 } })
      .mockResolvedValueOnce({ pendientes: { usuarios: [paz], total: 8 } })
    await render(vista())
    await fireEvent.press(
      await screen.findByRole("button", { name: "Siguientes pendientes de activar" }),
    )
    expect(cargarTrabajo).toHaveBeenLastCalledWith(
      pedir,
      0,
      expect.objectContaining({ aborted: false }),
    )
    expect(await screen.findByText("Pendientes de activar · 1–1 de 8")).toBeOnTheScreen()
  })
})

it("si se recorre la lista de activaciones conserva la sección abierta al volver al primer tramo", async () => {
  pedir.mockResolvedValue(resumen([cliente, { ...cliente, clienteId: "b", nombre: "Berta" }]))
  const paz = { id: "p", nombre: "Paz", apellidos: null } as never
  const primera = { pendientes: { usuarios: [paz], total: 9 } }
  jest.mocked(cargarTrabajo).mockResolvedValue(primera)
  await render(vista())
  await fireEvent.press(
    await screen.findByRole("button", { name: "Pendientes de activar · 9 Ver" }),
  )
  await fireEvent.press(screen.getByRole("button", { name: "Siguientes pendientes de activar" }))
  await fireEvent.press(screen.getByRole("button", { name: "Pendientes de activar anteriores" }))
  expect(screen.getByRole("button", { name: "Activar a Paz" })).toBeOnTheScreen()
})

it("el resumen que seguía la semana actual salta al lunes tras volver de segundo plano", async () => {
  jest.setSystemTime(new Date("2026-11-01T22:55:00Z"))
  pedir.mockResolvedValue(resumen([cliente]))
  await render(vista())
  expect(await screen.findByText("26 oct — 1 nov")).toBeOnTheScreen()
  await act(() => actividad("background"))
  jest.setSystemTime(new Date("2026-11-01T23:10:00Z"))
  pedir.mockResolvedValue({ ...resumen([cliente]), semana: "2026-11-02" })
  await act(() => actividad("active"))
  expect(await screen.findByText("2 nov — 8 nov")).toBeOnTheScreen()
  expect(pedir).toHaveBeenLastCalledWith(
    "/entrenamiento/resumen-semanal?semana=2026-11-02",
    ResumenSemanalSchema,
    expect.anything(),
  )
})

it("abre la bandeja de fotos sin descargar imágenes desde el panel", async () => {
  await render(vista())
  await fireEvent.press(await screen.findByRole("button", { name: "Fotos de progreso" }))
  expect(abrir).toHaveBeenLastCalledWith("/entrenador/fotos")
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("permite abrir la agenda completa sin elegir un cliente", async () => {
  await render(vista())
  await fireEvent.press(await screen.findByRole("button", { name: "Abrir agenda de reservas" }))
  expect(abrir).toHaveBeenLastCalledWith("/reservas")
})

it("si toda una cartera pequeña empieza sin sesiones va directamente a preparar planes", async () => {
  const ana = { ...cliente, sesionesPrevistas: 0, sesionesEnviadas: 0, ejercicios: [] }
  pedir.mockResolvedValue(resumen([ana, { ...ana, clienteId: "b", nombre: "Berta" }]))
  await render(vista())
  expect(await screen.findByRole("header", { name: "Planes pendientes" })).toBeOnTheScreen()
  expect(screen.queryByText("Vista compacta")).toBeNull()
  expect(screen.queryByText("Sin sesiones previstas")).toBeNull()
  expect(screen.getAllByText("Sin plan esta semana")).toHaveLength(2)
  await fireEvent.press(screen.getByRole("button", { name: "Crear plan para Berta López" }))
  expect(abrir).toHaveBeenLastCalledWith({
    pathname: "/entrenador/cliente/[id]/plan",
    params: { id: "b" },
  })
  await fireEvent.press(screen.getByRole("button", { name: "Dar de alta a un cliente" }))
  expect(abrir).toHaveBeenLastCalledWith("/cliente/nuevo")
})

it("el saludo personaliza la portada sin exponer los apellidos del entrenador", async () => {
  await render(<InicioEntrenador nombre="  Carlos García  " pedir={pedir} abrir={abrir} />)
  expect(screen.getByRole("header", { name: "Hola, Carlos" })).toBeOnTheScreen()
  expect(screen.queryByText(/García/)).toBeNull()
  expect(screen.getByRole("button", { name: "Abrir agenda de reservas" })).toBeEnabled()
})
