import { Clipboard, Linking, Platform } from "react-native"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import type { FichaDeUsuario } from "@alpha-omega/shared"

import { DatosDelCliente } from "./datos-del-cliente"
import {
  ErrorDelServidor,
  corregirCorreo,
  desactivarUsuario,
  guardarUsuario,
  leerUsuario,
  reactivarUsuario,
  prepararWhatsApp,
  reenviarActivacion,
} from "../lib/api"
import { useSesion } from "../sesion"

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({
  ...jest.requireActual("../lib/api"),
  leerUsuario: jest.fn(),
  guardarUsuario: jest.fn(),
  corregirCorreo: jest.fn(),
  prepararWhatsApp: jest.fn(),
  reenviarActivacion: jest.fn(),
  desactivarUsuario: jest.fn(),
  reactivarUsuario: jest.fn(),
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))
const ficha: FichaDeUsuario = {
  id: "10000000-0000-4000-8000-000000000001",
  nombre: "Lara",
  apellidos: "Demo",
  email: "lara@prueba.local",
  rol: "cliente",
  estado: "activo",
  telefono: null,
  fechaNacimiento: "1990-05-12",
  creadoEn: "2026-10-27T10:00:00Z",
  tieneContrasena: true,
}
const pedir = jest.fn()
const cerrar = jest.fn()
const pendiente = { ...ficha, estado: "pendiente" as const, tieneContrasena: false }
const enlace = "https://example.org/activar?token=prueba"
const pulsar = async (name: string) => fireEvent.press(await screen.findByRole("button", { name }))
const sesion = {
  estado: {
    fase: "dentro",
    usuario: { ...ficha, id: "entrenador", rol: "entrenador" },
    tokenAcceso: "inicial",
  },
  pedir,
  salir: jest.fn(),
}

beforeEach(() => {
  jest.mocked(useSesion).mockReturnValue(sesion as unknown as ReturnType<typeof useSesion>)
  jest.mocked(leerUsuario).mockResolvedValue(ficha)
  jest
    .mocked(guardarUsuario)
    .mockImplementation(
      async (_pedir, _id, cambios) => ({ ...ficha, ...cambios }) as FichaDeUsuario,
    )
  jest.mocked(desactivarUsuario).mockResolvedValue({ ...ficha, estado: "desactivado" })
  jest.mocked(prepararWhatsApp).mockResolvedValue({ enlace })
})
afterEach(() => {
  jest.restoreAllMocks()
})

async function prepararEnlace() {
  jest.mocked(leerUsuario).mockResolvedValue(pendiente)
  const vista = await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await pulsar("Activar por WhatsApp")
  await pulsar("Crear enlace")
  return vista
}

it("prepara solo al confirmar y comparte solo al abrir WhatsApp", async () => {
  const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined)
  jest.mocked(leerUsuario).mockResolvedValue(pendiente)
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await pulsar("Activar por WhatsApp")
  expect(screen.getByText(/Lara Demo \(lara@prueba.local\)/)).toBeOnTheScreen()
  await pulsar("Cancelar")
  expect(prepararWhatsApp).not.toHaveBeenCalled()
  await pulsar("Activar por WhatsApp")
  await pulsar("Crear enlace")
  expect(abrir).not.toHaveBeenCalled()
  expect(screen.queryByText(/token=prueba/)).toBeNull()
  await pulsar("Abrir WhatsApp")
  expect(prepararWhatsApp).toHaveBeenCalledWith(pedir, ficha.id, ficha.email)
  expect(prepararWhatsApp).toHaveBeenCalledTimes(1)
  expect(abrir).toHaveBeenCalledWith(expect.stringMatching(/^whatsapp:\/\/send\?text=/))
  expect(abrir).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent(enlace)))
  expect(abrir).not.toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent(ficha.email)))
  expect(reenviarActivacion).not.toHaveBeenCalled()
})

