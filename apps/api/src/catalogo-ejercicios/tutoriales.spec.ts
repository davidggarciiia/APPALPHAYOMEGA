import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { VideoEjercicioSchema } from "@alpha-omega/shared"
import { tutorialDe } from "./tutoriales.js"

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
