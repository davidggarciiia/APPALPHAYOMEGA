import { AppState } from "react-native"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import type { ApiEntrenamiento } from "./api"
import type { ListadoSesiones, SesionCliente } from "@alpha-omega/shared"
import {
  ErrorDePermiso,
  ErrorDePeticion,
  ErrorDeRed,
  ErrorDeSesion,
  ErrorDelServidor,
} from "../lib/http"
import { SemanaEntrenamiento } from "./semana"
import { crearApiEntrenamiento } from "./api"
import { crearPeticionAutenticada } from "../lib/peticion-autenticada"
import { fechaLegible, hoyAgenda, lunesDeSemana, sumarDias } from "./fechas"
import { AgendaSemanal } from "./agenda-semanal"
import * as agendaSemanal from "./agenda-semanal"
import { almacenDispositivo } from "./almacen-dispositivo"
import { precargarSesiones } from "./precargar-sesiones"

let mockVisita = 0
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto, mockVisita]),
}))
jest.mock("./almacen-dispositivo", () => ({
  almacenDispositivo: { leer: jest.fn(), guardar: jest.fn() },
}))
jest.mock("./precargar-sesiones", () => ({
  precargarSesiones: jest.fn().mockResolvedValue(undefined),
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

beforeEach(() => {
  mockVisita = 0
  AppState.currentState = "active"
  ;(almacenDispositivo.leer as jest.Mock).mockReset().mockResolvedValue(null)
  ;(almacenDispositivo.guardar as jest.Mock).mockReset().mockResolvedValue(undefined)
})

function listadoDePrueba(nombre = "Fuerza guardada", fecha = lunesDeSemana()) {
  return {
    sesiones: [
      {
        agenda: {
          id: "10000000-0000-4000-8000-000000000000",
          clienteId: "cliente",
          fechaOriginal: fecha,
          fechaActual: fecha,
          estado: "abierta" as const,
          revision: 0,
        },
        nombre,
        enviadoEn: null,
      },
    ],
    total: 1,
  }
}

it("muestra la copia local sin esperar a que responda la red", async () => {
  const listado = listadoDePrueba()
  ;(almacenDispositivo.leer as jest.Mock).mockResolvedValue(listado)
  const api = { semana: jest.fn(() => new Promise(() => undefined)) } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal />)
  expect(await screen.findByText("Fuerza guardada")).toBeOnTheScreen()
  expect(screen.queryByRole("progressbar", { name: "Cargando entrenamientos" })).toBeNull()
  expect(api.semana).toHaveBeenCalledTimes(1)
})

it("conserva la lista al volver a enfocar mientras actualiza", async () => {
  const api = {
    semana: jest
      .fn()
      .mockResolvedValueOnce(listadoDePrueba())
      .mockImplementation(() => new Promise(() => undefined)),
  } as unknown as ApiEntrenamiento
  const abrir = jest.fn()
  const vista = await render(
    <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} copiaLocal />,
  )
  await screen.findByText("Fuerza guardada")
  mockVisita++
  await vista.rerender(
    <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} copiaLocal />,
  )
  expect(screen.getByText("Fuerza guardada")).toBeOnTheScreen()
  expect(screen.queryByRole("progressbar", { name: "Cargando entrenamientos" })).toBeNull()
})

it("al volver a Inicio conserva el plan ya leído mientras lo consulta otra vez", async () => {
  const bloque = { nombre: "Fuerza" }
  const api = {
    semana: jest.fn().mockResolvedValue(listadoDePrueba()),
    plan: jest
      .fn()
      .mockResolvedValueOnce({ plan: { id: "plan", bloque } })
      .mockImplementation(() => new Promise(() => undefined)),
    leerCliente: jest.fn().mockResolvedValue({ borrador: null }),
  } as unknown as ApiEntrenamiento
  const recibirBloque = jest.fn()
  const abrir = jest.fn()
  const inicio = () => (
    <SemanaEntrenamiento
      clienteId="cliente"
      api={api}
      abrir={abrir}
      resumenHoy
      recibirBloque={recibirBloque}
    />
  )
  const vista = await render(inicio())
  await waitFor(() => expect(recibirBloque).toHaveBeenLastCalledWith(bloque))
  mockVisita++
  await vista.rerender(inicio())
  expect(api.plan).toHaveBeenCalledTimes(2)
  expect(recibirBloque).toHaveBeenLastCalledWith(bloque)
})

it("solo prepara las próximas sesiones donde se le pide, y si falla no molesta", async () => {
  jest.mocked(precargarSesiones).mockClear().mockRejectedValueOnce(new Error("sin red"))
  const listado = listadoDePrueba()
  const api = { semana: jest.fn().mockResolvedValue(listado) } as unknown as ApiEntrenamiento
  const vista = await render(
    <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} />,
  )
  await screen.findByText("Fuerza guardada")
  expect(precargarSesiones).not.toHaveBeenCalled()
  await vista.unmount()
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} precargar />)
  await screen.findByText("Fuerza guardada")
  expect(precargarSesiones).toHaveBeenCalledWith(
    "cliente",
    api,
    listado.sesiones,
    expect.any(AbortSignal),
  )
  expect(screen.queryByRole("alert")).toBeNull()
})

it("sondea al cliente cada 15 segundos y no vuelve a cifrar ni leer documentos iguales", async () => {
  jest.useFakeTimers()
  const listado = listadoDePrueba()
  ;(almacenDispositivo.leer as jest.Mock).mockImplementation(async (_cuenta, clave) =>
    clave.startsWith("semana-") ? listado : null,
  )
  const api = {
    semana: jest.fn().mockResolvedValue(listado),
    leerCliente: jest.fn().mockResolvedValue({ borrador: null }),
  } as unknown as ApiEntrenamiento
  const vista = await render(
    <SemanaEntrenamiento
      clienteId="cliente"
      api={api}
      abrir={jest.fn()}
      copiaLocal
      detectarEmpezadas
    />,
  )
  const lecturas = (almacenDispositivo.leer as jest.Mock).mock.calls.length
  expect(almacenDispositivo.guardar).not.toHaveBeenCalled()
  await act(async () => {
    await jest.advanceTimersByTimeAsync(14_999)
  })
  expect(api.semana).toHaveBeenCalledTimes(1)
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1)
  })
  expect(api.semana).toHaveBeenCalledTimes(2)
  expect(almacenDispositivo.leer).toHaveBeenCalledTimes(lecturas)
  expect(almacenDispositivo.guardar).not.toHaveBeenCalled()
  const nuevos = listadoDePrueba("Fuerza actualizada")
  ;(api.semana as jest.Mock).mockResolvedValue(nuevos)
  await act(async () => {
    await jest.advanceTimersByTimeAsync(15_000)
  })
  expect(screen.getByText("Fuerza actualizada")).toBeOnTheScreen()
  expect(almacenDispositivo.guardar).toHaveBeenCalledTimes(1)
  expect(almacenDispositivo.guardar).toHaveBeenCalledWith(
    "cliente",
    `semana-${lunesDeSemana()}`,
    nuevos,
  )
  await vista.unmount()
  jest.useRealTimers()
})

