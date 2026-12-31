import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { Text } from "react-native"
import {
  TEXTO_CONSENTIMIENTO,
  VERSION_CONSENTIMIENTO,
  type EstadoConsentimiento,
} from "@alpha-omega/shared"

import { ErrorDeRed, ErrorDelServidor } from "./lib/http"
import {
  PuertaConsentimiento,
  TarjetaConsentimiento,
  type ApiConsentimiento,
  type MemoriaConsentimiento,
} from "./consentimiento"

jest.mock("./componentes/iconos", () => ({ Icono: () => null }))
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native")
  return { SafeAreaView: (props: object) => <View testID="zona-segura" {...props} /> }
})

const pendiente: EstadoConsentimiento = {
  version: null,
  aceptadoEn: null,
  retiradoEn: null,
  vigente: false,
  versionVigente: VERSION_CONSENTIMIENTO,
}
const aceptado: EstadoConsentimiento = {
  version: VERSION_CONSENTIMIENTO,
  aceptadoEn: "2026-09-24T10:00:00.000Z",
  retiradoEn: null,
  vigente: true,
  versionVigente: VERSION_CONSENTIMIENTO,
}

function api(inicial = pendiente) {
  return {
    estado: jest.fn(async () => inicial),
    aceptar: jest.fn(async () => aceptado),
    retirar: jest.fn(async () => ({
      ...aceptado,
      vigente: false,
      retiradoEn: "2026-09-25T09:00:00.000Z",
    })),
  } satisfies ApiConsentimiento
}

async function pintar(falsa: ApiConsentimiento, salir = jest.fn()) {
  await render(
    <PuertaConsentimiento api={falsa} salir={salir}>
      <Text>Inicio de la app</Text>
    </PuertaConsentimiento>,
  )
  return salir
}

it("sin consentimiento vigente muestra el texto y exige marcarlo explícitamente", async () => {
  const falsa = api()
  await pintar(falsa)
  expect(await screen.findByText(TEXTO_CONSENTIMIENTO.titulo)).toBeTruthy()
  expect(screen.queryByText("Inicio de la app")).toBeNull()
  const casilla = screen.getByRole("checkbox", { name: TEXTO_CONSENTIMIENTO.aceptar })
  expect(casilla).not.toBeChecked()
  await fireEvent.press(screen.getByRole("button", { name: "Continuar" }))
  expect(falsa.aceptar).not.toHaveBeenCalled()
  await fireEvent.press(casilla)
  await fireEvent.press(screen.getByRole("button", { name: "Continuar" }))
  expect(await screen.findByText("Inicio de la app")).toBeTruthy()
  expect(falsa.aceptar).toHaveBeenCalledTimes(1)
})

it("con consentimiento vigente entra directamente", async () => {
  await pintar(api(aceptado))
  expect(await screen.findByText("Inicio de la app")).toBeTruthy()
})

describe("con la aceptación recordada en el dispositivo", () => {
  const recordar = (aceptadoEn: string | null = aceptado.aceptadoEn) =>
    ({
      leer: jest.fn(async () => ({ aceptadoEn })),
      guardar: jest.fn(async () => undefined),
      olvidar: jest.fn(async () => undefined),
    }) satisfies MemoriaConsentimiento
  const abrir = (falsa: ApiConsentimiento, memoria: MemoriaConsentimiento) =>
    render(
      <PuertaConsentimiento api={falsa} memoria={memoria} salir={jest.fn()}>
        <Text>Inicio de la app</Text>
      </PuertaConsentimiento>,
    )

  it("entra sin esperar a la red y renueva el recuerdo cuando responde", async () => {
    let responder!: (estado: EstadoConsentimiento) => void
    const falsa = api()
    falsa.estado.mockReturnValue(new Promise((resolver) => (responder = resolver)))
    const memoria = recordar()
    await abrir(falsa, memoria)
    expect(await screen.findByText("Inicio de la app")).toBeOnTheScreen()
    expect(memoria.guardar).not.toHaveBeenCalled()
    await act(async () => responder(aceptado))
    expect(screen.getByText("Inicio de la app")).toBeOnTheScreen()
    expect(memoria.guardar).toHaveBeenCalledWith(aceptado.aceptadoEn)
  })

  it("si se retiró en otro dispositivo, cierra la puerta y olvida el recuerdo", async () => {
    let responder!: (estado: EstadoConsentimiento) => void
    const falsa = api()
    falsa.estado.mockReturnValue(new Promise((resolver) => (responder = resolver)))
    const memoria = recordar()
    await abrir(falsa, memoria)
    await screen.findByText("Inicio de la app")
    await act(async () => responder(pendiente))
    expect(screen.queryByText("Inicio de la app")).toBeNull()
    expect(screen.getByText(TEXTO_CONSENTIMIENTO.titulo)).toBeOnTheScreen()
    expect(memoria.olvidar).toHaveBeenCalledTimes(1)
  })

  it("una comprobación lenta no reabre la puerta a quien acaba de retirarlo", async () => {
    let responder!: (estado: EstadoConsentimiento) => void
    const falsa = api()
    falsa.estado.mockReturnValue(new Promise((resolver) => (responder = resolver)))
    const memoria = recordar()
    await render(
      <PuertaConsentimiento api={falsa} memoria={memoria} salir={jest.fn()}>
        <TarjetaConsentimiento />
      </PuertaConsentimiento>,
    )
    await fireEvent.press(await screen.findByRole("button", { name: "Retirar consentimiento" }))
    await fireEvent.press(screen.getByRole("button", { name: "Sí, retirar mi consentimiento" }))
    await screen.findByRole("checkbox", { name: TEXTO_CONSENTIMIENTO.aceptar })
    await act(async () => responder(aceptado))
    expect(screen.getByRole("checkbox", { name: TEXTO_CONSENTIMIENTO.aceptar })).toBeOnTheScreen()
    expect(memoria.guardar).not.toHaveBeenCalled()
  })

  it("un error del servidor bloquea igual y reintentar no se salta la comprobación", async () => {
    const falsa = api()
    falsa.estado.mockRejectedValue(new ErrorDelServidor(500))
    const memoria = recordar()
    await abrir(falsa, memoria)
    await fireEvent.press(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText(/No hemos podido comprobar/)).toBeOnTheScreen()
    expect(screen.queryByText("Inicio de la app")).toBeNull()
    expect(memoria.leer).toHaveBeenCalledTimes(1)
  })

  it("si la copia local no se puede leer, espera al servidor como siempre", async () => {
    const memoria = recordar()
    memoria.leer.mockRejectedValue(new Error("copia dañada"))
    await abrir(api(pendiente), memoria)
    expect(await screen.findByText(TEXTO_CONSENTIMIENTO.titulo)).toBeOnTheScreen()
  })
})