it("si no abre WhatsApp permite copiar el mismo enlace, sin mostrar la credencial", async () => {
  const copiar = jest.spyOn(Clipboard, "setString").mockImplementation(() => undefined)
  jest.spyOn(Linking, "openURL").mockRejectedValue(new Error(enlace))
  await prepararEnlace()
  expect(copiar).not.toHaveBeenCalled()
  await pulsar("Abrir WhatsApp")
  expect(await screen.findByText(/No se pudo abrir WhatsApp/)).toBeOnTheScreen()
  expect(screen.queryByText(/token=prueba/)).toBeNull()
  await pulsar("Copiar enlace")
  expect(copiar).toHaveBeenCalledWith(enlace)
  expect(await screen.findByText(/Enlace copiado/)).toBeOnTheScreen()
  expect(prepararWhatsApp).toHaveBeenCalledTimes(1)
  await pulsar("Cerrar")
  expect(cerrar).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
})

it("en la web permite reintentar la copia y abrir WhatsApp sin un teléfono", async () => {
  jest.replaceProperty(Platform, "OS", "web")
  const copiar = jest.fn().mockRejectedValueOnce(new Error(enlace)).mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: copiar },
  })
  const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined)
  await prepararEnlace()
  await pulsar("Copiar enlace")
  expect(await screen.findByText(/No se pudo copiar/)).toBeOnTheScreen()
  expect(screen.queryByText(/token=prueba/)).toBeNull()
  await pulsar("Copiar enlace")
  expect(copiar).toHaveBeenCalledWith(enlace)
  expect(abrir).not.toHaveBeenCalled()
  await pulsar("Abrir WhatsApp")
  expect(abrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/\?text=/))
  expect(prepararWhatsApp).toHaveBeenCalledTimes(1)
})

it("avisa antes de perder el enlace y lo retira al cerrar la ficha", async () => {
  await prepararEnlace()
  await pulsar("Cerrar")
  expect(cerrar).not.toHaveBeenCalled()
  await pulsar("Volver al enlace")
  expect(screen.getByRole("button", { name: "Copiar enlace" })).toBeOnTheScreen()
  await fireEvent(screen.getByTestId("hoja-modal"), "requestClose")
  await pulsar("Cerrar sin copiar")
  expect(cerrar).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
})

it("una respuesta tardía no aparece en otra ficha ni al volver a abrir la original", async () => {
  let resolver!: (resultado: { enlace: string }) => void
  jest.mocked(prepararWhatsApp).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolver = resolve
      }),
  )
  const vista = await prepararEnlace()
  const otra = { ...pendiente, id: "10000000-0000-4000-8000-000000000002", nombre: "Eva" }
  jest.mocked(leerUsuario).mockResolvedValue(otra)
  await vista.rerender(<DatosDelCliente clienteId={otra.id} alCerrar={cerrar} />)
  await screen.findByDisplayValue("Eva")
  expect(screen.queryByRole("button", { name: "Crear enlace" })).toBeNull()
  jest.mocked(leerUsuario).mockResolvedValue(pendiente)
  await vista.rerender(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await act(() => resolver({ enlace }))
  expect(await screen.findByRole("button", { name: "Activar por WhatsApp" })).toBeEnabled()
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
})

