import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { VideoEjercicioSchema } from "@alpha-omega/shared"
import { tutorialDe } from "./tutoriales.js"

describe("demostraciones revisadas", () => {
  const anterior = process.env.TUTORIALES_DIR
  let carpeta: string
  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), "ao-movimientos-"))
    process.env.TUTORIALES_DIR = carpeta
    for (const tipo of ["guia", "movimiento"]) mkdirSync(join(carpeta, tipo))
  })
  afterEach(() => {
    if (anterior === undefined) delete process.env.TUTORIALES_DIR
    else process.env.TUTORIALES_DIR = anterior
    rmSync(carpeta, { recursive: true, force: true })
  })

  function guardar(nombre: string, tipo = "movimiento") {
    const clave = createHash("sha256").update(nombre.toLowerCase()).digest("hex").slice(0, 24)
    const base = join(carpeta, tipo, clave)
    writeFileSync(base + ".mp4", "vídeo")
    writeFileSync(base + ".jpg", "póster")
    return base
  }

  it.each([
    ["Sentadilla con peso corporal", "Sentadilla en cuclillas (potty squat)"],
    ["Puente de glúteos con minibanda", "Elevación de cadera con banda elástica"],
  ])("muestra la pareja de %s, sin heredar la guía anterior", async (nombre, origen) => {
    guardar(origen, "guia")
    const guiaAjena = await tutorialDe(origen)
    expect(await tutorialDe(nombre)).toBeNull()
    const base = guardar(origen)
    const prestado = await tutorialDe(nombre.toUpperCase().normalize("NFD"))
    expect(prestado).toMatchObject({
      video: base + ".mp4",
      poster: base + ".jpg",
      descriptor: { tipo: "movimiento" },
    })
    expect(prestado?.descriptor.versionGuia).toBeUndefined()
    expect(await tutorialDe(nombre, guiaAjena!.descriptor.version)).toBeNull()

    guardar(nombre, "guia")
    const conGuia = await tutorialDe(nombre)
    expect(conGuia?.descriptor.version).toBe(prestado?.descriptor.version)
    expect((await tutorialDe(nombre, conGuia!.descriptor.versionGuia))?.descriptor.tipo).toBe(
      "guia",
    )
    const propio = guardar(nombre)
    expect((await tutorialDe(nombre))?.video).toBe(propio + ".mp4")
    expect(await tutorialDe(nombre, prestado!.descriptor.version)).toEqual(prestado)
    writeFileSync(base + ".jpg", "")
    expect(await tutorialDe(nombre, prestado!.descriptor.version)).toBeNull()
    expect((await tutorialDe(nombre))?.video).toBe(propio + ".mp4")
  })

  it.each([
    ["Flexiones con rodillas apoyadas", "Flexiones de rodillas (hombre)"],
    ["Plancha dinámica", "Plancha power point"],
    ["Extensión de cuádriceps unilateral en máquina", "Extensión de cuádriceps en máquina"],
    ["Sentadilla con peso corporal y salto", "Sentadilla en cuclillas (potty squat)"],
    ["Puente de gluteos con minibanda", "Elevación de cadera con banda elástica"],
  ])(
    "no decide por semejanza ni por la versión de otro ejercicio al leer %s",
    async (nombre, origen) => {
      guardar(origen)
      expect(await tutorialDe(nombre)).toBeNull()
      expect(await tutorialDe(nombre, (await tutorialDe(origen))!.descriptor.version)).toBeNull()
    },
  )
})

it("normaliza el nombre, exige la pareja completa y prioriza el movimiento sobre la guía", async () => {
  const anterior = process.env.TUTORIALES_DIR
  const carpeta = mkdtempSync(join(tmpdir(), "ao-tutorial-"))
  process.env.TUTORIALES_DIR = carpeta
  try {
    const nombre = "  FLEXIÓN DE BÍCEPS  ".normalize("NFD")
    const clave = createHash("sha256").update("flexión de bíceps").digest("hex").slice(0, 24)
    for (const tipo of ["guia", "movimiento"]) {
      mkdirSync(join(carpeta, tipo))
      writeFileSync(join(carpeta, tipo, clave + ".mp4"), "vídeo")
    }
    expect(await tutorialDe(nombre)).toBeNull()
    writeFileSync(join(carpeta, "guia", clave + ".jpg"), "póster")
    const guia = await tutorialDe(nombre)
    expect(VideoEjercicioSchema.parse(guia?.descriptor).tipo).toBe("guia")
    expect(await tutorialDe("Flexión de bíceps")).toEqual(guia)
    expect(await tutorialDe("Flexión de tríceps")).toBeNull()
    writeFileSync(join(carpeta, "movimiento", clave + ".jpg"), "")
    expect(await tutorialDe(nombre)).toEqual(guia)
    writeFileSync(join(carpeta, "movimiento", clave + ".jpg"), "póster")
    const movimiento = await tutorialDe(nombre)
    expect(movimiento?.descriptor.tipo).toBe("movimiento")
    expect(movimiento?.descriptor.versionGuia).toBe(guia?.descriptor.version)
    expect(VideoEjercicioSchema.parse(movimiento?.descriptor)).toEqual(movimiento?.descriptor)
    expect(await tutorialDe(nombre, guia!.descriptor.version)).toEqual(guia)
    expect((await tutorialDe(nombre, movimiento!.descriptor.version))?.video).toBe(
      movimiento!.video,
    )
    expect(await tutorialDe(nombre, "inexistente")).toBeNull()
    expect(movimiento?.descriptor.version).not.toBe(guia?.descriptor.version)
    writeFileSync(join(carpeta, "movimiento", clave + ".jpg"), "nuevo póster")
    expect((await tutorialDe(nombre))?.descriptor.version).not.toBe(movimiento?.descriptor.version)
    expect((await tutorialDe(nombre))?.descriptor.versionGuia).toBe(guia?.descriptor.version)
    expect(await tutorialDe(nombre, movimiento!.descriptor.version)).toBeNull()
  } finally {
    if (anterior === undefined) delete process.env.TUTORIALES_DIR
    else process.env.TUTORIALES_DIR = anterior
    rmSync(carpeta, { recursive: true, force: true })
  }
})