it("un fallo al guardar conserva la pantalla y permite reintentar", async () => {
  const falsa = api()
  falsa.aceptar.mockRejectedValueOnce(new ErrorDeRed())
  await pintar(falsa)
  await fireEvent.press(await screen.findByRole("checkbox", { name: TEXTO_CONSENTIMIENTO.aceptar }))
  await fireEvent.press(screen.getByRole("button", { name: "Continuar" }))
  expect(await screen.findByText(/No hemos podido conectar/)).toBeTruthy()
  expect(screen.queryByText("Inicio de la app")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Continuar" }))
  expect(await screen.findByText("Inicio de la app")).toBeTruthy()
})

it("sin conexión para comprobarlo no bloquea: el servidor lo exige al guardar", async () => {
  const falsa = api()
  falsa.estado.mockRejectedValueOnce(new ErrorDeRed())
  await pintar(falsa)
  expect(await screen.findByText("Inicio de la app")).toBeTruthy()
})

it("un error del servidor al comprobarlo NO abre la app: ofrece reintentar o salir", async () => {
  const falsa = api(aceptado)
  falsa.estado.mockRejectedValueOnce(new ErrorDelServidor(500))
  const salir = await pintar(falsa)
  expect(await screen.findByText(/No hemos podido comprobar tu consentimiento/)).toBeTruthy()
  expect(screen.queryByText("Inicio de la app")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }))
  expect(await screen.findByText("Inicio de la app")).toBeTruthy()
  expect(falsa.estado).toHaveBeenCalledTimes(2)
  expect(salir).not.toHaveBeenCalled()
})

it("el error de comprobación también permite cerrar sesión", async () => {
  const falsa = api()
  falsa.estado.mockRejectedValueOnce(new ErrorDelServidor(503))
  const salir = await pintar(falsa)
  await fireEvent.press(await screen.findByRole("button", { name: "Cerrar sesión" }))
  expect(salir).toHaveBeenCalledTimes(1)
})

it("mientras lo comprueba hay un indicador accesible, no una pantalla vacía", async () => {
  const falsa = api()
  falsa.estado.mockImplementationOnce(() => new Promise(() => undefined))
  await pintar(falsa)
  expect(screen.getByLabelText("Comprobando tu consentimiento")).toBeTruthy()
})

it("la pantalla de consentimiento respeta la zona segura de arriba y de abajo", async () => {
  await pintar(api())
  await screen.findByText(TEXTO_CONSENTIMIENTO.titulo)
  expect(screen.getByTestId("zona-segura").props.edges).toEqual(
    expect.arrayContaining(["top", "bottom"]),
  )
})

it("se puede no aceptar y cerrar sesión", async () => {
  const salir = await pintar(api())
  await fireEvent.press(await screen.findByRole("button", { name: "Ahora no, cerrar sesión" }))
  await waitFor(() => expect(salir).toHaveBeenCalled())
})

it("desde el perfil se retira con confirmación y la app vuelve a pedirlo", async () => {
  const falsa = api(aceptado)
  await render(
    <PuertaConsentimiento api={falsa} salir={jest.fn()}>
      <TarjetaConsentimiento />
    </PuertaConsentimiento>,
  )
  expect(
    await screen.findByText("Diste tu consentimiento el 24 de septiembre de 2026."),
  ).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Retirar consentimiento" }))
  expect(screen.getByText(/Lo guardado hasta ahora no se borra/)).toBeTruthy()
  await fireEvent.press(screen.getByRole("button", { name: "Mantenerlo" }))
  expect(falsa.retirar).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Retirar consentimiento" }))
  await fireEvent.press(screen.getByRole("button", { name: "Sí, retirar mi consentimiento" }))
  expect(
    await screen.findByRole("checkbox", { name: TEXTO_CONSENTIMIENTO.aceptar }),
  ).not.toBeChecked()
  expect(falsa.retirar).toHaveBeenCalledTimes(1)
})

it("fuera de la puerta la tarjeta no se muestra", async () => {
  await render(<TarjetaConsentimiento />)
  expect(screen.queryByText(TEXTO_CONSENTIMIENTO.titulo)).toBeNull()
})