it("los sondeos iguales no repintan la agenda y los cambios siguen llegando", async () => {
  jest.useFakeTimers()
  const agenda = jest.spyOn(agendaSemanal, "AgendaSemanal")
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    let nombre = "Fuerza guardada"
    const api = {
      semana: jest.fn(async () => listadoDePrueba(nombre)),
      leerCliente: jest.fn(async () => ({ borrador: null })),
    } as unknown as ApiEntrenamiento
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} detectarEmpezadas />,
    )
    const rendersIniciales = agenda.mock.calls.length
    for (let n = 0; n < 3; n++) await act(async () => jest.advanceTimersByTimeAsync(5000))
    expect(api.semana).toHaveBeenCalledTimes(4)
    expect(agenda).toHaveBeenCalledTimes(rendersIniciales)

    nombre = "Fuerza actualizada"
    await act(async () => jest.advanceTimersByTimeAsync(5000))
    expect(screen.getByText(nombre)).toBeOnTheScreen()
    expect(agenda.mock.calls.length).toBeGreaterThan(rendersIniciales)
  } finally {
    await vista?.unmount()
    agenda.mockRestore()
    jest.useRealTimers()
  }
})

it("Hoy cambia de día aunque el sondeo devuelva la misma agenda", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-09-14T21:59:58Z"))
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    const listado = listadoDePrueba("Fuerza del lunes", "2026-09-14")
    const api = {
      semana: jest.fn(async () => listado),
      leerCliente: jest.fn(async () => ({ borrador: null })),
    } as unknown as ApiEntrenamiento
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
    )
    expect(screen.getByRole("button", { name: "Empezar Fuerza del lunes" })).toBeOnTheScreen()
    expect(screen.queryByText(/Pendiente desde/)).toBeNull()
    await act(async () => jest.advanceTimersByTimeAsync(5000))
    // Pasada la medianoche ya no es la sesión de hoy: se ofrece como atrasada.
    expect(screen.getByText(`Pendiente desde el ${fechaLegible("2026-09-14")}`)).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Empezar Fuerza del lunes" })).toBeOnTheScreen()
    expect(screen.queryByText("Descanso")).toBeNull()
  } finally {
    await vista?.unmount()
    jest.useRealTimers()
  }
})

it("no presenta datos de otra semana mientras carga la elegida", async () => {
  const api = {
    semana: jest
      .fn()
      .mockResolvedValueOnce(listadoDePrueba())
      .mockImplementation(() => new Promise(() => undefined)),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal />)
  await screen.findByText("Fuerza guardada")
  await fireEvent.press(screen.getByRole("button", { name: "Semana siguiente" }))
  expect(screen.queryByText("Fuerza guardada")).toBeNull()
  expect(screen.getByRole("progressbar", { name: "Cargando entrenamientos" })).toBeOnTheScreen()
  expect(screen.getAllByTestId("esqueleto", { includeHiddenElements: true })).toHaveLength(5)
})

it.each([new ErrorDelServidor(503), new SyntaxError("Respuesta inválida")])(
  "conserva la copia ante un error de servidor o respuesta: %s",
  async (error) => {
    ;(almacenDispositivo.leer as jest.Mock).mockResolvedValue(listadoDePrueba())
    const api = { semana: jest.fn().mockRejectedValue(error) } as unknown as ApiEntrenamiento
    await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal />)
    expect(await screen.findByText("Fuerza guardada")).toBeOnTheScreen()
    expect(
      await screen.findByText(
        "No se pudo actualizar la semana. Revisa la conexión y vuelve a intentarlo.",
      ),
    ).toBeOnTheScreen()
  },
)

it.each([new ErrorDeSesion(), new ErrorDePermiso()])(
  "retira la copia si la sesión o los permisos se rechazan: %s",
  async (error) => {
    ;(almacenDispositivo.leer as jest.Mock).mockResolvedValue(listadoDePrueba())
    const api = { semana: jest.fn().mockRejectedValue(error) } as unknown as ApiEntrenamiento
    await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal />)
    expect(screen.queryByText("Fuerza guardada")).toBeNull()
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
    expect(
      screen.getByText(
        error instanceof ErrorDeSesion
          ? "Tu sesión ha caducado. Vuelve a entrar."
          : "No tienes permiso para acceder a estos datos.",
      ),
    ).toBeOnTheScreen()
  },
)

it("muestra la respuesta de red aunque falle el guardado de la copia", async () => {
  ;(almacenDispositivo.guardar as jest.Mock).mockRejectedValue(new Error("Disco lleno"))
  const api = {
    semana: jest.fn().mockResolvedValue(listadoDePrueba("Fuerza de red")),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal />)
  expect(await screen.findByText("Fuerza de red")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
})

it("prioriza la sesión empezada más reciente aunque no sea la de hoy", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const hoy = hoyAgenda()
  const resumen = (id: string, fecha: string) => ({
    agenda: {
      id,
      clienteId: "cliente",
      fechaOriginal: fecha,
      fechaActual: fecha,
      estado: "abierta" as const,
      revision: 0,
    },
    nombre: id,
    enviadoEn: null,
  })
  const sesiones = [
    resumen("antigua", lunes),
    resumen("reciente", sumarDias(lunes, 1)),
    resumen("hoy", hoy),
  ]
  const api = {
    semana: jest.fn(async () => ({ sesiones, total: sesiones.length })),
    leerCliente: jest.fn(
      async (id: string) =>
        ({
          borrador:
            id === "hoy"
              ? null
              : {
                  actualizadoEn:
                    id === "reciente" ? "2026-09-24T11:00:00.000Z" : "2026-09-22T11:00:00.000Z",
                  registro: {
                    checkin: { sensacion: 4, molestia: "nada" },
                    series: [],
                    notas: null,
                  },
                },
        }) as unknown as SesionCliente,
    ),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />)
  expect(await screen.findByRole("button", { name: "Continuar reciente" })).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Empezar hoy" })).toBeNull()
})

