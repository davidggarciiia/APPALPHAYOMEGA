import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { Platform, Text } from "react-native"
import { imagenDeEjercicio } from "../entrenamiento/sesion/imagenes-ejercicio"
import { claveDeEstampa, estampasDe } from "./estampas"
import { ImagenDeEjercicio } from "./imagen-ejercicio"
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

it("si una imagen falla prueba la siguiente y acaba en el respaldo", async () => {
  const imagenes = [{ uri: "a" }, { uri: "b" }]
  await render(<ImagenDeEjercicio imagenes={imagenes} respaldo={<Text>respaldo</Text>} />)
  for (const source of imagenes) {
    expect(screen.getByTestId("imagen-ejercicio")).toHaveProp("source", source)
    await fireEvent(screen.getByTestId("imagen-ejercicio"), "error")
  }
  expect(screen.getByText("respaldo")).toBeOnTheScreen()
})
