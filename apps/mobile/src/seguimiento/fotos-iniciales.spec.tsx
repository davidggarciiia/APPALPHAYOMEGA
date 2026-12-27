import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { SolicitarSubidaSchema, type MedioFoto, type SolicitarSubida } from "@alpha-omega/shared"
import { FotosIniciales } from "./fotos-iniciales"
import type { ApiMedios } from "./medios-api"
import { liberarFoto, obtenerFoto, type ObtencionFoto } from "./preparar-foto"

jest.mock("./preparar-foto", () => ({ obtenerFoto: jest.fn(), liberarFoto: jest.fn() }))

const clienteId = "10000000-0000-4000-8000-000000000001"
const valoracionId = "20000000-0000-4000-8000-000000000002"
const fechaToma = "2026-03-19"
const foto = {
  uri: "file:///cache/prueba.jpg",
  ancho: 600,
  alto: 800,
  tipoMime: "image/jpeg",
  bytes: 3050,
} as const
const frontal: MedioFoto = {
  id: "30000000-0000-4000-8000-000000000003",
  clienteId,
  valoracionId,
  fechaToma,
  estado: "disponible",
  origen: "profesional",
  vista: "frente",
  etiqueta: null,
  tipoMime: foto.tipoMime,
  bytes: foto.bytes,
  autor: { id: "40000000-0000-4000-8000-000000000004", nombre: "Entrenadora de prueba" },
  solicitudId: null,
  creadoEn: "2026-03-19T10:15:00Z",
  confirmadoEn: "2026-03-19T10:15:01Z",
}
const subida = {
  url: "https://almacen.example/foto",
  metodo: "PUT",
  cabeceras: { "Content-Type": foto.tipoMime },
  caducaEn: "2026-03-19T10:18:00Z",
} as const

function visita(fotos: MedioFoto[] = []) {
  let numero = 0
  let actual = frontal
  const api = {
    fotosDeValoracion: jest.fn(async () => ({ fotos })),
    solicitarSubida: jest.fn(async (datos: SolicitarSubida) => {
      const { vista, etiqueta, operacionId } = SolicitarSubidaSchema.parse(datos)
      actual = { ...frontal, id: operacionId, vista, etiqueta }
      return { medio: { ...actual, estado: "pendiente" as const }, subida }
    }),
    confirmar: jest.fn(async () => actual),
    acceso: jest.fn(async (medioId: string) => ({
      medioId,
      lectura: { ...subida, metodo: "GET" as const, caducaEn: "2099-12-01T10:18:00Z" },
    })),
    borrar: jest.fn(),
    fotosDeCliente: jest.fn(),
    vincularFoto: jest.fn(),
    solicitudes: jest.fn(),
    pedirFotos: jest.fn(),
    revisarSolicitud: jest.fn(),
  } satisfies ApiMedios
  const nuevoId = jest.fn(() => `50000000-0000-4000-8000-${String(++numero).padStart(12, "0")}`)
  return {
    clienteId,
    valoracionId,
    fechaToma,
    api,
    nuevoId,
    alBloquear: jest.fn(),
    alContar: jest.fn(),
  }
}
async function pulsar(name: string | RegExp) {
  await fireEvent.press(await screen.findByRole("button", { name }))
}
beforeEach(() => {
  jest.mocked(obtenerFoto).mockResolvedValue({ tipo: "lista", foto })
  jest.spyOn(globalThis, "fetch").mockImplementation(async (uri) => {
    if (uri === foto.uri) return { blob: async () => new Blob(["prueba"]) } as Response
    if (uri === subida.url) return { ok: true } as Response
    throw new Error("Ruta de prueba inesperada")
  })
})
afterEach(() => {
  jest.restoreAllMocks()
})

it("guarda las seis poses en orden, cada una en su grupo de comparación", async () => {
  const props = visita()
  await render(<FotosIniciales {...props} />)
  const poses = [
    ["Frontal relajado", "frente", null],
    ["Frontal · doble bíceps", "otra", "Frontal · doble bíceps"],
    ["Perfil relajado", "perfilDerecho", null],
    ["Perfil · extensión de tríceps", "otra", "Perfil derecho · extensión de tríceps"],
    ["Espalda relajado", "espalda", null],
    ["Espalda · doble bíceps", "otra", "Espalda · doble bíceps"],
  ] as const
  for (const [i, [nombre, vista, etiqueta]] of poses.entries()) {
    if (i === 2) await fireEvent.press(await screen.findByRole("radio", { name: "Perfil derecho" }))
    await pulsar(`Hacer foto de ${nombre}`)
    expect(await screen.findByRole("image", { name: /Vista previa/ })).toBeTruthy()
    expect(props.api.solicitarSubida).toHaveBeenCalledTimes(i)
    expect(props.alBloquear).toHaveBeenLastCalledWith(true)
    await pulsar("Guardar foto")
    await waitFor(() => expect(props.alContar).toHaveBeenLastCalledWith(i + 1))
    expect(props.alBloquear).toHaveBeenLastCalledWith(false)
    expect(props.api.solicitarSubida).toHaveBeenLastCalledWith({
      clienteId,
      fechaToma,
      destino: { tipo: "valoracion", valoracionId },
      vista,
      etiqueta,
      bytes: foto.bytes,
      tipoMime: foto.tipoMime,
      operacionId: expect.any(String),
    })
  }
  expect(screen.getByText("6 de 6 poses guardadas")).toBeTruthy()
  expect(globalThis.fetch).toHaveBeenCalledWith(
    subida.url,
    expect.objectContaining({ method: "PUT", headers: subida.cabeceras }),
  )
  expect(props.api.confirmar).toHaveBeenCalledTimes(6)
  expect(obtenerFoto).toHaveBeenCalledWith("camara")
  expect(liberarFoto).toHaveBeenCalledTimes(6)
})