it("el calendario también reconoce una sesión en curso por su borrador", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const api = {
    semana: jest.fn(async () => ({
      sesiones: [
        {
          agenda: {
            id: "en-curso",
            clienteId: "cliente",
            fechaOriginal: lunes,
            fechaActual: lunes,
            estado: "abierta" as const,
            revision: 1,
          },
          nombre: "Fuerza",
          enviadoEn: null,
        },
      ],
      total: 1,
    })),
    leerCliente: jest.fn(
      async () =>
        ({
          borrador: {
            actualizadoEn: "2026-09-24T10:00:00.000Z",
            registro: { inicio: "2026-09-24T09:00:00.000Z", series: [], notas: null },
          },
        }) as unknown as SesionCliente,
    ),
  } as unknown as ApiEntrenamiento
  await render(
    <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} detectarEmpezadas />,
  )
  expect(
    await screen.findByRole("button", {
      name: `Continuar Fuerza, ${fechaLegible(lunes)}, en curso`,
    }),
  ).toBeOnTheScreen()
})

it("marca continuar con el documento local si la semana se carga sin red", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const sesion = {
    agenda: {
      id: "10000000-0000-4000-8000-000000000000",
      clienteId: "cliente",
      fechaOriginal: lunes,
      fechaActual: lunes,
      estado: "abierta" as const,
      revision: 0,
    },
    nombre: "Fuerza local",
    enviadoEn: null,
  }
  const leer = almacenDispositivo.leer as jest.Mock
  leer.mockImplementation(async (_cuenta: string, clave: string) =>
    clave === `semana-${lunes}`
      ? { sesiones: [sesion], total: 1 }
      : clave === `sesion-${sesion.agenda.id}`
        ? {
            sesion: { borrador: null },
            edicion: {
              inicio: "2026-09-24T09:00:00.000Z",
              checkin: null,
              series: [],
            },
          }
        : null,
  )
  const api = {
    semana: jest.fn(async () => {
      throw new Error("Sin conexión")
    }),
  } as unknown as ApiEntrenamiento

  await render(
    <SemanaEntrenamiento
      clienteId="cliente"
      api={api}
      abrir={jest.fn()}
      copiaLocal
      detectarEmpezadas
    />,
  )

  expect(
    await screen.findByRole("button", {
      name: `Continuar Fuerza local, ${fechaLegible(lunes)}, en curso`,
    }),
  ).toBeOnTheScreen()
  expect(leer).toHaveBeenCalledWith("cliente", `sesion-${sesion.agenda.id}`, expect.anything())
})

it("conserva el estado local empezado aunque el borrador remoto esté vacío", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const sesion = {
    agenda: {
      id: "10000000-0000-4000-8000-000000000001",
      clienteId: "cliente",
      fechaOriginal: lunes,
      fechaActual: lunes,
      estado: "abierta" as const,
      revision: 0,
    },
    nombre: "Fuerza pendiente de sincronizar",
    enviadoEn: null,
  }
  ;(almacenDispositivo.leer as jest.Mock).mockImplementation(async (_cuenta, clave) =>
    clave.startsWith("semana-")
      ? null
      : {
          sesion: { borrador: null },
          edicion: { inicio: null, checkin: { sensacion: 4 }, series: [] },
        },
  )
  const api = {
    semana: jest.fn(async () => ({ sesiones: [sesion], total: 1 })),
    leerCliente: jest.fn(async () => ({ borrador: null }) as unknown as SesionCliente),
  } as unknown as ApiEntrenamiento

  await render(
    <SemanaEntrenamiento
      clienteId="cliente"
      api={api}
      abrir={jest.fn()}
      copiaLocal
      detectarEmpezadas
    />,
  )

  expect(
    await screen.findByRole("button", {
      name: `Continuar Fuerza pendiente de sincronizar, ${fechaLegible(lunes)}, en curso`,
    }),
  ).toBeOnTheScreen()
})

it("cambia el día desde la agenda con la revisión vigente", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const martes = sumarDias(lunes, 1)
  let agenda = {
    id: "sesion",
    clienteId: "cliente",
    fechaOriginal: lunes,
    fechaActual: lunes,
    estado: "abierta" as const,
    revision: 2,
  }
  const mover = jest.fn(async (_id: string, datos: { fecha: string; revision: number }) => {
    agenda = { ...agenda, fechaActual: datos.fecha, revision: agenda.revision + 1 }
    return agenda
  })
  const api = {
    semana: jest.fn(async () => ({
      sesiones: [{ agenda, nombre: "Fuerza", enviadoEn: null }],
      total: 1,
    })),
    mover,
    cambios: jest.fn(async () => ({ cambios: [], total: 0 })),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Cambiar día de Fuerza" }))
  await fireEvent.press(screen.getByRole("button", { name: fechaLegible(martes) }))
  expect(mover).toHaveBeenCalledWith("sesion", { fecha: martes, revision: 2 })
  expect(
    await screen.findByRole("button", {
      name: `Empezar Fuerza, ${fechaLegible(martes)}, pendiente`,
    }),
  ).toBeOnTheScreen()
})