it("retira la invitación al ocultar la hoja o cambiar de sesión", async () => {
  const vista = await prepararEnlace()
  await vista.rerender(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} visible={false} />)
  await vista.rerender(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await pulsar("Activar por WhatsApp")
  await pulsar("Crear enlace")
  jest.mocked(useSesion).mockReturnValue({
    ...sesion,
    estado: { ...sesion.estado, usuario: { ...sesion.estado.usuario, id: "otra-cuenta" } },
  } as unknown as ReturnType<typeof useSesion>)
  await vista.rerender(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  expect(await screen.findByRole("button", { name: "Activar por WhatsApp" })).toBeEnabled()
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
})

it.each([
  ficha,
  { ...pendiente, rol: "empleado" as const },
  { ...pendiente, tieneContrasena: true },
])(
  "WhatsApp exige un cliente pendiente sin contraseña ($rol $estado $tieneContrasena)",
  async (usuario) => {
    jest.mocked(leerUsuario).mockResolvedValue(usuario)
    await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
    await screen.findByLabelText("Nombre")
    expect(screen.queryByRole("button", { name: "Activar por WhatsApp" })).toBeNull()
  },
)

it("un error de ficha desactualizada no revela el enlace ni se presenta como un fallo al guardar", async () => {
  jest.mocked(prepararWhatsApp).mockRejectedValueOnce(new ErrorDelServidor(400))
  await prepararEnlace()
  expect(await screen.findByText(/Vuelve a abrir la ficha/)).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
  expect(screen.queryByText(/guardar los cambios/)).toBeNull()
})

it("no deja compartir un enlace tras corregir el correo del titular", async () => {
  await prepararEnlace()
  const corregido = { ...pendiente, email: "nuevo@prueba.local" }
  jest.mocked(corregirCorreo).mockResolvedValue(corregido)
  jest.mocked(guardarUsuario).mockResolvedValue(corregido)
  await fireEvent.changeText(screen.getByLabelText("Correo"), corregido.email)
  expect(screen.getByRole("button", { name: "Copiar enlace" })).toBeDisabled()
  expect(screen.getByRole("button", { name: "Enviar por correo" })).toBeDisabled()
  await pulsar("Guardar cambios")
  await pulsar("Confirmar correo")
  expect(await screen.findByRole("button", { name: "Activar por WhatsApp" })).toBeEnabled()
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
})

it("guarda datos válidos, nacimiento español y sexo opcional desde una única hoja", async () => {
  const actualizar = jest.fn()
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} alActualizar={actualizar} />)
  expect(await screen.findByDisplayValue("12/05/1990")).toBeOnTheScreen()
  expect(screen.queryByLabelText("Teléfono")).toBeNull()
  expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Lucía")
  await fireEvent.changeText(screen.getByLabelText("Nacimiento"), "29/02/1992")
  await fireEvent.press(screen.getByRole("radio", { name: "Mujer" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() =>
    expect(guardarUsuario).toHaveBeenCalledWith(pedir, ficha.id, {
      nombre: "Lucía",
      apellidos: "Demo",
      fechaNacimiento: "1992-02-29",
      sexo: "mujer",
    }),
  )
  expect(actualizar).toHaveBeenCalled()
})

it("preserva el contacto que ya existía si el entrenador cambia solo el nombre", async () => {
  jest.mocked(leerUsuario).mockResolvedValue({ ...ficha, telefono: "600000000" })
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  expect(await screen.findByDisplayValue("600000000")).toBeOnTheScreen()
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Lía")
  await pulsar("Guardar cambios")
  await waitFor(() => expect(guardarUsuario).toHaveBeenCalledTimes(1))
  expect(jest.mocked(guardarUsuario).mock.calls[0]?.[2]).not.toHaveProperty("telefono")
})

it("rechaza fechas inexistentes y permite borrar nacimiento y sexo", async () => {
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await fireEvent.changeText(await screen.findByLabelText("Nacimiento"), "31/02/1990")
  expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText("Nacimiento"), "")
  await fireEvent.press(screen.getByRole("radio", { name: "Hombre" }))
  await fireEvent.press(screen.getByRole("radio", { name: "Hombre" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() =>
    expect(guardarUsuario).toHaveBeenCalledWith(
      pedir,
      ficha.id,
      expect.objectContaining({ fechaNacimiento: null, sexo: null }),
    ),
  )
})

it("confirma descartar cambios y conserva la edición al cancelar o renovar token", async () => {
  const vista = await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await fireEvent.changeText(await screen.findByLabelText("Nombre"), "Pendiente")
  jest.mocked(useSesion).mockReturnValue({
    ...sesion,
    estado: { ...sesion.estado, tokenAcceso: "renovado" },
  } as unknown as ReturnType<typeof useSesion>)
  await vista.rerender(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  expect(leerUsuario).toHaveBeenCalledTimes(1)
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  expect(screen.getByText("¿Salir sin guardar?")).toBeOnTheScreen()
  expect(cerrar).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Seguir editando" }))
  expect(screen.getByDisplayValue("Pendiente")).toBeOnTheScreen()
  await fireEvent(screen.getByTestId("hoja-modal"), "requestClose")
  await fireEvent.press(screen.getByRole("button", { name: "Salir sin guardar" }))
  expect(cerrar).toHaveBeenCalledTimes(1)
})

it("pide confirmación antes de dar de baja", async () => {
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Dar de baja" }))
  expect(desactivarUsuario).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar baja" }))
  await waitFor(() => expect(desactivarUsuario).toHaveBeenCalledWith(pedir, ficha.id))
})

it.each([true, false])(
  "confirma reactivar y explica el estado de destino (contraseña %s)",
  async (tieneContrasena) => {
    jest.mocked(leerUsuario).mockResolvedValue({ ...ficha, estado: "desactivado", tieneContrasena })
    jest.mocked(reactivarUsuario).mockResolvedValue({
      ...ficha,
      estado: tieneContrasena ? "activo" : "pendiente",
      tieneContrasena,
    })
    await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
    await fireEvent.press(await screen.findByRole("button", { name: "Reactivar" }))
    expect(
      screen.getByText(tieneContrasena ? /Volverá a estar activo/ : /Volverá a estar pendiente/),
    ).toBeOnTheScreen()
    expect(reactivarUsuario).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole("button", { name: "Confirmar reactivación" }))
    await waitFor(() => expect(reactivarUsuario).toHaveBeenCalledWith(pedir, ficha.id))
  },
)

it("confirma correo pendiente y conserva los cambios si falla", async () => {
  jest
    .mocked(leerUsuario)
    .mockResolvedValue({ ...ficha, estado: "pendiente", tieneContrasena: false })
  jest.mocked(corregirCorreo).mockRejectedValue(new Error("red"))
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await fireEvent.changeText(await screen.findByLabelText("Correo"), "nuevo@prueba.local")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(corregirCorreo).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar correo" }))
  expect(await screen.findByText("No hemos podido guardar los cambios.")).toBeOnTheScreen()
  expect(screen.getByDisplayValue("nuevo@prueba.local")).toBeOnTheScreen()
  expect(guardarUsuario).not.toHaveBeenCalled()
})

it("conserva el enlace si falla el correo y solo lo retira tras confirmar el envío", async () => {
  await prepararEnlace()
  jest
    .mocked(reenviarActivacion)
    .mockResolvedValueOnce({ usuario: pendiente, correoEnviado: false })
    .mockResolvedValueOnce({ usuario: pendiente, correoEnviado: true })
  await pulsar("Enviar por correo")
  await pulsar("Cancelar")
  expect(reenviarActivacion).not.toHaveBeenCalled()
  await pulsar("Enviar por correo")
  await pulsar("Confirmar envío")
  expect(reenviarActivacion).toHaveBeenCalledWith(pedir, ficha.id, ficha.email)
  expect(await screen.findByText(/No se pudo confirmar el envío/)).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Copiar enlace" })).toBeEnabled()
  await pulsar("Enviar por correo")
  await pulsar("Confirmar envío")
  expect(await screen.findByText(/Enlace enviado/)).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: "Copiar enlace" })).toBeNull()
})

