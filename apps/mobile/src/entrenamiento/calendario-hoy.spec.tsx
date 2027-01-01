import * as ReactNative from "react-native"
import { AppState, type AppStateStatus } from "react-native"
import { act, fireEvent, render, screen } from "@testing-library/react-native"
import type { ListadoSesiones } from "@alpha-omega/shared"

import { CalendarioHoy } from "./calendario-hoy"
import { filasDelMes } from "./mes-calendario"
import { fechaLegible, lunesDeSemana } from "./fechas"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"

jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
let mockFoco = 0
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto, mockFoco]),
}))

const hoy = "2028-02-15"
const propiedades = {
  semana: lunesDeSemana(hoy),
  hoy,
  sesiones: [],
  deportes: [],
  empezadas: {},
  abrir: jest.fn(),
}

it("pinta febrero bisiesto completo y navega entre diciembre y enero", async () => {
  await render(<CalendarioHoy {...propiedades} />)
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  expect(
    screen.getByRole("button", { name: `${fechaLegible("2028-02-29")}: descanso` }),
  ).toBeOnTheScreen()
  expect(screen.queryByLabelText(/30 feb/)).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Mes anterior" }))
  expect(screen.getByRole("header", { name: "enero de 2028" })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Mes anterior" }))
  expect(screen.getByRole("header", { name: "diciembre de 2027" })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Mes siguiente" }))
  expect(screen.getByRole("header", { name: "enero de 2028" })).toBeOnTheScreen()
})

it("en un móvil estrecho los días de la semana siguen teniendo sitio para el dedo", async () => {
  const medidas = jest
    .spyOn(ReactNative, "useWindowDimensions")
    .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 1 })
  await render(<CalendarioHoy {...propiedades} />)
  expect(
    screen.getByRole("button", { name: `${fechaLegible("2028-02-16")}: descanso` }),
  ).toHaveStyle({ minWidth: 44 })
  medidas.mockRestore()
})

it("ignora la respuesta de un mes que ya no está seleccionado", async () => {
  let resolverFebrero!: (sesiones: ListadoSesiones["sesiones"]) => void
  let resolverMarzo!: (sesiones: ListadoSesiones["sesiones"]) => void
  const cargarMes = jest.fn(
    (mes: string) =>
      new Promise<ListadoSesiones["sesiones"]>((resolver) => {
        if (mes === "2028-02") resolverFebrero = resolver
        else resolverMarzo = resolver
      }),
  )
  await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  expect(screen.getByRole("progressbar", { name: "Cargando mes" })).toBeOnTheScreen()
  expect(screen.queryByLabelText(/descanso/)).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Mes siguiente" }))
  await act(async () => resolverMarzo([]))
  expect(
    screen.getByRole("button", { name: `${fechaLegible("2028-03-31")}: descanso` }),
  ).toBeOnTheScreen()
  await act(async () => resolverFebrero([]))
  expect(
    screen.getByRole("button", { name: `${fechaLegible("2028-03-31")}: descanso` }),
  ).toBeOnTheScreen()
  expect(screen.queryByLabelText(/29 feb/)).toBeNull()
})

