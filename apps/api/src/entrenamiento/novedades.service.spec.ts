import { InternalServerErrorException, NotFoundException } from "@nestjs/common"
import { jest } from "@jest/globals"
import type { PrismaService } from "../prisma/prisma.service.js"
import type { SesionesService } from "./sesiones.service.js"
import { NovedadesService } from "./novedades.service.js"

const id = "00000000-0000-4000-8000-000000000001"
const clienteId = "00000000-0000-4000-8000-000000000002"
const sesionId = "00000000-0000-4000-8000-000000000003"
const autorId = "00000000-0000-4000-8000-000000000004"

const lector = { sub: clienteId, rol: "cliente", sid: "sesion" } as const
const pagina = { limite: 10, desplazamiento: 0 }
function entorno(
  nombre: string,
  apellidos: string | null,
  version = 1,
  sesionNombre: unknown = "Fuerza",
) {
  const consulta = jest.fn(async (_sql: { text: string; values: unknown[] }) => [
    {
      id,
      clienteId,
      sesionId,
      tipo: "entrenamiento_enviado",
      autorId,
      nombre,
      apellidos,
      rol: "cliente",
      version,
      sesionNombre,
      creadaEn: new Date("2026-10-29T10:00:00Z"),
      leidaEn: null,
      total: 11,
      sinLeer: 4,
    },
  ])
  return {
    servicio: new NovedadesService(
      { $queryRaw: consulta } as unknown as PrismaService,
      { comprobarAcceso: () => undefined } as unknown as SesionesService,
    ),
    consulta,
  }
}

describe("NovedadesService.listar", () => {
  it("consulta los dos totales y el título de la página en una sola lectura sin documentos completos", async () => {
    const { servicio, consulta } = entorno("Lara", null)
    const listado = await servicio.listar(lector, clienteId, pagina)
    expect(listado).toMatchObject({
      total: 11,
      sinLeer: 4,
      novedades: [{ sesionNombre: "Fuerza" }],
    })
    expect(consulta).toHaveBeenCalledTimes(1)
    const sql = consulta.mock.calls[0]![0]
    expect(sql.text).toContain("n.tipo <> 'sesion_revisada'")
    expect(sql.text).toContain("s.prescripcion -> 'nombre'")
    expect(sql.text).not.toMatch(/s\.\*|borrador|resultado/i)
    expect(sql.text).not.toContain(clienteId)
    expect(sql.values).toContain(clienteId)
  })

  it("distingue un cliente inexistente de una página vacía", async () => {
    const { servicio, consulta } = entorno("Lara", null)
    consulta.mockResolvedValueOnce([])
    await expect(servicio.listar(lector, clienteId, pagina)).rejects.toThrow(NotFoundException)
  })

  it.each([
    [2, "Fuerza"],
    [1, 42],
    [1, null],
    [1, "   "],
  ] as const)("rechaza una versión o un título ilegibles (%s, %s)", async (version, titulo) => {
    const { servicio } = entorno("Lara", null, version, titulo)
    await expect(servicio.listar(lector, clienteId, pagina)).rejects.toThrow(
      InternalServerErrorException,
    )
  })

  it.each<[string, string | null, string]>([
    ["Lara", "García Pérez", "Lara García Pérez"],
    ["Lara García Pérez", null, "Lara García Pérez"],
    ["Lara", null, "Lara"],
    ["n".repeat(80), "a".repeat(120), `${"n".repeat(59)}…${"a".repeat(60)}`],
  ])(
    "identifica al autor con el nombre y apellidos disponibles (%s)",
    async (nombre, apellidos, esperado) => {
      const { servicio, consulta } = entorno(nombre, apellidos)
      const listado = await servicio.listar(
        { sub: autorId, rol: "entrenador", sid: "sesion" },
        clienteId,
        { limite: 10, desplazamiento: 0 },
      )

      expect(listado.novedades[0]!.autor).toEqual({
        id: autorId,
        nombre: esperado,
        rol: "cliente",
      })
      expect(consulta.mock.calls[0]![0].text).toContain("a.apellidos")
    },
  )
})
