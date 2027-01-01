import { fireEvent, render, screen } from "@testing-library/react-native"
import { AgendaSemanal } from "./agenda-semanal"
import { fechaLegible, hoyAgenda, lunesDeSemana, sumarDias } from "./fechas"

let mockFoco = 0
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto, mockFoco]),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const hoy = hoyAgenda()
const listado = {
  total: 1,
  sesiones: [
    {
      agenda: {
        id: "sesion",
        clienteId: "cliente",
        fechaOriginal: hoy,
        fechaActual: hoy,
        estado: "abierta" as const,
        revision: 0,
      },
      nombre: "Fuerza",
      enviadoEn: null,
    },
  ],
}

it("la fila abre una sola sesión y permite abrirla al volver a la agenda", async () => {
  const abrir = jest.fn()
  const propiedades = {
    semana: lunesDeSemana(),
    listado,
    cambiarSemana: jest.fn(),
    abrir,
    resumenHoy: false,
  }
  const vista = await render(<AgendaSemanal {...propiedades} />)
  const nombre = `Empezar Fuerza, ${fechaLegible(hoy)}, pendiente`
  await fireEvent.press(screen.getByRole("button", { name: nombre }))
  await fireEvent.press(screen.getByRole("button", { name: nombre }))
  expect(abrir).toHaveBeenCalledTimes(1)

  mockFoco += 1
  await vista.rerender(<AgendaSemanal {...propiedades} />)
  await fireEvent.press(screen.getByRole("button", { name: nombre }))
  expect(abrir).toHaveBeenCalledTimes(2)
})

it.each(["tarjeta", "día"])(
  "comparte la guarda al abrir primero desde %s y después desde la otra entrada",
  async (primera) => {
    const abrir = jest.fn()
    await render(
      <AgendaSemanal
        semana={lunesDeSemana()}
        listado={listado}
        cambiarSemana={jest.fn()}
        abrir={abrir}
        resumenHoy
      />,
    )
    const tarjeta = screen.getByRole("button", { name: "Empezar Fuerza" })
    const dia = screen.getByRole("button", { name: `${fechaLegible(hoy)}, hoy: Fuerza, pendiente` })
    await fireEvent.press(primera === "tarjeta" ? tarjeta : dia)
    await fireEvent.press(primera === "tarjeta" ? dia : tarjeta)
    expect(abrir).toHaveBeenCalledTimes(1)
    expect(abrir).toHaveBeenCalledWith("sesion")
  },
)

it("cambia el día desde una hoja y mantiene la revisión de la agenda", async () => {
  const fechaNueva = sumarDias(lunesDeSemana(), hoy === lunesDeSemana() ? 1 : 0)
  const mover = jest.fn(async () => ({
    ...listado.sesiones[0]!.agenda,
    fechaActual: fechaNueva,
    revision: 1,
  }))
  const actualizado = jest.fn(async () => undefined)
  await render(
    <AgendaSemanal
      semana={lunesDeSemana()}
      listado={listado}
      cambiarSemana={jest.fn()}
      abrir={jest.fn()}
      resumenHoy={false}
      api={{ mover, cambios: jest.fn() } as never}
      actualizado={actualizado}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Cambiar día de Fuerza" }))
  expect(screen.getByTestId("hoja-modal")).toBeOnTheScreen()
  expect(screen.getByText("Tu entrenador ve el cambio")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: fechaLegible(fechaNueva) }))
  expect(mover).toHaveBeenCalledWith("sesion", { fecha: fechaNueva, revision: 0 })
  expect(actualizado).toHaveBeenCalledTimes(1)
})

