import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { AppState, Linking } from "react-native"
import type { MiBono, MisBonos, SolicitudConCliente, SolicitudEntreno } from "@alpha-omega/shared"
import { RefrescoDePantalla } from "../componentes/refresco-pantalla"
import { ErrorDePeticion, ErrorDeRed } from "../lib/http"
import type { ApiReservas } from "../reservas/api"
import { PantallaReservas } from "../reservas/pantalla"
import type { ApiSolicitudes } from "./api"
import { EntrenosEnInicio } from "./cliente"
import { enlaceParaQuedar, puedePedir, solicitudesVivas, telefonoInternacional } from "./textos"

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000022"),
}))
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))

const clienteId = "10000000-0000-4000-8000-000000000001"
const solicitud: SolicitudEntreno = {
  id: "10000000-0000-4000-8000-000000000031",
  clienteId,
  servicio: "entrenoPersonal",
  fecha: "2026-12-31",
  franja: "tarde",
  nota: "A partir de las siete",
  estado: "pendiente",
  respuesta: null,
  reservaId: null,
  creadaEn: "2026-12-28T09:00:00.000Z",
  resueltaEn: null,
}
const conCliente: SolicitudConCliente = {
  ...solicitud,
  nombre: "Paula López",
  telefono: "612 34 56 78",
  disponibles: 2,
}
const cita = {
  id: "cita",
  clienteId,
  entrenadorId: "e",
  estado: "confirmada",
  asistio: null,
  fecha: "2026-12-31",
  horaInicio: "18:00",
  inicioEn: "2026-12-31T17:00:00Z",
  finEn: "2026-12-31T18:00:00Z",
  duracionMinutos: 60,
  cantidadConsumida: 1,
  servicio: "entrenoPersonal",
}

const agenda = (extra: object = {}) => ({
  citas: jest.fn().mockResolvedValue([]),
  huecos: jest.fn().mockResolvedValue([]),
  clientes: jest
    .fn()
    .mockResolvedValue([
      { id: clienteId, nombre: "Paula", apellidos: "López", rol: "cliente", estado: "activo" },
    ]),
  saldo: jest.fn().mockResolvedValue({
    clienteId,
    saldos: [
      { servicio: "entrenoPersonal", creditos: 2 },
      { servicio: "masajeDeportivo", creditos: 0 },
    ],
    seguimiento: { activo: false, mes: "2026-12", minutosDisponibles: 0 },
  }),
  movimientos: jest.fn().mockResolvedValue({ movimientos: [], total: 0 }),
  ...extra,
})
const mis = ({
  disponibles = 2,
  masajes = 0,
  solicitudes = [],
}: { masajes?: number } & Partial<Pick<MiBono, "disponibles"> & MisBonos> = {}): MisBonos => ({
  bonos: [
    { servicio: "entrenoPersonal", disponibles, esteMes: 1 },
    { servicio: "masajeDeportivo", disponibles: masajes, esteMes: 0 },
  ],
  solicitudes,
})
const api = (extra: Partial<Record<keyof ApiSolicitudes, jest.Mock>> = {}) => ({
  mias: jest.fn().mockResolvedValue(mis()),
  pedir: jest.fn().mockResolvedValue(solicitud),
  retirar: jest.fn().mockResolvedValue({ ...solicitud, estado: "retirada" }),
  pendientes: jest.fn().mockResolvedValue({ solicitudes: [conCliente], total: 1 }),
  aceptar: jest.fn().mockResolvedValue(cita),
  rechazar: jest.fn().mockResolvedValue({ ...solicitud, estado: "rechazada" }),
  ...extra,
})
const ver = (
  solicitudes: ReturnType<typeof api>,
  entrenador: boolean,
  reservas = agenda(),
  fechaInicial = "2026-12-29",
) =>
  render(
    <PantallaReservas
      api={reservas as unknown as ApiReservas}
      solicitudes={solicitudes}
      entrenador={entrenador}
      clienteId={entrenador ? undefined : clienteId}
      fechaInicial={fechaInicial}
      volver={jest.fn()}
    />,
  )
const pulsar = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }))
const elegir = (name: string) => fireEvent.press(screen.getByRole("radio", { name }))

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-29T09:00:00Z"), doNotFake: ["setImmediate"] })
})
afterEach(() => {
  jest.useRealTimers()
})

