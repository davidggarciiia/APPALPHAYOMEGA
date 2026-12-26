import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { SolicitarSubidaSchema, type MedioFoto, type SolicitarSubida } from "@alpha-omega/shared"
import { TomaDeProgreso } from "./toma-de-progreso"
import { liberarFoto, obtenerFoto } from "./preparar-foto"
import type { ApiMedios } from "./medios-api"

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))
jest.mock("./preparar-foto", () => ({ obtenerFoto: jest.fn(), liberarFoto: jest.fn() }))
jest.mock("expo-crypto", () => ({ randomUUID: () => "90000000-0000-4000-8000-000000000001" }))

const clienteId = "10000000-0000-4000-8000-000000000001"
const foto = {
  uri: "file:///cache/prueba.jpg",
  ancho: 600,
  alto: 800,
  tipoMime: "image/jpeg",
  bytes: 3050,
} as const
const medio: MedioFoto = {
  id: "30000000-0000-4000-8000-000000000003",
  clienteId,
  valoracionId: null,
  solicitudId: null,
  fechaToma: "2026-03-19",
  estado: "disponible",
  origen: "profesional",
  vista: "frente",
  etiqueta: null,
  autor: { id: "40000000-0000-4000-8000-000000000004", nombre: "Entrenadora de prueba" },
  tipoMime: foto.tipoMime,
  bytes: foto.bytes,
  creadoEn: "2026-03-19T10:15:00Z",
  confirmadoEn: "2026-03-19T10:15:01Z",
}
function preparar() {
  const api = {
    solicitarSubida: jest.fn(async (datos: SolicitarSubida) => {
      SolicitarSubidaSchema.parse(datos)
      return { medio, subida: null }
    }),
    confirmar: jest.fn(async () => medio),
    acceso: jest.fn(),
    borrar: jest.fn(),
    fotosDeCliente: jest.fn(),
    fotosDeValoracion: jest.fn(),
    vincularFoto: jest.fn(),
    solicitudes: jest.fn(),
    pedirFotos: jest.fn(),
    revisarSolicitud: jest.fn(),
  } satisfies ApiMedios
  return { api, clienteId, alGuardar: jest.fn(), cerrar: jest.fn(), releer: jest.fn() }
}

const pulsar = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole("button", { name }))
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(obtenerFoto).mockResolvedValue({ tipo: "lista", foto })
})

it("el entrenador elige la vista, comprueba el cliente y confirma antes de proponer la siguiente", async () => {
  const props = preparar()
  await render(<TomaDeProgreso {...props} persona="Alba Ferrer" />)
  await pulsar("Abrir cámara para foto de Frente")
  expect(obtenerFoto).toHaveBeenCalledWith("camara")
  expect(props.api.solicitarSubida).not.toHaveBeenCalled()
  expect(screen.getByText(/progreso de Alba Ferrer/)).toBeTruthy()
  await pulsar("Guardar y compartir foto de Frente")
  await waitFor(() => expect(props.alGuardar).toHaveBeenCalledWith(medio))
  expect(props.api.solicitarSubida).toHaveBeenCalledWith(
    expect.objectContaining({ clienteId, destino: { tipo: "progreso" }, vista: "frente" }),
  )
  expect(screen.getByRole("radio", { name: "Espalda" })).toBeChecked()
  expect(screen.getByRole("radio", { name: "Frente, guardada" })).toBeDisabled()
  expect(liberarFoto).toHaveBeenCalledWith(foto.uri)
  await pulsar("Listo")
  expect(props.cerrar).toHaveBeenCalledTimes(1)
})

it("la persona puede añadir fotos sin solicitud y corregir la fecha antes de un reintento", async () => {
  const props = preparar()
  props.api.confirmar.mockRejectedValueOnce(new Error("sin conexión"))
  await render(<TomaDeProgreso {...props} />)
  await pulsar(/^Elegir de la galería/)
  expect(obtenerFoto).toHaveBeenCalledWith("galeria")
  expect(screen.getByText(/podrá verla tu entrenador/)).toBeTruthy()
  const fecha = screen.getByPlaceholderText("DD/MM/AAAA")
  await fireEvent.changeText(fecha, "31/02/2025")
  await pulsar(/^Guardar y compartir/)
  expect(props.api.solicitarSubida).not.toHaveBeenCalled()
  await fireEvent.changeText(fecha, "19/03/2025")
  await pulsar("Cerrar")
  await pulsar("Seguir con la foto")
  expect(screen.getByPlaceholderText("DD/MM/AAAA")).toHaveProp("value", "19/03/2025")
  await pulsar(/^Guardar y compartir/)
  await pulsar("Reintentar envío")
  await waitFor(() => expect(props.alGuardar).toHaveBeenCalledTimes(1))
  const llamadas = props.api.solicitarSubida.mock.calls
  expect(llamadas[0]?.[0]).toMatchObject({ fechaToma: "2025-03-19", destino: { tipo: "progreso" } })
  expect(llamadas[0]).toEqual(llamadas[1])
  expect(obtenerFoto).toHaveBeenCalledTimes(1)
  expect(liberarFoto).toHaveBeenCalledTimes(1)
})

it("al cambiar de persona descarta la copia local y no se la ofrece al siguiente cliente", async () => {
  const props = preparar()
  const vista = await render(<TomaDeProgreso {...props} persona="A" />)
  await fireEvent.press(screen.getByRole("radio", { name: "Perfil izquierdo" }))
  await pulsar("Abrir cámara para foto de Perfil izquierdo")
  await vista.rerender(
    <TomaDeProgreso {...props} clienteId="10000000-0000-4000-8000-000000000002" persona="B" />,
  )
  expect(liberarFoto).toHaveBeenCalledWith(foto.uri)
  expect(screen.queryByRole("button", { name: /^Guardar y compartir/ })).toBeNull()
  expect(props.api.solicitarSubida).not.toHaveBeenCalled()
  expect(screen.getByRole("radio", { name: "Frente" })).toBeChecked()
})

it("sin permiso de cámara ofrece ajustes y permite cancelar la galería", async () => {
  const props = preparar()
  jest
    .mocked(obtenerFoto)
    .mockResolvedValueOnce({ tipo: "sinPermiso", ajustes: true, mensaje: "Sin permiso" })
    .mockResolvedValueOnce({ tipo: "cancelada" })
  await render(<TomaDeProgreso {...props} />)
  await pulsar(/^Abrir cámara/)
  expect(await screen.findByRole("button", { name: "Abrir ajustes" })).toBeTruthy()
  await pulsar(/^Elegir de la galería/)
  await pulsar("Cerrar")
  expect(props.cerrar).toHaveBeenCalledTimes(1)
  expect(props.api.solicitarSubida).not.toHaveBeenCalled()
})