it("bloquea cierre y otras acciones durante el guardado", async () => {
  let resolver!: (nueva: FichaDeUsuario) => void
  jest.mocked(guardarUsuario).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolver = resolve
      }),
  )
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  expect((await screen.findByLabelText("Correo")).props.editable).toBe(false)
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Otro")
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  expect(cerrar).not.toHaveBeenCalled()
  expect(screen.getByRole("button", { name: "Dar de baja" })).toBeDisabled()
  await act(() => resolver({ ...ficha, nombre: "Otro" }))
})

it("mantiene la edición al reenviar activación y confirma el envío real", async () => {
  const pendiente = { ...ficha, estado: "pendiente" as const, tieneContrasena: false }
  jest.mocked(leerUsuario).mockResolvedValue(pendiente)
  jest.mocked(reenviarActivacion).mockResolvedValue({ usuario: pendiente, correoEnviado: true })
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} correoFallido />)
  await fireEvent.changeText(await screen.findByLabelText("Nombre"), "Sin guardar")
  await pulsar("Enviar por correo")
  await pulsar("Confirmar envío")
  expect(await screen.findByText("Enlace enviado. El anterior ya no vale.")).toBeOnTheScreen()
  expect(screen.getByDisplayValue("Sin guardar")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  expect(screen.getByText("¿Salir sin guardar?")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Seguir editando" }))
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  expect(await screen.findByText("Guardado")).toBeOnTheScreen()
  expect(screen.queryByText("No se pudo enviar el correo de activación.")).toBeNull()
})