it("conserva la fecha y revisión del movimiento si falla el refresco, incluso al reabrir la hoja", async () => {
  const lunes = lunesDeSemana()
  const martes = sumarDias(lunes, 1)
  const miercoles = sumarDias(lunes, 2)
  const agenda = {
    id: "sesion",
    clienteId: "cliente",
    fechaOriginal: lunes,
    fechaActual: lunes,
    estado: "abierta" as const,
    revision: 2,
  }
  const mover = jest.fn(async (_id: string, datos: { fecha: string; revision: number }) => ({
    ...agenda,
    fechaActual: datos.fecha,
    revision: datos.revision + 1,
  }))
  const semana = jest
    .fn()
    .mockResolvedValueOnce({
      sesiones: [{ agenda, nombre: "Fuerza", enviadoEn: null }],
      total: 1,
    })
    .mockRejectedValue(new Error("Sin conexión"))
  const api = {
    semana,
    mover,
    cambios: jest.fn(async () => ({ cambios: [], total: 0 })),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Cambiar día de Fuerza" }))
  await fireEvent.press(screen.getByRole("button", { name: fechaLegible(martes) }))
  expect(await screen.findByText("Día cambiado; no se pudo refrescar la semana.")).toBeOnTheScreen()
  expect(semana).toHaveBeenCalledTimes(2)

  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  await waitFor(() =>
    expect(
      screen.queryByText("Día cambiado; no se pudo refrescar la semana.", {
        includeHiddenElements: true,
      }),
    ).toBeNull(),
  )
  expect(
    await screen.findByRole("button", {
      name: `Empezar Fuerza, ${fechaLegible(martes)}, pendiente`,
    }),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cambiar día de Fuerza" }))
  await fireEvent.press(screen.getByRole("button", { name: fechaLegible(miercoles) }))
  expect(mover).toHaveBeenLastCalledWith("sesion", { fecha: miercoles, revision: 3 })
  expect(mover).toHaveBeenCalledTimes(2)
})

it("no retrocede la agenda ni su copia si un sondeo antiguo responde después del movimiento", async () => {
  jest.useFakeTimers()
  try {
    const lunes = lunesDeSemana()
    const martes = sumarDias(lunes, 1)
    const miercoles = sumarDias(lunes, 2)
    const listado = listadoDePrueba("Fuerza", lunes)
    const sesion = listado.sesiones[0]!
    sesion.agenda.revision = 2
    const movida = { ...sesion.agenda, fechaActual: martes, revision: 3 }
    let resolverSondeo!: (datos: ListadoSesiones) => void
    const sondeo = new Promise<ListadoSesiones>((resolver) => {
      resolverSondeo = resolver
    })
    const semana = jest
      .fn()
      .mockResolvedValueOnce(listado)
      .mockReturnValueOnce(sondeo)
      .mockRejectedValue(new Error("Sin conexión"))
    const mover = jest.fn(async (_id: string, datos: { fecha: string; revision: number }) => ({
      ...sesion.agenda,
      fechaActual: datos.fecha,
      revision: datos.revision + 1,
    }))
    const api = {
      semana,
      mover,
      cambios: jest.fn(async () => ({ cambios: [], total: 0 })),
    } as unknown as ApiEntrenamiento
    const vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal />,
    )
    await screen.findByText("Fuerza")
    await act(async () => jest.advanceTimersByTimeAsync(15_000))
    expect(semana).toHaveBeenCalledTimes(2)
    await fireEvent.press(screen.getByRole("button", { name: "Cambiar día de Fuerza" }))
    await fireEvent.press(screen.getByRole("button", { name: fechaLegible(martes) }))
    expect(
      await screen.findByText("Día cambiado; no se pudo refrescar la semana."),
    ).toBeOnTheScreen()
    expect(semana).toHaveBeenCalledTimes(3)
    await act(async () => resolverSondeo(listado))

    expect(almacenDispositivo.guardar).toHaveBeenLastCalledWith("cliente", `semana-${lunes}`, {
      ...listado,
      sesiones: [{ ...sesion, agenda: movida }],
    })
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
    await act(async () => jest.advanceTimersByTimeAsync(200))
    expect(
      screen.getByRole("button", { name: `Empezar Fuerza, ${fechaLegible(martes)}, pendiente` }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Cambiar día de Fuerza" }))
    await fireEvent.press(screen.getByRole("button", { name: fechaLegible(miercoles) }))
    expect(mover).toHaveBeenLastCalledWith(sesion.agenda.id, { fecha: miercoles, revision: 3 })
    await vista.unmount()
  } finally {
    jest.useRealTimers()
  }
})

it("ante conflicto actualiza la revisión y deja reintentar el cambio", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const miercoles = sumarDias(lunes, 2)
  let revision = 2
  const mover = jest.fn(async (_id: string, datos: { fecha: string; revision: number }) => {
    if (datos.revision === 2) {
      revision = 3
      throw new ErrorDePeticion({
        statusCode: 409,
        codigo: "revision_obsoleta",
        message: "Conflicto",
      })
    }
    revision = 4
    return {
      id: "sesion",
      clienteId: "cliente",
      fechaOriginal: lunes,
      fechaActual: datos.fecha,
      estado: "abierta" as const,
      revision,
    }
  })
  const api = {
    semana: jest.fn(async () => ({
      sesiones: [
        {
          agenda: {
            id: "sesion",
            clienteId: "cliente",
            fechaOriginal: lunes,
            fechaActual: lunes,
            estado: "abierta" as const,
            revision,
          },
          nombre: "Fuerza",
          enviadoEn: null,
        },
      ],
      total: 1,
    })),
    mover,
    cambios: jest.fn(async () => ({ cambios: [], total: 0 })),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Cambiar día de Fuerza" }))
  await fireEvent.press(screen.getByRole("button", { name: fechaLegible(miercoles) }))
  expect(
    await screen.findByText("No se pudo cambiar el día. Actualiza la sesión antes de reintentar."),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: fechaLegible(miercoles) }))
  expect(mover).toHaveBeenLastCalledWith("sesion", { fecha: miercoles, revision: 3 })
})

it("en el inicio marca fuerza y otro deporte, y tocar el día abre su sesión pendiente", async () => {
  const lunes = lunesDeSemana()
  const agenda = {
    clienteId: "cliente",
    fechaOriginal: lunes,
    fechaActual: lunes,
    estado: "abierta" as const,
    revision: 0,
  }
  const abrir = jest.fn()
  await render(
    <AgendaSemanal
      semana={lunes}
      resumenHoy
      cambiarSemana={jest.fn()}
      abrir={abrir}
      deportes={[{ nombre: "K-1", dias: [1], minutos: 60 }]}
      listado={{
        total: 2,
        sesiones: [
          { agenda: { ...agenda, id: "pendiente" }, nombre: "Sesión pendiente", enviadoEn: null },
          {
            agenda: { ...agenda, id: "enviado", estado: "cerrada" },
            nombre: "Sesión enviada",
            enviadoEn: "2026-09-14T10:00:00Z",
          },
        ],
      }}
    />,
  )
  expect(screen.queryByRole("header", { name: "Esta semana" })).toBeNull()
  expect(screen.queryByText("Otro deporte")).toBeNull()
  expect(screen.queryByText("Últimos entrenos de la semana")).toBeNull()
  await fireEvent.press(
    screen.getByRole("button", {
      name: new RegExp(
        `^${fechaLegible(lunes)}.*: Sesión pendiente, pendiente, Sesión enviada, hecha, K-1$`,
      ),
    }),
  )
  expect(abrir).toHaveBeenCalledWith("pendiente")
})

it("la agenda distingue continuar una sesión empezada y ver el resumen enviado", async () => {
  const lunes = lunesDeSemana()
  const agenda = {
    clienteId: "cliente",
    fechaOriginal: lunes,
    fechaActual: lunes,
    estado: "abierta" as const,
    revision: 0,
  }
  await render(
    <AgendaSemanal
      semana={lunes}
      listado={{
        total: 2,
        sesiones: [
          { agenda: { ...agenda, id: "en-curso" }, nombre: "Fuerza", enviadoEn: null },
          {
            agenda: { ...agenda, id: "hecha", estado: "cerrada" },
            nombre: "Carrera",
            enviadoEn: "2026-09-24T10:00:00.000Z",
          },
        ],
      }}
      empezadas={{ "en-curso": "2026-09-24T09:00:00.000Z" }}
      cambiarSemana={jest.fn()}
      abrir={jest.fn()}
      resumenHoy={false}
    />,
  )
  expect(
    screen.getByRole("button", { name: `Continuar Fuerza, ${fechaLegible(lunes)}, en curso` }),
  ).toBeOnTheScreen()
  expect(
    screen.getByRole("button", { name: `Ver resumen de Carrera, ${fechaLegible(lunes)}, enviado` }),
  ).toBeOnTheScreen()
})

it.each([0, 1, 2])("anuncia el número de sesiones del día con su plural: %i", async (cantidad) => {
  const lunes = lunesDeSemana()
  const sesion = listadoDePrueba().sesiones[0]!
  await render(
    <AgendaSemanal
      semana={lunes}
      listado={{
        total: cantidad,
        sesiones: Array.from({ length: cantidad }, (_, n) => ({
          ...sesion,
          agenda: { ...sesion.agenda, id: `sesion-${n}` },
        })),
      }}
      cambiarSemana={jest.fn()}
      abrir={jest.fn()}
      resumenHoy
    />,
  )
  expect(screen.getByLabelText(new RegExp(`^${fechaLegible(lunes)}`)).props.accessibilityHint).toBe(
    `${cantidad} ${cantidad === 1 ? "sesión" : "sesiones"}`,
  )
})

it("lista por la fecha actual, abre la sesión y cambia de semana sin conservar filas anteriores", async () => {
  AppState.currentState = "active"
  const lunes = lunesDeSemana()
  const martes = sumarDias(lunes, 1)
  const api = crearApiEntrenamiento(crearPeticionAutenticada(() => "token"))
  const abrir = jest.fn()
  const consultar = jest.spyOn(api, "semana").mockResolvedValue({
    sesiones: [
      {
        agenda: {
          id: "10000000-0000-4000-8000-000000000000",
          clienteId: "20000000-0000-4000-8000-000000000000",
          fechaOriginal: lunes,
          fechaActual: martes,
          estado: "abierta",
          revision: 1,
        },
        nombre: "Fuerza",
        enviadoEn: null,
      },
    ],
    total: 1,
  })
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} />)
  await screen.findByRole("button", { name: `Empezar Fuerza, ${fechaLegible(martes)}, pendiente` })
  expect(screen.getByText(`Movido desde ${fechaLegible(lunes)}`)).toBeOnTheScreen()
  expect(
    screen.queryByRole("button", { name: `Empezar Fuerza, ${fechaLegible(lunes)}, pendiente` }),
  ).toBeNull()
  await fireEvent.press(
    screen.getByRole("button", { name: `Empezar Fuerza, ${fechaLegible(martes)}, pendiente` }),
  )
  expect(abrir).toHaveBeenCalledWith("10000000-0000-4000-8000-000000000000")
  consultar.mockResolvedValue({ sesiones: [], total: 0 })
  await fireEvent.press(screen.getByRole("button", { name: "Semana siguiente" }))
  expect(await screen.findByText("Sin entrenamientos esta semana")).toBeOnTheScreen()
  expect(
    screen.queryByRole("button", { name: `Empezar Fuerza, ${fechaLegible(martes)}, pendiente` }),
  ).toBeNull()
})