it("en descanso muestra la próxima sesión sin ofrecer empezar", async () => {
  const { sumarDias } = jest.requireActual<typeof import("./fechas")>("./fechas")
  await render(
    <AgendaSemanal
      semana={lunesDeSemana()}
      listado={{
        ...listado,
        sesiones: [
          {
            ...listado.sesiones[0]!,
            agenda: { ...listado.sesiones[0]!.agenda, fechaActual: sumarDias(hoy, 1) },
          },
        ],
      }}
      cambiarSemana={jest.fn()}
      abrir={jest.fn()}
      resumenHoy
    />,
  )
  expect(screen.getByText("Mañana · Fuerza")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Empezar Fuerza" })).toBeNull()
})

it("despliega el mes, abre sesiones de otra semana y vuelve a la tira semanal", async () => {
  const fecha = `${hoy.slice(0, 7)}-${hoy.slice(-2) === "01" ? "20" : "01"}`
  const abrir = jest.fn()
  const cargarMes = jest.fn(async () => [
    ...listado.sesiones,
    {
      ...listado.sesiones[0]!,
      nombre: "Tracción",
      agenda: { ...listado.sesiones[0]!.agenda, id: "otra", fechaActual: fecha },
      enviadoEn: "2026-10-01T12:00:00Z",
    },
  ])
  await render(
    <AgendaSemanal
      semana={lunesDeSemana()}
      listado={listado}
      cambiarSemana={jest.fn()}
      abrir={abrir}
      resumenHoy
      cargarMes={cargarMes}
    />,
  )
  const desplegar = screen.getByRole("button", { name: "Ver mes" })
  expect(desplegar.props.accessibilityState).toEqual({ expanded: false })
  await fireEvent.press(desplegar)
  expect(cargarMes).toHaveBeenCalledWith(hoy.slice(0, 7), expect.any(AbortSignal))
  const dia = await screen.findByRole("button", {
    name: `${fechaLegible(fecha)}: Tracción, hecha`,
  })
  await fireEvent.press(dia)
  expect(abrir).toHaveBeenCalledWith("otra")
  const plegar = screen.getByRole("button", { name: "Cerrar" })
  expect(
    screen.getByRole("button", { name: "Ver mes", includeHiddenElements: true }).props
      .accessibilityState,
  ).toEqual({ expanded: true })
  await fireEvent.press(plegar)
  expect(screen.getByRole("button", { name: "Ver mes" })).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Mes siguiente" })).toBeNull()
})

it("al tocar un día libre del mes dice que no hay sesión", async () => {
  await render(
    <AgendaSemanal
      semana={lunesDeSemana()}
      listado={{ total: 0, sesiones: [] }}
      cambiarSemana={jest.fn()}
      abrir={jest.fn()}
      resumenHoy
      cargarMes={jest.fn(async () => [])}
    />,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Ver mes" }))
  // Un día que no sea hoy: el de hoy se anuncia de otra forma.
  const fecha = `${hoy.slice(0, 7)}-${hoy.endsWith("-01") ? "02" : "01"}`
  await fireEvent.press(
    (await screen.findAllByRole("button", { name: `${fechaLegible(fecha)}: descanso` })).at(-1)!,
  )
  expect(screen.getByText(`Sin sesión el ${fechaLegible(fecha)}`)).toBeOnTheScreen()
})

describe("Inicio sin sesión de hoy", () => {
  const propiedades = {
    semana: lunesDeSemana(),
    cambiarSemana: jest.fn(),
    abrir: jest.fn(),
    resumenHoy: true,
  }
  const sesion = (id: string, fecha: string, extra: { enviadoEn?: string | null } = {}) => ({
    agenda: {
      ...listado.sesiones[0]!.agenda,
      id,
      fechaOriginal: fecha,
      fechaActual: fecha,
    },
    nombre: `Sesión ${id}`,
    enviadoEn: null as string | null,
    ...extra,
  })
  const hace = (dias: number): string => sumarDias(hoy, -dias)

  it("sin plan lo dice con su propio mensaje y no habla de descanso", async () => {
    await render(
      <AgendaSemanal {...propiedades} listado={{ total: 0, sesiones: [] }} tienePlan={false} />,
    )
    expect(screen.getByText("Aún no tienes plan")).toBeOnTheScreen()
    expect(screen.getByText("Tu entrenador aún no te ha asignado uno.")).toBeOnTheScreen()
    expect(screen.queryByText("Descanso")).toBeNull()
  })

  it("sin saber si hay plan no afirma ni descanso ni falta de plan", async () => {
    await render(<AgendaSemanal {...propiedades} listado={{ total: 0, sesiones: [] }} />)
    expect(screen.getByText("Sin sesiones esta semana")).toBeOnTheScreen()
    expect(screen.queryByText("Descanso")).toBeNull()
    expect(screen.queryByText("Aún no tienes plan")).toBeNull()
  })

  it("con plan y sesiones otros días es descanso y anuncia la próxima", async () => {
    await render(
      <AgendaSemanal
        {...propiedades}
        tienePlan
        listado={{ total: 1, sesiones: [sesion("proxima", sumarDias(hoy, 2))] }}
      />,
    )
    expect(screen.getByText("Descanso")).toBeOnTheScreen()
    expect(screen.queryByRole("button", { name: /^Empezar/ })).toBeNull()
  })

  it("ofrece la sesión atrasada como tarjeta principal con la fecha en que tocaba", async () => {
    const abrir = jest.fn()
    await render(
      <AgendaSemanal
        {...propiedades}
        abrir={abrir}
        tienePlan
        listado={{ total: 1, sesiones: [sesion("vieja", hace(3))] }}
      />,
    )
    expect(screen.queryByText("Descanso")).toBeNull()
    expect(screen.getByText(`Pendiente desde el ${fechaLegible(hace(3))}`)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole("button", { name: "Empezar Sesión vieja" }))
    expect(abrir).toHaveBeenCalledWith("vieja")
  })

  it("con sesión de hoy y otra atrasada ofrece las dos", async () => {
    const abrir = jest.fn()
    await render(
      <AgendaSemanal
        {...propiedades}
        abrir={abrir}
        listado={{ total: 2, sesiones: [sesion("vieja", hace(2)), sesion("hoy", hoy)] }}
      />,
    )
    expect(screen.getByRole("button", { name: "Empezar Sesión hoy" })).toBeOnTheScreen()
    const atrasada = screen.getByRole("button", {
      name: `Empezar Sesión vieja, pendiente desde el ${fechaLegible(hace(2))}`,
    })
    await fireEvent.press(atrasada)
    expect(abrir).toHaveBeenCalledWith("vieja")
  })

  it("una sesión atrasada ya enviada o cerrada no se ofrece", async () => {
    await render(
      <AgendaSemanal
        {...propiedades}
        tienePlan
        listado={{
          total: 2,
          sesiones: [
            sesion("enviada", hace(3), { enviadoEn: "2026-01-01T10:00:00.000Z" }),
            {
              ...sesion("cerrada", hace(2)),
              agenda: { ...sesion("cerrada", hace(2)).agenda, estado: "cerrada" as const },
            },
          ],
        }}
      />,
    )
    expect(screen.getByText("Descanso")).toBeOnTheScreen()
    expect(screen.queryByText(/Pendiente desde/)).toBeNull()
  })
})

describe("Citas presenciales en Hoy", () => {
  const manana = sumarDias(hoy, 1)
  const cita = {
    id: "reserva-a",
    fecha: hoy,
    servicio: "seguimiento" as const,
    horaInicio: "16:30",
    estado: "confirmada" as const,
    asistio: null,
    duracionMinutos: 60,
    inicioEn: new Date().toISOString(),
    finEn: new Date(Date.now() + 3600000).toISOString(),
  }
  const citas = (abrir: jest.Mock) => ({
    citas: [cita],
    abrir,
    verProgreso: jest.fn(),
    verPlan: jest.fn(),
    leerMes: jest.fn().mockResolvedValue([{ ...cita, fecha: manana }]),
  })
  const base = {
    semana: lunesDeSemana(),
    cambiarSemana: jest.fn(),
    abrir: jest.fn(),
    resumenHoy: true,
  }
  it("si tiene cita pero no plan destaca la cita y se puede abrir desde el calendario", async () => {
    const abrir = jest.fn()
    await render(
      <AgendaSemanal
        {...base}
        listado={{ total: 0, sesiones: [] }}
        tienePlan={false}
        agendaCliente={citas(abrir)}
      />,
    )
    expect(screen.getByText("Seguimiento")).toBeTruthy()
    expect(screen.queryByText("Aún no tienes plan")).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Ver cita" }))
    expect(abrir).toHaveBeenCalledWith(cita)
    await fireEvent.press(screen.getByRole("button", { name: /cita de seguimiento a las 16:30/ }))
    expect(abrir).toHaveBeenCalledTimes(2)
  })
  it("mantiene la sesión y la cita cuando coinciden y permite elegir", async () => {
    const abrir = jest.fn()
    await render(<AgendaSemanal {...base} listado={listado} agendaCliente={citas(abrir)} />)
    expect(screen.getByRole("button", { name: "Empezar Fuerza" })).toBeTruthy()
    await fireEvent.press(screen.getByRole("button", { name: /cita de seguimiento a las 16:30/ }))
    expect(base.abrir).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: "Abrir Fuerza" }))
    expect(base.abrir).toHaveBeenCalledWith("sesion")
  })
  it("no presenta como próximas las citas canceladas o ya terminadas", async () => {
    const agenda = citas(jest.fn())
    await render(
      <AgendaSemanal
        {...base}
        listado={{ total: 0, sesiones: [] }}
        tienePlan={false}
        agendaCliente={{
          ...agenda,
          citas: [
            { ...cita, estado: "cancelada" },
            { ...cita, id: "anterior", finEn: "2025-01-01T10:00:00Z" },
          ],
        }}
      />,
    )
    expect(screen.queryByRole("button", { name: "Ver cita" })).toBeNull()
    await fireEvent.press(screen.getByRole("button", { name: "Ver mi progreso" }))
    expect(agenda.verProgreso).toHaveBeenCalled()
  })

  it("si su plan empieza el lunes lo pone en portada y conserva la cita debajo", async () => {
    const agenda = citas(jest.fn())
    const pasado = sumarDias(hoy, 2)
    await render(
      <AgendaSemanal
        {...base}
        listado={{ total: 0, sesiones: [] }}
        tienePlan={false}
        proximoPlan={{ nombre: "Fuerza", semanaInicial: sumarDias(base.semana, 7) }}
        agendaCliente={{ ...agenda, citas: [{ ...cita, fecha: pasado }] }}
      />,
    )
    expect(screen.getByText("Empiezas el lunes")).toBeOnTheScreen()
    expect(screen.getByText(/^Fuerza · \d+ /)).toBeOnTheScreen()
    expect(screen.queryByText(/Aún no tienes plan/)).toBeNull()
    expect(screen.getAllByText(/seguimiento/i).length).toBeGreaterThan(0)
    await fireEvent.press(screen.getByRole("button", { name: "Ver mi plan" }))
    expect(agenda.verPlan).toHaveBeenCalled()
  })
})