describe("El cliente", () => {
  it("ve cuántos le quedan y los de este mes, y pide uno con dos toques", async () => {
    const solicitudes = api()
    await ver(solicitudes, false)
    expect(screen.getByText("Masaje deportivo")).toBeOnTheScreen()
    expect(screen.getByText("1 usado este mes")).toBeOnTheScreen()
    await pulsar("Pedir entreno personal")
    // Con saldo de un solo servicio no hay nada que elegir.
    expect(screen.queryByText("¿Qué necesitas?")).toBeNull()
    expect(screen.getByRole("button", { name: "Elige un día" })).toBeDisabled()
    await elegir("jueves, 31 dic")
    await pulsar("Enviar solicitud")
    expect(solicitudes.pedir).toHaveBeenCalledWith({
      operacionId: "10000000-0000-4000-8000-000000000022",
      servicio: "entrenoPersonal",
      fecha: "2026-12-31",
      franja: "cualquiera",
      nota: null,
    })
    expect(screen.getByText(/Solicitud enviada/)).toBeOnTheScreen()
    expect(solicitudes.mias).toHaveBeenCalledTimes(2)
  })

  it("con los dos bonos elige cuál pide", async () => {
    const solicitudes = api({ mias: jest.fn().mockResolvedValue(mis({ masajes: 1 })) })
    await ver(solicitudes, false)
    await pulsar("Pedir cita")
    await elegir("Masaje deportivo")
    await elegir("jueves, 31 dic")
    await pulsar("Enviar solicitud")
    expect(solicitudes.pedir).toHaveBeenCalledWith(
      expect.objectContaining({ servicio: "masajeDeportivo", fecha: "2026-12-31" }),
    )
  })

  it("sin cobertura repite exactamente la misma solicitud", async () => {
    const solicitudes = api({
      pedir: jest.fn().mockRejectedValueOnce(new ErrorDeRed()).mockResolvedValue(solicitud),
    })
    await ver(solicitudes, false)
    await pulsar("Pedir entreno personal")
    await elegir("jueves, 31 dic")
    await elegir("Tarde")
    await pulsar("Enviar solicitud")
    await pulsar("Reintentar operación")
    expect(solicitudes.pedir).toHaveBeenCalledTimes(2)
    expect(solicitudes.pedir.mock.calls[1]).toEqual(solicitudes.pedir.mock.calls[0])
  })

  it("no ofrece pedir más de los que le quedan y puede retirar la que espera", async () => {
    const solicitudes = api({
      mias: jest.fn().mockResolvedValue(mis({ disponibles: 1, solicitudes: [solicitud] })),
    })
    await ver(solicitudes, false)
    expect(screen.queryByRole("button", { name: "Pedir entreno personal" })).toBeNull()
    expect(screen.getByText("Ya has pedido todas las que te quedan.")).toBeOnTheScreen()
    await pulsar(/Retirar la solicitud/)
    expect(solicitudes.retirar).toHaveBeenCalledWith(solicitud.id)
    expect(screen.getByText("Solicitud retirada")).toBeOnTheScreen()
  })

  it("si el entrenador se adelantó lo dice y enseña la cita, sin quedarse en pendiente", async () => {
    const aviso = "Tu entrenador ya ha respondido a esta solicitud"
    const mias = jest
      .fn()
      .mockResolvedValueOnce(mis({ solicitudes: [solicitud] }))
      .mockResolvedValue(mis({ disponibles: 1 }))
    const reservas = agenda()
    await ver(
      api({
        mias,
        retirar: jest.fn(() => {
          reservas.citas.mockResolvedValue([cita])
          return Promise.reject(
            new ErrorDePeticion({ statusCode: 409, codigo: "estado_incompatible", message: aviso }),
          )
        }),
      }),
      false,
      reservas,
    )
    await pulsar(/Retirar la solicitud/)
    expect(screen.getByText(aviso)).toBeOnTheScreen()
    expect(screen.queryByText(/Pendiente de que/)).toBeNull()
    expect(screen.getByText("jueves, 31 dic · 18:00")).toBeOnTheScreen()
  })

  it("al volver a la app ve lo que el entrenador confirmó mientras tanto", async () => {
    const escuchas: ((fase: string) => void)[] = []
    jest.spyOn(AppState, "addEventListener").mockImplementation((_, escucha) => {
      escuchas.push(escucha as (fase: string) => void)
      return { remove: jest.fn() }
    })
    const mias = jest
      .fn()
      .mockResolvedValueOnce(mis({ solicitudes: [solicitud] }))
      .mockResolvedValue(mis({ disponibles: 1 }))
    const reservas = agenda()
    await ver(api({ mias }), false, reservas)
    expect(screen.queryByText("jueves, 31 dic · 18:00")).toBeNull()
    reservas.citas.mockResolvedValue([cita])
    await act(async () => escuchas.forEach((escucha) => escucha("active")))
    expect(screen.getByText("jueves, 31 dic · 18:00")).toBeOnTheScreen()
    expect(screen.queryByText(/Pendiente de que/)).toBeNull()
    jest.restoreAllMocks()
  })

  it("ve la cita confirmada aunque caiga en otra semana y salta a ese día", async () => {
    const lejana = {
      ...cita,
      fecha: "2027-01-12",
      inicioEn: "2027-01-12T17:00:00Z",
      finEn: "2027-01-12T18:00:00Z",
    }
    const citas = jest.fn(({ desde, hasta }: { desde: string; hasta: string }) =>
      Promise.resolve(lejana.fecha >= desde && lejana.fecha <= hasta ? [lejana] : []),
    )
    await ver(api(), false, agenda({ citas }))
    expect(screen.getByText("Sin citas en estas fechas")).toBeOnTheScreen()
    await fireEvent.press(screen.getByText("martes, 12 ene · 18:00"))
    expect(screen.queryByText("Sin citas en estas fechas")).toBeNull()
    expect(screen.getByText("18:00")).toBeOnTheScreen()
  })

  it("lee la respuesta del entrenador y puede volver a pedir", async () => {
    await ver(
      api({
        mias: jest.fn().mockResolvedValue(
          mis({
            solicitudes: [
              {
                ...solicitud,
                estado: "rechazada",
                respuesta: "¿Te va el viernes?",
                resueltaEn: "2026-12-28T10:00:00.000Z",
              },
            ],
          }),
        ),
      }),
      false,
    )
    expect(screen.getByText("«¿Te va el viernes?»")).toBeOnTheScreen()
    expect(screen.getByRole("button", { name: "Pedir entreno personal" })).toBeEnabled()
  })

  it("si no se pueden leer, sigue viendo su saldo de siempre", async () => {
    await ver(api({ mias: jest.fn().mockRejectedValue(new ErrorDeRed()) }), false)
    expect(screen.getByText("2 créditos")).toBeOnTheScreen()
    expect(screen.queryByText("te quedan")).toBeNull()
  })

  it.each([
    [mis(), "Te quedan 2 entrenos personales", "Pide el día que te venga bien."],
    [
      mis({ disponibles: 4, masajes: 1 }),
      "Te quedan 4 entrenos personales y 1 masaje deportivo",
      "Pide el día que te venga bien.",
    ],
    [
      mis({ disponibles: 0, masajes: 1 }),
      "Te queda 1 masaje deportivo",
      "Pide el día que te venga bien.",
    ],
    [
      mis({ disponibles: 1, solicitudes: [solicitud] }),
      "Te queda 1 entreno personal",
      "Has pedido una cita. Falta que tu entrenador la confirme.",
    ],
  ])("en el Inicio se lo recuerda sin que nadie le escriba", async (datos, titulo, detalle) => {
    const abrir = jest.fn()
    await render(
      <EntrenosEnInicio api={api({ mias: jest.fn().mockResolvedValue(datos) })} abrir={abrir} />,
    )
    expect(screen.getByText(detalle)).toBeOnTheScreen()
    await fireEvent.press(screen.getByText(titulo))
    expect(abrir).toHaveBeenCalledWith("/reservas")
  })

  it("en el Inicio se pone al día al tirar hacia abajo", async () => {
    const tarjetas = new Set<() => unknown>()
    const mias = jest
      .fn()
      .mockResolvedValueOnce(mis({ disponibles: 1, solicitudes: [solicitud] }))
      .mockResolvedValue(mis({ disponibles: 1 }))
    await render(
      <RefrescoDePantalla.Provider
        value={(refrescar) => {
          tarjetas.add(refrescar)
          return () => tarjetas.delete(refrescar)
        }}
      >
        <EntrenosEnInicio api={api({ mias })} abrir={jest.fn()} />
      </RefrescoDePantalla.Provider>,
    )
    expect(screen.getByText(/Has pedido una cita/)).toBeOnTheScreen()
    await act(async () => tarjetas.forEach((refrescar) => refrescar()))
    expect(screen.getByText("Pide el día que te venga bien.")).toBeOnTheScreen()
  })

  it("en el Inicio no ocupa sitio sin entrenos ni si falla", async () => {
    const sin = api({ mias: jest.fn().mockResolvedValue(mis({ disponibles: 0 })) })
    const { rerender, toJSON } = await render(<EntrenosEnInicio api={sin} abrir={jest.fn()} />)
    expect(toJSON()).toBeNull()
    const falla = api({ mias: jest.fn().mockRejectedValue(new ErrorDeRed()) })
    await rerender(<EntrenosEnInicio api={falla} abrir={jest.fn()} />)
    expect(toJSON()).toBeNull()
  })
})