it.each([
  {
    hoy: "2027-02-17",
    semanas: ["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"],
  },
  {
    hoy: "2026-10-14",
    semanas: ["2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"],
  },
  {
    hoy: "2026-03-18",
    semanas: ["2026-02-23", "2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23", "2026-03-30"],
  },
])(
  "Ver mes consulta todas sus semanas y abre una sesión ajena a la actual: $hoy",
  async ({ hoy, semanas }) => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date(`${hoy}T12:00:00Z`))
    let vista: Awaited<ReturnType<typeof render>> | undefined
    try {
      const fecha = `${hoy.slice(0, 7)}-01`
      const sesion = listadoDePrueba("Sesión de otra semana", fecha)
      const consultar = jest.fn(async (_clienteId: string, lunes: string) =>
        lunes === semanas[0] ? sesion : { sesiones: [], total: 0 },
      )
      const api = {
        semana: consultar,
        leerCliente: jest.fn(async () => ({ borrador: null })),
      } as unknown as ApiEntrenamiento
      const abrir = jest.fn()
      vista = await render(
        <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} resumenHoy />,
      )
      expect(consultar).toHaveBeenCalledWith("cliente", lunesDeSemana(hoy), expect.any(AbortSignal))
      consultar.mockClear()

      await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
      const dia = await screen.findByRole("button", {
        name: `${fechaLegible(fecha)}: Sesión de otra semana, pendiente`,
      })
      expect(consultar.mock.calls).toEqual(
        semanas.map((lunes) => ["cliente", lunes, expect.any(AbortSignal)]),
      )
      await fireEvent.press(dia)
      expect(abrir).toHaveBeenCalledWith(sesion.sesiones[0]!.agenda.id)
    } finally {
      await vista?.unmount()
      jest.useRealTimers()
    }
  },
)