it("anuncia pendiente, en curso y hecha y prioriza la sesión en curso", async () => {
  const agenda = {
    clienteId: "cliente",
    fechaOriginal: hoy,
    fechaActual: hoy,
    estado: "abierta" as const,
    revision: 0,
  }
  const abrir = jest.fn()
  await render(
    <CalendarioHoy
      {...propiedades}
      abrir={abrir}
      empezadas={{ activa: "2028-02-15T12:00:00Z" }}
      sesiones={[
        { agenda: { ...agenda, id: "pendiente" }, nombre: "Empuje", enviadoEn: null },
        { agenda: { ...agenda, id: "activa" }, nombre: "Tracción", enviadoEn: null },
        { agenda: { ...agenda, id: "hecha" }, nombre: "Pierna", enviadoEn: "2028-02-15T10:00:00Z" },
      ]}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  const dia = screen.getByRole("button", {
    name: `${fechaLegible(hoy)}, hoy: Empuje, pendiente, Tracción, en curso, Pierna, hecha`,
  })
  expect(dia).toHaveStyle({ minWidth: 44, minHeight: 52 })
  await fireEvent.press(dia)
  expect(abrir).toHaveBeenCalledWith("activa")
})

it("actualiza el mes al volver de una sesión", async () => {
  const cargarMes = jest.fn(async () => [])
  const vista = await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  expect(cargarMes).toHaveBeenCalledTimes(1)
  mockFoco += 1
  await vista.rerender(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
  expect(cargarMes).toHaveBeenCalledTimes(2)
})

it.each([
  [new ErrorDePermiso(), "No tienes permiso para acceder a estos datos."],
  [new ErrorDeSesion(), "Tu sesión ha caducado. Vuelve a entrar."],
])("retira el mes y no ofrece reintentar ante %s", async (error, mensaje) => {
  await render(
    <CalendarioHoy
      {...propiedades}
      cargarMes={jest.fn(async () => {
        throw error
      })}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  expect(await screen.findByText(mensaje)).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Reintentar mes" })).toBeNull()
  expect(screen.queryByLabelText(/descanso/)).toBeNull()
})

describe("estado de cada día sin depender del color", () => {
  const agenda = {
    clienteId: "cliente",
    fechaOriginal: hoy,
    fechaActual: hoy,
    estado: "abierta" as const,
    revision: 0,
  }

  it("la vista de semana anuncia pendiente, en curso y hecha", async () => {
    await render(
      <CalendarioHoy
        {...propiedades}
        empezadas={{ activa: "2028-02-15T12:00:00Z" }}
        sesiones={[
          { agenda: { ...agenda, id: "pendiente" }, nombre: "Empuje", enviadoEn: null },
          { agenda: { ...agenda, id: "activa" }, nombre: "Tracción", enviadoEn: null },
          {
            agenda: { ...agenda, id: "hecha" },
            nombre: "Pierna",
            enviadoEn: "2028-02-15T10:00:00Z",
          },
        ]}
      />,
    )
    expect(
      screen.getByRole("button", {
        name: `${fechaLegible(hoy)}, hoy: Empuje, pendiente, Tracción, en curso, Pierna, hecha`,
      }),
    ).toBeOnTheScreen()
  })

  it("cada estado lleva su propia forma además del color", async () => {
    await render(
      <CalendarioHoy
        {...propiedades}
        empezadas={{ activa: "2028-02-15T12:00:00Z" }}
        sesiones={[
          { agenda: { ...agenda, id: "pendiente" }, nombre: "Empuje", enviadoEn: null },
          { agenda: { ...agenda, id: "activa" }, nombre: "Tracción", enviadoEn: null },
        ]}
      />,
    )
    const oculto = { includeHiddenElements: true }
    // Pendiente: círculo vacío; en curso: triángulo (el icono de reproducir).
    expect(screen.getAllByTestId("marca-pendiente", oculto)).toHaveLength(1)
    expect(screen.getAllByTestId("marca-en-curso", oculto)).toHaveLength(1)
    expect(screen.queryAllByTestId("marca-hecha", oculto)).toHaveLength(0)
  })
})

it("pinta un mes parcial: las semanas sin datos no son descanso y se puede reintentar", async () => {
  const cargarMes = jest.fn(async () => ({ sesiones: [], sinDatos: [lunesDeSemana("2028-02-15")] }))
  await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  expect(
    await screen.findByText("No se han podido cargar todas las semanas del mes."),
  ).toBeOnTheScreen()
  expect(
    screen.getByRole("button", { name: `${fechaLegible("2028-02-15")}, hoy: sin cargar` }),
  ).toBeOnTheScreen()
  expect(
    screen.getByRole("button", { name: `${fechaLegible("2028-02-10")}: descanso` }),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar mes" }))
  expect(cargarMes).toHaveBeenCalledTimes(2)
})

it("cancela el mes anterior al navegar y deja de descargar al cerrar", async () => {
  const peticiones: AbortSignal[] = []
  const cargarMes = jest.fn((_: string, signal?: AbortSignal) => {
    if (signal) peticiones.push(signal)
    return new Promise<ListadoSesiones["sesiones"]>(() => undefined)
  })
  const vista = await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  expect(peticiones[0]?.aborted).toBe(false)
  await fireEvent.press(screen.getByRole("button", { name: "Mes siguiente" }))
  expect(peticiones[0]?.aborted).toBe(true)
  expect(peticiones[1]?.aborted).toBe(false)
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  expect(peticiones[1]?.aborted).toBe(true)
  await vista.unmount()
})

it("siempre alinea las siete columnas del lunes al domingo, incluso en febrero bisiesto", () => {
  for (const mes of ["2026-12", "2027-01", "2027-02", "2028-02", "2028-10"]) {
    const filas = filasDelMes(mes)
    for (const fila of filas) {
      expect(fila).toHaveLength(7)
      fila.forEach((fecha, columna) => {
        if (fecha) expect((new Date(fecha + "T00:00:00Z").getUTCDay() + 6) % 7).toBe(columna)
      })
    }
    const fechas = filas.flat().filter(Boolean)
    expect(fechas[0]).toBe(mes + "-01")
    expect(new Set(fechas).size).toBe(fechas.length)
  }
  expect(filasDelMes("2026-12")[3]?.[6]).toBe("2026-12-27")
  expect(filasDelMes("2027-02")).toHaveLength(4)
  expect(filasDelMes("2028-02").flat().filter(Boolean)).toHaveLength(29)
})

it("el atajo de hoy vuelve al mes de la semana actual tras varios cambios", async () => {
  await render(<CalendarioHoy {...propiedades} />)
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  await fireEvent.press(screen.getByRole("button", { name: "Mes anterior" }))
  await fireEvent.press(screen.getByRole("button", { name: "Mes anterior" }))
  await fireEvent.press(screen.getByRole("button", { name: "Volver al mes de hoy" }))
  expect(screen.getByRole("header", { name: "febrero de 2028" })).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Volver al mes de hoy" })).toBeNull()
})

it("si hay dos entrenos pendientes el mismo día se puede abrir el segundo", async () => {
  const abrir = jest.fn()
  const agenda = {
    clienteId: "cliente",
    fechaOriginal: hoy,
    fechaActual: hoy,
    estado: "abierta" as const,
    revision: 0,
  }
  await render(
    <CalendarioHoy
      {...propiedades}
      abrir={abrir}
      sesiones={[
        { agenda: { ...agenda, id: "a" }, nombre: "Sentadilla", enviadoEn: null },
        { agenda: { ...agenda, id: "b" }, nombre: "Movilidad", enviadoEn: null },
      ]}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  await fireEvent.press(
    screen.getByRole("button", { name: /Sentadilla, pendiente, Movilidad, pendiente/ }),
  )
  expect(abrir).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Abrir Movilidad" }))
  expect(abrir).toHaveBeenCalledWith("b")
})

it("al volver al mes reciente no descarga otra vez y cierra la copia al salir", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2028-02-15T12:00:00Z"))
  try {
    const cargarMes = jest.fn().mockResolvedValue([])
    const pulsar = async (name: string) => fireEvent.press(screen.getByRole("button", { name }))
    const vista = await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
    await pulsar("Ver mes")
    await pulsar("Mes siguiente")
    await pulsar("Volver al mes de hoy")
    expect(cargarMes).toHaveBeenCalledTimes(2)
    await act(async () => jest.advanceTimersByTimeAsync(12_001))
    await pulsar("Mes siguiente")
    expect(cargarMes).toHaveBeenCalledTimes(3)
    await pulsar("Cerrar")
    await act(async () => jest.advanceTimersByTimeAsync(220))
    await pulsar("Ver mes")
    await pulsar("Mes siguiente")
    expect(cargarMes).toHaveBeenCalledTimes(5)
    await vista.unmount()
  } finally {
    jest.useRealTimers()
  }
})

it.each([{ sinDatos: ["2028-02-14"] }, { deCopia: true }])(
  "una respuesta parcial o de la copia nunca se reutiliza al navegar: %o",
  async (datos) => {
    const cargarMes = jest.fn().mockResolvedValue({ sesiones: [], ...datos })
    const vista = await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
    for (const name of ["Ver mes", "Mes siguiente", "Mes anterior"])
      await fireEvent.press(screen.getByRole("button", { name }))
    expect(cargarMes).toHaveBeenCalledTimes(3)
    await vista.unmount()
  },
)

it("al ir a segundo plano interrumpe el mes y al volver consulta de nuevo", async () => {
  const anterior = AppState.currentState
  AppState.currentState = "active"
  const escuchar = jest.spyOn(AppState, "addEventListener")
  const cargarMes = jest.fn().mockResolvedValue([])
  try {
    const vista = await render(<CalendarioHoy {...propiedades} cargarMes={cargarMes} />)
    await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
    expect(cargarMes).toHaveBeenCalledTimes(1)
    const aviso = escuchar.mock.calls.find(([evento]) => evento === "change")![1] as (
      estado: AppStateStatus,
    ) => void
    await act(async () => aviso("background"))
    expect(cargarMes.mock.calls[0][1].aborted).toBe(true)
    await act(async () => aviso("active"))
    expect(cargarMes).toHaveBeenCalledTimes(2)
    await vista.unmount()
  } finally {
    escuchar.mockRestore()
    AppState.currentState = anterior
  }
})