describe("El entrenador", () => {
  it("acepta con la hora que elija, sin ver como libres las horas ocupadas", async () => {
    const solicitudes = api()
    await ver(solicitudes, true, agenda({ citas: jest.fn().mockResolvedValue([cita]) }))
    await pulsar(/Responder a Paula López/)
    expect(screen.getByText(/Ya tienes: 18:00 Paula López/)).toBeOnTheScreen()
    expect(screen.queryByRole("radio", { name: "18:00" })).toBeNull()
    await elegir("19:00")
    await pulsar("Confirmar cita")
    expect(solicitudes.aceptar).toHaveBeenCalledWith(solicitud.id, {
      fecha: "2026-12-31",
      horaInicio: "19:00",
      duracionMinutos: 60,
    })
    expect(screen.getByText(/Cita confirmada a las 19:00/)).toBeOnTheScreen()
  })

  it("no envía una hora que pisa otra cita ni una que no existe", async () => {
    const solicitudes = api()
    await ver(solicitudes, true, agenda({ citas: jest.fn().mockResolvedValue([cita]) }))
    await pulsar(/Responder a Paula López/)
    await pulsar("Confirmar cita")
    expect(screen.getByText(/Indica una hora válida/)).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText("Hora de inicio"), "18:30")
    await pulsar("Confirmar cita")
    expect(screen.getByText("A esa hora ya tienes otra cita, a las 18:00.")).toBeOnTheScreen()
    expect(solicitudes.aceptar).not.toHaveBeenCalled()
  })

  it("distingue un masaje de un entreno", async () => {
    const masaje = { ...conCliente, servicio: "masajeDeportivo", disponibles: 1 }
    await ver(
      api({ pendientes: jest.fn().mockResolvedValue({ solicitudes: [masaje], total: 1 }) }),
      true,
    )
    await pulsar(/Responder a Paula López, Masaje deportivo/)
    expect(screen.getByText("Le queda 1 masaje deportivo.")).toBeOnTheScreen()
  })

  it("dice que no con un mensaje", async () => {
    const solicitudes = api()
    await ver(solicitudes, true)
    await pulsar(/Responder a Paula López/)
    await pulsar("No puedo ese día")
    await fireEvent.changeText(
      screen.getByLabelText("Mensaje para el cliente (opcional)"),
      " ¿Te va el viernes? ",
    )
    await pulsar("Enviar respuesta")
    expect(solicitudes.rechazar).toHaveBeenCalledWith(solicitud.id, "¿Te va el viernes?")
  })

  it("le escribe por WhatsApp con el mensaje preparado", async () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined)
    await ver(api(), true)
    await pulsar(/Responder a Paula López/)
    await pulsar("Escribirle por WhatsApp")
    const url = new URL(abrir.mock.calls[0]![0])
    expect(url.pathname).toBe("/34612345678")
    expect(url.searchParams.get("text")).toBe(
      "¡Hola, Paula! He visto tu solicitud de entreno personal para el jueves 31 de diciembre " +
        "por la tarde. ¿Te viene bien que lo cerremos por aquí?",
    )
    abrir.mockRestore()
  })

  it("cambia de hora una cita que ya existe sin tocar el saldo", async () => {
    const mover = jest.fn().mockResolvedValue({ ...cita, horaInicio: "20:00" })
    const reservas = agenda({ citas: jest.fn().mockResolvedValue([cita]), mover })
    await ver(api({ pendientes: jest.fn().mockRejectedValue(new ErrorDeRed()) }), true, reservas)
    expect(screen.queryByText(/por confirmar/)).toBeNull()
    await pulsar(/Gestionar cita/)
    await pulsar("Cambiar día u hora")
    expect(screen.queryByLabelText("Duración (min)")).toBeNull()
    await elegir("20:00")
    await pulsar("Guardar la nueva hora")
    expect(mover).toHaveBeenCalledWith("cita", { fecha: "2026-12-31", horaInicio: "20:00" })
  })

  it("hoy no ofrece las horas que ya han pasado ni deja escribirlas", async () => {
    const hoy = { ...conCliente, fecha: "2026-12-29", franja: "cualquiera" }
    const solicitudes = api({
      pendientes: jest.fn().mockResolvedValue({ solicitudes: [hoy], total: 1 }),
    })
    await ver(solicitudes, true)
    await pulsar(/Responder a Paula López/)
    expect(screen.queryByRole("radio", { name: "09:00" })).toBeNull()
    expect(screen.getByRole("radio", { name: "18:00" })).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText("Hora de inicio"), "9:30")
    await pulsar("Confirmar cita")
    expect(screen.getByText("Esa hora ya ha pasado. Elige otra.")).toBeOnTheScreen()
    expect(solicitudes.aceptar).not.toHaveBeenCalled()
  })

  it("de una cita lejana puede elegir los días de alrededor y volver al suyo", async () => {
    const lejana = { ...cita, fecha: "2027-04-15" }
    const mover = jest.fn().mockResolvedValue(lejana)
    const reservas = agenda({ citas: jest.fn().mockResolvedValue([lejana]), mover })
    await ver(api(), true, reservas, lejana.fecha)
    await pulsar(/Gestionar cita/)
    await pulsar("Cambiar día u hora")
    await elegir("viernes, 16 abr")
    await elegir("jueves, 15 abr")
    await elegir("miércoles, 14 abr")
    await pulsar("Guardar la nueva hora")
    expect(mover).toHaveBeenCalledWith("cita", { fecha: "2027-04-14", horaInicio: "18:00" })
  })

  it("una respuesta tardía no se cuela en otro día", async () => {
    let contestar!: (citas: unknown[]) => void
    const citas = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockReturnValueOnce(new Promise((r) => (contestar = r)))
      .mockResolvedValue([])
    await ver(api(), true, agenda({ citas }))
    await pulsar(/Responder a Paula López/)
    await elegir("viernes, 1 ene")
    await act(async () => contestar([cita]))
    expect(screen.getByText("Ese día no tienes ninguna cita.")).toBeOnTheScreen()
  })
})