it("si falla una semana del mes enseña las demás, marca la que falta y permite reintentar", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-10-14T12:00:00Z"))
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    const sesion = listadoDePrueba("Fuerza del mes", "2026-10-01")
    let fallar = true
    const consultar = jest.fn(async (_clienteId: string, lunes: string) => {
      if (lunes === "2026-10-19" && fallar) throw new ErrorDelServidor(503)
      return lunes === "2026-09-28" ? sesion : { sesiones: [], total: 0 }
    })
    const api = {
      semana: consultar,
      leerCliente: jest.fn(async () => ({ borrador: null })),
    } as unknown as ApiEntrenamiento
    const abrir = jest.fn()
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} resumenHoy />,
    )

    await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
    expect(
      await screen.findByText("No se han podido cargar todas las semanas del mes."),
    ).toBeOnTheScreen()
    // Lo que sí cargó se ve y se abre.
    await fireEvent.press(
      screen.getByRole("button", {
        name: `${fechaLegible("2026-10-01")}: Fuerza del mes, pendiente`,
      }),
    )
    expect(abrir).toHaveBeenCalledWith(sesion.sesiones[0]!.agenda.id)
    // La semana que falta no se pinta como descanso.
    const sinCargar = `${fechaLegible("2026-10-21")}: sin cargar`
    expect(screen.getByRole("button", { name: sinCargar })).toBeOnTheScreen()
    expect(
      screen.queryByRole("button", { name: `${fechaLegible("2026-10-21")}: descanso` }),
    ).toBeNull()
    expect(
      screen.getByRole("button", { name: `${fechaLegible("2026-10-14")}, hoy: descanso` }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: sinCargar }))
    expect(
      screen.getByText("Esa semana no se ha podido cargar. Reintenta el mes."),
    ).toBeOnTheScreen()

    fallar = false
    consultar.mockClear()
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar mes" }))
    expect(
      await screen.findByRole("button", { name: `${fechaLegible("2026-10-21")}: descanso` }),
    ).toBeOnTheScreen()
    expect(consultar.mock.calls).toEqual(
      ["2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"].map((lunes) => [
        "cliente",
        lunes,
        expect.any(AbortSignal),
      ]),
    )
    expect(screen.queryByText("No se han podido cargar todas las semanas del mes.")).toBeNull()
  } finally {
    await vista?.unmount()
    jest.useRealTimers()
  }
})

it("si fallan todas las semanas del mes muestra el error entero y permite reintentar", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-10-14T12:00:00Z"))
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    let fallar = false
    const api = {
      semana: jest.fn(async (_clienteId: string, lunes: string) => {
        if (fallar) throw new ErrorDelServidor(503)
        return lunes === "2026-09-28"
          ? listadoDePrueba("Fuerza del mes", "2026-10-01")
          : { sesiones: [], total: 0 }
      }),
      leerCliente: jest.fn(async () => ({ borrador: null })),
    } as unknown as ApiEntrenamiento
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
    )
    fallar = true
    await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
    expect(await screen.findByText("No se pudo cargar el mes.")).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: /descanso$/ })).toBeNull()
    fallar = false
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar mes" }))
    expect(
      await screen.findByRole("button", {
        name: `${fechaLegible("2026-10-01")}: Fuerza del mes, pendiente`,
      }),
    ).toBeOnTheScreen()
  } finally {
    await vista?.unmount()
    jest.useRealTimers()
  }
})

it("el mes usa la copia local de la semana que no llega y lo avisa", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-10-14T12:00:00Z"))
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    const copiada = listadoDePrueba("Fuerza copiada", "2026-10-20")
    ;(almacenDispositivo.leer as jest.Mock).mockImplementation(
      async (_cuenta: string, clave: string) => (clave === "semana-2026-10-19" ? copiada : null),
    )
    const api = {
      semana: jest.fn(async (_clienteId: string, lunes: string) => {
        if (lunes === "2026-10-19") throw new ErrorDelServidor(503)
        return { sesiones: [], total: 0 }
      }),
      leerCliente: jest.fn(async () => ({ borrador: null })),
    } as unknown as ApiEntrenamiento
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal resumenHoy />,
    )
    await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
    expect(
      await screen.findByRole("button", {
        name: `${fechaLegible("2026-10-20")}: Fuerza copiada, pendiente`,
      }),
    ).toBeOnTheScreen()
    expect(
      screen.getByText("Sin conexión: parte del mes es de la última copia guardada."),
    ).toBeOnTheScreen()
    expect(screen.queryByText("No se han podido cargar todas las semanas del mes.")).toBeNull()
    // Las semanas que sí llegan se guardan para la próxima vez sin red.
    expect(almacenDispositivo.guardar).toHaveBeenCalledWith(
      "cliente",
      "semana-2026-10-12",
      expect.anything(),
    )
  } finally {
    await vista?.unmount()
    jest.useRealTimers()
  }
})

it("en el inicio distingue sin plan, sin saberlo y descanso", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-10-14T12:00:00Z"))
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    const plan = jest.fn(async (_: string, __: string) => ({ plan: null }))
    const api = {
      semana: jest.fn(async () => ({ sesiones: [], total: 0 })),
      plan,
      leerCliente: jest.fn(),
    } as unknown as ApiEntrenamiento
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
    )
    expect(await screen.findByText("Aún no tienes plan")).toBeOnTheScreen()
    expect(screen.getByText("Tu entrenador aún no te ha asignado uno.")).toBeOnTheScreen()
    expect(screen.queryByText("Descanso")).toBeNull()
    expect(plan).toHaveBeenCalledWith("cliente", "2026-10-12")
    await vista.unmount()

    // El panel de inicio necesita el mismo plan para pautas y para el estado vacío.
    plan.mockClear()
    const recibirBloque = jest.fn()
    vista = await render(
      <SemanaEntrenamiento
        clienteId="cliente"
        api={api}
        abrir={jest.fn()}
        resumenHoy
        recibirBloque={recibirBloque}
      />,
    )
    expect(await screen.findByText("Aún no tienes plan")).toBeOnTheScreen()
    expect(plan.mock.calls).toEqual([
      ["cliente", "2026-10-12"],
      ["cliente", "2026-10-19"],
    ])
    expect(recibirBloque).toHaveBeenCalledWith(null)
    await vista.unmount()

    // Recién publicado: esta semana no entrena, pero ya tiene plan.
    const futuro = { nombre: "Fuerza", semanaInicial: "2026-10-19" }
    plan.mockImplementation(
      async (_, semana) => ({ plan: semana === "2026-10-19" ? futuro : null }) as never,
    )
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
    )
    expect(await screen.findByText("Empiezas el lunes")).toBeOnTheScreen()
    expect(screen.getByText("Fuerza · 19 oct")).toBeOnTheScreen()
    expect(screen.queryByText("Aún no tienes plan")).toBeNull()
    await vista.unmount()

    // En la pestaña Plan ofrece ir a su primera semana.
    const elegirSemana = jest.fn()
    vista = await render(
      <SemanaEntrenamiento
        clienteId="cliente"
        api={api}
        abrir={jest.fn()}
        detectarEmpezadas
        mostrarSelector={false}
        elegirSemana={elegirSemana}
      />,
    )
    expect(await screen.findByText("Tu plan empieza el lunes 19 oct")).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Ver mi primera semana" }))
    expect(elegirSemana).toHaveBeenCalledWith("2026-10-19")
    await vista.unmount()
    // Sin respuesta del plan no se afirma nada.
    plan.mockRejectedValue(new ErrorDelServidor(503))
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
    )
    expect(await screen.findByText("Sin sesiones esta semana")).toBeOnTheScreen()
    expect(screen.queryByText("Aún no tienes plan")).toBeNull()
    await vista.unmount()

    // Con plan y sin sesiones es descanso.
    plan.mockResolvedValue({ plan: { id: "plan" } } as never)
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
    )
    expect(await screen.findByText("Descanso")).toBeOnTheScreen()
    expect(screen.queryByText("Aún no tienes plan")).toBeNull()
  } finally {
    await vista?.unmount()
    jest.useRealTimers()
  }
})