it("conserva contacto pendiente si cambia correo pero falla guardar el resto", async () => {
  const pendiente = { ...ficha, estado: "pendiente" as const, tieneContrasena: false }
  const nuevoCorreo = { ...pendiente, email: "nuevo@prueba.local" }
  jest.mocked(leerUsuario).mockResolvedValue(pendiente)
  jest.mocked(corregirCorreo).mockResolvedValue(nuevoCorreo)
  jest.mocked(guardarUsuario).mockRejectedValueOnce(new Error("red"))
  await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await fireEvent.changeText(await screen.findByLabelText("Nombre"), "Nombre pendiente")
  await fireEvent.changeText(screen.getByLabelText("Correo"), nuevoCorreo.email)
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await fireEvent.press(screen.getByRole("button", { name: "Confirmar correo" }))
  expect(await screen.findByText("No hemos podido guardar los cambios.")).toBeOnTheScreen()
  expect(screen.getByDisplayValue("Nombre pendiente")).toBeOnTheScreen()
  expect(screen.getByDisplayValue(nuevoCorreo.email)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Guardar cambios" }))
  await waitFor(() => expect(guardarUsuario).toHaveBeenCalledTimes(2))
  expect(corregirCorreo).toHaveBeenCalledTimes(1)
  expect(screen.queryByText("¿Cambiar correo?")).toBeNull()
})

it("muestra el estado real del consentimiento en solo lectura", async () => {
  await render(
    <DatosDelCliente
      clienteId={ficha.id}
      alCerrar={cerrar}
      consentimiento={{
        version: "actual",
        aceptadoEn: "2026-09-28T10:00:00Z",
        retiradoEn: null,
        vigente: true,
        versionVigente: "actual",
      }}
    />,
  )
  await screen.findByLabelText("Nombre")
  expect(screen.getByText("Consentimiento de salud")).toBeOnTheScreen()
  expect(screen.getByText("Dado el lunes, 28 sept")).toBeOnTheScreen()
  expect(screen.getByText("Vigente")).toBeOnTheScreen()
  expect(screen.queryByRole("button", { name: /Retirar/ })).toBeNull()
})

it("permite reintentar la carga y sustituye los campos al cambiar de cliente", async () => {
  jest.mocked(leerUsuario).mockRejectedValueOnce(new Error("red"))
  const vista = await render(<DatosDelCliente clienteId={ficha.id} alCerrar={cerrar} />)
  await fireEvent.press(await screen.findByRole("button", { name: "Reintentar" }))
  await fireEvent.changeText(await screen.findByLabelText("Nombre"), "Nombre pendiente")
  const otra = { ...ficha, id: "10000000-0000-4000-8000-000000000002", nombre: "Eva" }
  jest.mocked(leerUsuario).mockResolvedValue(otra)
  await vista.rerender(<DatosDelCliente clienteId={otra.id} alCerrar={cerrar} />)
  expect(await screen.findByDisplayValue("Eva")).toBeOnTheScreen()
  expect(screen.queryByDisplayValue("Nombre pendiente")).toBeNull()
})