describe("Textos", () => {
  it.each([
    ["612 34 56 78", "34612345678"],
    ["+34 612-345-678", "34612345678"],
    ["0034612345678", "34612345678"],
    ["+44 7700 900123", "447700900123"],
    ["1234", null],
    [null, null],
  ])("prepara el teléfono %s para WhatsApp", (telefono, esperado) => {
    expect(telefonoInternacional(telefono)).toBe(esperado)
  })

  it("sin teléfono no ofrece WhatsApp", () => {
    expect(enlaceParaQuedar({ ...conCliente, telefono: null })).toBeNull()
  })

  it("cada bono cuenta solo sus solicitudes", () => {
    expect(puedePedir(mis({ disponibles: 1, masajes: 1, solicitudes: [solicitud] }))).toEqual([
      "masajeDeportivo",
    ])
  })

  it("olvida las negativas de hace más de una semana y lo ya cerrado", () => {
    const vieja = { ...solicitud, estado: "rechazada" as const }
    expect(
      solicitudesVivas(
        [
          solicitud,
          { ...vieja, resueltaEn: "2026-12-20T10:00:00.000Z" },
          { ...vieja, resueltaEn: "2026-12-25T10:00:00.000Z" },
          { ...solicitud, estado: "aceptada" },
          { ...solicitud, estado: "retirada" },
        ],
        "2026-12-29",
      ),
    ).toHaveLength(2)
  })
})