it("la semana elegida se comparte con quien contiene la agenda", async () => {
  const api = {
    semana: jest.fn(async () => ({ sesiones: [], total: 0 })),
    leerCliente: jest.fn(),
  } as unknown as ApiEntrenamiento
  const elegirSemana = jest.fn()
  const propiedades = { clienteId: "cliente", api, abrir: jest.fn(), elegirSemana }
  const vista = await render(<SemanaEntrenamiento {...propiedades} semanaElegida="2026-10-05" />)
  expect(api.semana).toHaveBeenCalledWith("cliente", "2026-10-05", expect.any(AbortSignal))
  await fireEvent.press(screen.getByRole("button", { name: "Semana siguiente" }))
  expect(elegirSemana).toHaveBeenCalledWith("2026-10-12")
  await vista.rerender(<SemanaEntrenamiento {...propiedades} semanaElegida="2026-10-12" />)
  await waitFor(() =>
    expect(api.semana).toHaveBeenLastCalledWith("cliente", "2026-10-12", expect.any(AbortSignal)),
  )
})

it("el mes reconoce en curso una sesión de otra semana con inicio en el borrador", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-10-14T12:00:00Z"))
  let vista: Awaited<ReturnType<typeof render>> | undefined
  try {
    const sesion = listadoDePrueba("Fuerza empezada", "2026-10-01")
    const leerCliente = jest.fn(async () => ({
      borrador: {
        actualizadoEn: "2026-10-01T10:30:00.000Z",
        registro: {
          inicio: "2026-10-01T10:00:00.000Z",
          checkin: null,
          series: [],
          notas: null,
        },
      },
    }))
    const api = {
      semana: jest.fn(async (_clienteId: string, lunes: string) =>
        lunes === "2026-09-28" ? sesion : { sesiones: [], total: 0 },
      ),
      leerCliente,
    } as unknown as ApiEntrenamiento
    const abrir = jest.fn()
    vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} resumenHoy />,
    )

    await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
    const dia = await screen.findByRole("button", {
      name: `${fechaLegible("2026-10-01")}: Fuerza empezada, en curso`,
    })
    expect(leerCliente).toHaveBeenCalledWith(sesion.sesiones[0]!.agenda.id, expect.any(AbortSignal))
    expect(
      screen.queryByRole("button", {
        name: `${fechaLegible("2026-10-01")}: Fuerza empezada, pendiente`,
      }),
    ).toBeNull()
    await fireEvent.press(dia)
    expect(abrir).toHaveBeenCalledWith(sesion.sesiones[0]!.agenda.id)
  } finally {
    await vista?.unmount()
    jest.useRealTimers()
  }
})

it("el inicio sigue la semana actual al pasar de domingo a lunes", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-09-20T21:59:58Z"))
  AppState.currentState = "active"
  const api = crearApiEntrenamiento(crearPeticionAutenticada(() => "token"))
  const consultar = jest
    .spyOn(api, "semanaPersonal")
    .mockResolvedValue({ sesiones: [], total: 0, inicios: {} })
  jest.spyOn(api, "plan").mockResolvedValue({ plan: null })
  const vista = await render(
    <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />,
  )
  expect(consultar).toHaveBeenLastCalledWith("cliente", "2026-09-14", expect.any(AbortSignal))
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5000)
  })
  expect(consultar).toHaveBeenLastCalledWith("cliente", "2026-09-21", expect.any(AbortSignal))
  await vista.unmount()
  jest.useRealTimers()
})

it("actualiza Continuar sin descargar las sesiones ni incluir las horas privadas en la copia", async () => {
  jest.useFakeTimers()
  try {
    const lista = listadoDePrueba("Fuerza", hoyAgenda())
    const id = lista.sesiones[0]!.agenda.id
    const semanaPersonal = jest
      .fn()
      .mockResolvedValueOnce({
        ...lista,
        inicios: { [id]: { inicio: null, actualizadoEn: "2026-10-14T09:00:00.000Z" } },
      })
      .mockResolvedValue({ ...lista, inicios: {} })
    const api = {
      semana: jest.fn(),
      semanaPersonal,
      leerCliente: jest.fn(),
    } as unknown as ApiEntrenamiento
    const vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} copiaLocal resumenHoy />,
    )
    expect(await screen.findByRole("button", { name: "Continuar Fuerza" })).toBeOnTheScreen()
    expect(semanaPersonal).toHaveBeenLastCalledWith(
      "cliente",
      lunesDeSemana(),
      expect.any(AbortSignal),
    )
    expect(almacenDispositivo.guardar).toHaveBeenCalledWith(
      "cliente",
      `semana-${lunesDeSemana()}`,
      lista,
    )
    await act(async () => jest.advanceTimersByTimeAsync(15_000))
    expect(await screen.findByRole("button", { name: "Empezar Fuerza" })).toBeOnTheScreen()
    expect(semanaPersonal).toHaveBeenCalledTimes(2)
    expect(almacenDispositivo.guardar).toHaveBeenCalledTimes(1)
    expect(api.leerCliente).not.toHaveBeenCalled()
    expect(api.semana).not.toHaveBeenCalled()
    await vista.unmount()
  } finally {
    jest.useRealTimers()
  }
})

