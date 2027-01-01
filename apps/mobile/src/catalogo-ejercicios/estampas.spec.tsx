import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { Platform, Text } from "react-native"
import { imagenDeEjercicio } from "../entrenamiento/sesion/imagenes-ejercicio"
import { claveDeEstampa, estampasDe } from "./estampas"
import { ImagenDeEjercicio } from "./imagen-ejercicio"
import { MiniaturaEjercicio } from "./miniatura-ejercicio"
import { ESTAMPAS } from "./indice-estampas"

const carpeta = join(__dirname, "../../public/ejercicios")
const anterior = process.env.EXPO_PUBLIC_WEB_URL
beforeEach(() => {
  process.env.EXPO_PUBLIC_WEB_URL = "https://web.test/"
})
afterEach(() => {
  process.env.EXPO_PUBLIC_WEB_URL = anterior
  jest.restoreAllMocks()
})

it("cada ejercicio del catálogo tiene sus dos imágenes publicadas", () => {
  const claves = ESTAMPAS.split(" ").sort()
  expect(claves).toHaveLength(1383)
  for (const tamano of ["mini", "grande"])
    expect(readdirSync(join(carpeta, tamano)).sort()).toEqual(claves.map((c) => c + ".webp"))
})

it.each([
  "Dominadas",
  "Escaladora (variante)",
  "Tijeras",
  "Remo alto en polea (de rodillas)",
  "Elevaciones frontales y laterales con banda elástica",
])("«%s» usa la suya", (nombre) => {
  expect(existsSync(join(carpeta, "grande", claveDeEstampa(nombre) + ".webp"))).toBe(true)
  expect(claveDeEstampa(`  ${nombre.toUpperCase()} `)).toBe(claveDeEstampa(nombre))
})

it("en Android la pequeña va dentro de la app y la grande se baja", () => {
  const clave = claveDeEstampa("Tijeras")
  const dentro = { uri: `asset:/ejercicios/${clave}.webp` }
  Platform.OS = "android"
  expect(estampasDe("Tijeras", true)).toEqual([
    dentro,
    { uri: `https://web.test/ejercicios/mini/${clave}.webp` },
  ])
  expect(estampasDe("Tijeras", false)).toEqual([
    { uri: `https://web.test/ejercicios/grande/${clave}.webp` },
    dentro,
  ])
  Platform.OS = "web"
  expect(estampasDe("Tijeras", true)).toEqual([{ uri: `/ejercicios/mini/${clave}.webp` }])
  Platform.OS = "ios"
})

it("un ejercicio del entrenador no toma prestada la imagen de otro", () => {
  expect(imagenDeEjercicio("Curl con barra de mi gimnasio")).toBeUndefined()
  expect(imagenDeEjercicio("Extensión en polea rara", true)).toBeUndefined()
})

it.each([
  ["Sentadilla con peso corporal", "Sentadilla en cuclillas (potty squat)"],
  ["Puente de glúteos con minibanda", "Elevación de cadera con banda elástica"],
])(
  "«%s» admite el nombre equivalente completo, sin extenderlo a otras variantes",
  (nombre, equivalente) => {
    for (const mini of [true, false]) {
      const imagen = estampasDe(equivalente, mini)
      expect(imagen.length).toBeGreaterThan(0)
      expect(estampasDe(nombre, mini)).toEqual(imagen)
      expect(estampasDe(nombre + " con otra postura", mini)).toEqual([])
    }
  },
)

it("incluye las dos imágenes de cada demostración nueva, sin depender de la red", () => {
  const ruta = join(__dirname, "../../../../tools/publicar/movimientos.json")
  const movimientos = JSON.parse(readFileSync(ruta, "utf8")) as { nombre: string }[]
  expect(movimientos).toHaveLength(16)
  delete process.env.EXPO_PUBLIC_WEB_URL
  for (const { nombre } of movimientos) {
    for (const mini of [true, false]) {
      const fuentes = estampasDe(nombre, mini)
      expect(fuentes).toHaveLength(1)
      expect(fuentes[0]).toBeDefined()
      expect(estampasDe("  " + nombre.toUpperCase(), mini)).toEqual(fuentes)
      expect(estampasDe(nombre + " modificado", mini)).toEqual([])
    }
  }
  expect(estampasDe("Movilidad de cadera", true)).toEqual([])
  expect(estampasDe("Movilidad de cadera", false)).toEqual([])
})

it("la imagen ocupa la miniatura aunque el recurso incluya otras dimensiones", async () => {
  await render(<ImagenDeEjercicio imagenes={[{ uri: "imagen.webp", width: 128, height: 128 }]} />)
  expect(screen.getByTestId("imagen-ejercicio")).toHaveStyle({ width: "100%", height: "100%" })
})

it("si una imagen falla prueba la siguiente y acaba en el respaldo", async () => {
  const imagenes = [{ uri: "a" }, { uri: "b" }]
  await render(<ImagenDeEjercicio imagenes={imagenes} respaldo={<Text>respaldo</Text>} />)
  for (const source of imagenes) {
    expect(screen.getByTestId("imagen-ejercicio")).toHaveProp("source", source)
    await fireEvent(screen.getByTestId("imagen-ejercicio"), "error")
  }
  expect(screen.getByText("respaldo")).toBeOnTheScreen()
})

it("sin imagen, material ni zona ofrece una ficha local decorativa", async () => {
  await render(<MiniaturaEjercicio nombre="Movimiento de prueba" compacta />)
  expect(screen.queryByTestId("imagen-ejercicio", { includeHiddenElements: true })).toBeNull()
  expect(screen.queryByTestId("miniatura-instrucciones")).toBeNull()
  expect(
    screen.getByTestId("miniatura-instrucciones", { includeHiddenElements: true }),
  ).toBeOnTheScreen()
})

it("la miniatura muestra la ficha si se agotan las fuentes de la imagen", async () => {
  await render(<MiniaturaEjercicio nombre="Tijeras" />)
  const ocultas = { includeHiddenElements: true }
  expect(screen.queryByTestId("miniatura-instrucciones", ocultas)).toBeNull()
  for (const fuente of imagenDeEjercicio("Tijeras", true)!) {
    expect(screen.getByTestId("imagen-ejercicio", ocultas)).toHaveProp("source", fuente)
    await fireEvent(screen.getByTestId("imagen-ejercicio", ocultas), "error")
  }
  expect(screen.getByTestId("miniatura-instrucciones", ocultas)).toBeOnTheScreen()
})
