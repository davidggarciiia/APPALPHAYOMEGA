import { ErrorDePermiso } from "../lib/http"
import { cargarHistorial, vistaPrevia } from "./historial"
import type { BuzonCliente } from "./cargar"

const fecha = "2026-10-25T10:00:00Z"
const novedad = {
  clienteId: "cliente",
  id: "aviso",
  sesionId: "s",
  tipo: "comentario",
  creadaEn: fecha,
  leidaEn: null,
  autor: { id: "cliente", nombre: "Ana", rol: "cliente" },
  sesionNombre: "Fuerza",
} as const
const foto = {
  clienteId: "cliente",
  id: "foto",
  tipo: "fotosRecibidas",
  autor: { id: "cliente", nombre: "Ana" },
  destino: { tipo: "solicitud", solicitudId: "foto" },
  vigente: true,
  creadoEn: "2026-10-25T11:00:00Z",
  leidoEn: null,
} as const
const cliente: BuzonCliente = {
  id: "cliente",
  nombre: "Ana",
  entrenamiento: { novedades: [novedad], total: 2, sinLeer: 2 },
  seguimiento: { avisos: [foto], total: 2, sinLeer: 1 },
}

it("destaca lo pendiente antes que lo leído aunque la foto sea más reciente", () => {
  expect(vistaPrevia(cliente)).toMatchObject({ canal: "seguimiento", aviso: foto })
  expect(
    vistaPrevia({
      ...cliente,
      seguimiento: { ...cliente.seguimiento, avisos: [{ ...foto, leidoEn: fecha }] },
    }),
  ).toMatchObject({ canal: "entrenamiento", aviso: novedad })
  expect(
    vistaPrevia({
      ...cliente,
      seguimiento: { ...cliente.seguimiento, avisos: [{ ...foto, vigente: false }] },
    }),
  ).toMatchObject({ canal: "entrenamiento" })
})
it("una revisión histórica no sustituye al último aviso", () => {
  expect(
    vistaPrevia({
      ...cliente,
      entrenamiento: {
        ...cliente.entrenamiento,
        novedades: [{ ...novedad, tipo: "sesion_revisada" }, novedad],
      },
      seguimiento: { avisos: [], sinLeer: 0 },
    }),
  ).toMatchObject({ aviso: novedad })
})
it("al desplegar pide solo los canales que faltan, siempre con la señal de salida", async () => {
  const signal = new AbortController().signal
  const api = { novedades: jest.fn().mockResolvedValue(cliente.entrenamiento) }
  const seguimiento = { avisos: jest.fn().mockResolvedValue(cliente.seguimiento) }
  const lleno = { ...cliente, seguimiento: { ...cliente.seguimiento, total: 1 } }
  const detalle = await cargarHistorial(lleno, api, seguimiento, signal)
  expect(api.novedades).toHaveBeenCalledWith("cliente", 0, signal)
  expect(seguimiento.avisos).not.toHaveBeenCalled()
  expect(detalle.seguimiento).toBe(lleno.seguimiento)
  api.novedades.mockClear()
  const normal = { ...lleno, seguimiento: { avisos: [foto], sinLeer: 1 } }
  await cargarHistorial(normal, api, seguimiento, signal)
  expect(api.novedades).not.toHaveBeenCalled()
  expect(seguimiento.avisos).not.toHaveBeenCalled()
})
it("no mezcla personas si una respuesta de detalle es de otra cuenta", async () => {
  const api = { novedades: jest.fn().mockResolvedValue(cliente.entrenamiento) }
  const seguimiento = {
    avisos: jest
      .fn()
      .mockResolvedValue({ ...cliente.seguimiento, avisos: [{ ...foto, clienteId: "otro" }] }),
  }
  await expect(
    cargarHistorial(cliente, api, seguimiento, new AbortController().signal),
  ).rejects.toThrow(ErrorDePermiso)
})