it("el mes reconoce los inicios de otras semanas sin pedir detalles y guarda solo la agenda", async () => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date("2026-10-14T12:00:00Z"))
  try {
    const lista = listadoDePrueba("Fuerza del jueves", "2026-10-01")
    const id = lista.sesiones[0]!.agenda.id
    const inicio = "2026-10-01T10:00:00.000Z"
    const semanaPersonal = jest.fn(async (_: string, lunes: string) =>
      lunes === "2026-09-28"
        ? { ...lista, inicios: { [id]: { inicio, actualizadoEn: inicio } } }
        : { sesiones: [], total: 0, inicios: {} },
    )
    const api = {
      semanaPersonal,
      semana: jest.fn(),
      leerCliente: jest.fn(),
    } as unknown as ApiEntrenamiento
    const abrir = jest.fn()
    const vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} copiaLocal resumenHoy />,
    )
    await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
    const dia = await screen.findByRole("button", {
      name: `${fechaLegible("2026-10-01")}: Fuerza del jueves, en curso`,
    })
    expect(api.semana).not.toHaveBeenCalled()
    expect(api.leerCliente).not.toHaveBeenCalled()
    expect(almacenDispositivo.guardar).toHaveBeenCalledWith("cliente", "semana-2026-09-28", lista)
    await fireEvent.press(dia)
    expect(abrir).toHaveBeenCalledWith(id)
    await vista.unmount()
  } finally {
    jest.useRealTimers()
  }
})

it("si la agenda personal de una versión anterior omite los inicios comprueba los detalles", async () => {
  const lista = listadoDePrueba("Peso muerto", hoyAgenda())
  const api = {
    semanaPersonal: jest.fn().mockResolvedValue(lista),
    leerCliente: jest.fn().mockResolvedValue({
      borrador: {
        actualizadoEn: "2026-10-14T11:00:00.000Z",
        registro: { inicio: null, checkin: null, series: [{ hecha: true }] },
      },
    }),
  } as unknown as ApiEntrenamiento
  await render(<SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy />)
  expect(await screen.findByRole("button", { name: "Continuar Peso muerto" })).toBeOnTheScreen()
  expect(api.leerCliente).toHaveBeenCalledTimes(1)
})

it("si falla un detalle conserva Continuar, pero suspende la información al perder el acceso", async () => {
  jest.useFakeTimers()
  try {
    const lista = listadoDePrueba("Peso muerto", hoyAgenda())
    const leerCliente = jest
      .fn()
      .mockResolvedValueOnce({
        borrador: {
          actualizadoEn: "2026-10-14T11:00:00.000Z",
          registro: { inicio: null, checkin: null, series: [{ hecha: true }] },
        },
      })
      .mockRejectedValueOnce(new ErrorDelServidor(503))
      .mockRejectedValueOnce(new ErrorDePermiso())
    const api = {
      semana: jest.fn().mockResolvedValue(lista),
      leerCliente,
    } as unknown as ApiEntrenamiento
    const vista = await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy copiaLocal />,
    )
    const boton = { name: "Continuar Peso muerto" }
    expect(await screen.findByRole("button", boton)).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTimeAsync(60_000))
    expect(leerCliente).toHaveBeenCalledTimes(2)
    expect(screen.getByRole("button", boton)).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTimeAsync(60_000))
    expect(screen.queryByRole("button", boton)).toBeNull()
    expect(screen.getByText("No tienes permiso para acceder a estos datos.")).toBeOnTheScreen()
    await act(async () => jest.advanceTimersByTimeAsync(60_000))
    expect(leerCliente).toHaveBeenCalledTimes(3)
    await vista.unmount()
  } finally {
    jest.useRealTimers()
  }
})

describe("lo que quedó pendiente la semana pasada", () => {
  const sesion = (id: string, nombre: string, fecha: string, enviadoEn: string | null = null) => {
    const base = listadoDePrueba(nombre, fecha).sesiones[0]!
    return { ...base, agenda: { ...base.agenda, id }, enviadoEn }
  }
  const lunes = lunesDeSemana()
  // Ayer si hoy es lunes; en otro caso, el mismo día de la semana pasada: siempre dentro del plazo.
  const reciente = [sumarDias(hoyAgenda(), -7), sumarDias(lunes, -1)].sort()[0]!
  const montar = async (
    pasada: ListadoSesiones["sesiones"],
    actual: ListadoSesiones["sesiones"] = [sesion("esta", "De hoy", hoyAgenda())],
    inicios = {},
  ) => {
    const semana = jest.fn(async (_: string, consultada: string) => {
      const sesiones = consultada === lunes ? actual : pasada
      return { sesiones, total: sesiones.length, inicios }
    })
    const api = {
      semanaPersonal: semana,
      plan: jest.fn().mockResolvedValue({ plan: null }),
    } as unknown as ApiEntrenamiento
    const abrir = jest.fn()
    await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={abrir} resumenHoy recuperar />,
    )
    await screen.findAllByText(actual[0]?.nombre ?? /./)
    return { semana, abrir }
  }

  it("ofrece la última sin enviar y la abre", async () => {
    const { abrir } = await montar([
      sesion("hecha", "Ya enviada", reciente, "2026-01-01T00:00:00Z"),
      sesion("falta", "Pierna pendiente", reciente),
    ])
    await fireEvent.press(
      await screen.findByRole("button", { name: /^Empezar Pierna pendiente, pendiente desde/ }),
    )
    expect(abrir).toHaveBeenCalledWith("falta")
    expect(screen.queryByText("Ya enviada")).toBeNull()
  })

  it("prefiere la que se dejó a medias y dice «Continuar»", async () => {
    await montar(
      [sesion("media", "A medias", reciente), sesion("otra", "Sin tocar", sumarDias(lunes, -1))],
      undefined,
      { media: { inicio: null, actualizadoEn: "2026-01-01T00:00:00Z" } },
    )
    expect(await screen.findByRole("button", { name: /^Continuar A medias/ })).toBeOnTheScreen()
    expect(screen.queryByText("Sin tocar")).toBeNull()
  })

  it("no arrastra atrasos de más de siete días", async () => {
    const { semana } = await montar([sesion("vieja", "Muy antigua", sumarDias(hoyAgenda(), -8))])
    await waitFor(() => expect(semana).toHaveBeenCalledTimes(2))
    expect(screen.queryByText("Muy antigua")).toBeNull()
  })

  it("si la consulta falla, Inicio sigue mostrando la semana actual sin error", async () => {
    const api = {
      semanaPersonal: jest.fn(async (_: string, consultada: string) => {
        if (consultada !== lunes) throw new ErrorDeRed("Sin conexión")
        const sesiones = [sesion("esta", "De hoy", hoyAgenda())]
        return { sesiones, total: 1, inicios: {} }
      }),
      plan: jest.fn().mockResolvedValue({ plan: null }),
    } as unknown as ApiEntrenamiento
    await render(
      <SemanaEntrenamiento clienteId="cliente" api={api} abrir={jest.fn()} resumenHoy recuperar />,
    )
    expect((await screen.findAllByText("De hoy")).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Sin conexión/)).toBeNull()
  })
})