it("recupera poses únicas y disponibles de la visita, abre solo la foto indicada y conserva el lado", async () => {
  const props = visita([
    frontal,
    frontal,
    { ...frontal, vista: "espalda", estado: "pendiente" },
    { ...frontal, vista: "espalda", estado: "eliminado" },
    { ...frontal, vista: "espalda", valoracionId: null },
    { ...frontal, vista: "perfilDerecho" },
  ])
  props.api.fotosDeValoracion.mockRejectedValueOnce(new Error())
  await render(<FotosIniciales {...props} />)
  await pulsar("Reintentar carga")
  expect(await screen.findByText("2 de 6 poses guardadas")).toBeTruthy()
  expect(props.api.fotosDeValoracion).toHaveBeenCalledWith(clienteId, valoracionId)
  expect(props.api.acceso).not.toHaveBeenCalled()
  await pulsar("Frontal relajado, guardada")
  expect(props.api.acceso).toHaveBeenCalledWith(
    frontal.id,
    expect.objectContaining({ aborted: false }),
  )
  await pulsar("Cerrar foto")
  await pulsar("Perfil · extensión de tríceps")
  expect(screen.getByText("Perfil derecho")).toBeTruthy()
})

it("reintenta la misma operación tras perder la confirmación y mantiene el bloqueo hasta guardar", async () => {
  const props = visita()
  props.api.confirmar.mockRejectedValueOnce(new Error())
  await render(<FotosIniciales {...props} />)
  await pulsar(/Elegir foto de Frontal relajado/)
  expect(obtenerFoto).toHaveBeenCalledWith("galeria")
  await pulsar("Guardar foto")
  await screen.findByText("Reintentar envío")
  expect(props.alBloquear).toHaveBeenLastCalledWith(true)
  expect(liberarFoto).not.toHaveBeenCalled()
  await pulsar("Reintentar envío")
  await waitFor(() => expect(props.alContar).toHaveBeenLastCalledWith(1))
  const [a, b] = props.api.solicitarSubida.mock.calls
  expect(a).toEqual(b)
  expect(props.nuevoId).toHaveBeenCalledTimes(1)
  expect(liberarFoto).toHaveBeenCalledWith(foto.uri)
})

it("ofrece ajustes cuando se bloquea la cámara, permite repetir y descartar sin enviar", async () => {
  jest
    .mocked(obtenerFoto)
    .mockResolvedValueOnce({ tipo: "sinPermiso", mensaje: "Cámara bloqueada", ajustes: true })
  const props = visita()
  await render(<FotosIniciales {...props} />)
  await pulsar(/Hacer foto de Frontal relajado/)
  expect(await screen.findByText("Abrir ajustes")).toBeTruthy()
  await pulsar(/Elegir foto de Frontal relajado/)
  await pulsar("Repetir")
  expect(obtenerFoto).toHaveBeenLastCalledWith("galeria")
  await pulsar("Descartar foto")
  expect(liberarFoto).toHaveBeenCalledTimes(2)
  expect(props.api.solicitarSubida).not.toHaveBeenCalled()
  expect(props.alBloquear).toHaveBeenLastCalledWith(false)
})

it("relee la visita al descartar una copia tras una confirmación perdida", async () => {
  const props = visita()
  props.api.confirmar.mockRejectedValueOnce(new Error())
  await render(<FotosIniciales {...props} />)
  await pulsar(/Hacer foto de Frontal relajado/)
  await pulsar("Guardar foto")
  props.api.fotosDeValoracion.mockResolvedValueOnce({ fotos: [frontal] })
  await pulsar("Descartar foto")
  await waitFor(() => expect(props.alContar).toHaveBeenLastCalledWith(1))
  expect(props.api.borrar).not.toHaveBeenCalled()
  expect(liberarFoto).toHaveBeenCalledWith(foto.uri)
})

it("al salir interrumpe el envío y libera la copia aunque la confirmación tarde", async () => {
  let confirmar!: (r: MedioFoto) => void
  const props = visita()
  props.api.confirmar.mockReturnValueOnce(
    new Promise((r) => {
      confirmar = r
    }),
  )
  const vista = await render(<FotosIniciales {...props} />)
  await pulsar(/Hacer foto de Frontal relajado/)
  await pulsar("Guardar foto")
  await screen.findByText("Confirmando foto…")
  expect(props.alBloquear).toHaveBeenLastCalledWith(true)
  await vista.unmount()
  await act(async () => confirmar(frontal))
  expect(props.alContar).toHaveBeenLastCalledWith(0)
  expect(liberarFoto).toHaveBeenCalledWith(foto.uri)
})

it("libera incluso una copia que llega después de salir", async () => {
  let resolver!: (r: ObtencionFoto) => void
  jest.mocked(obtenerFoto).mockReturnValueOnce(
    new Promise((r) => {
      resolver = r
    }),
  )
  const props = visita()
  const vista = await render(<FotosIniciales {...props} />)
  await pulsar(/Hacer foto de Frontal relajado/)
  expect(props.alBloquear).toHaveBeenLastCalledWith(true)
  await vista.unmount()
  await act(async () => resolver({ tipo: "lista", foto }))
  expect(liberarFoto).toHaveBeenCalledWith(foto.uri)
  expect(props.api.solicitarSubida).not.toHaveBeenCalled()
})
