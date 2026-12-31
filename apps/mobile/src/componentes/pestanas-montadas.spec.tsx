import { act, fireEvent, screen } from "@testing-library/react-native"
import { Stack, useFocusEffect, useRouter } from "expo-router"
import { renderRouter } from "expo-router/testing-library"
import { useCallback, useState } from "react"
import { Pressable, Text, View } from "react-native"

import Secciones from "../../app/(secciones)/_layout"
import { subirPestanaActiva, useSubirPestana } from "./subir-pestana"

let mockCuenta = "ana"
jest.mock("../sesion", () => ({
  useSesion: () => ({
    estado: { fase: "dentro", usuario: { id: mockCuenta, rol: "entrenador" } },
  }),
}))

const montajes: string[] = []
const visitas: string[] = []
const subidas: string[] = []

function Boton({ texto, pulsar }: { texto: string; pulsar: () => void }): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={texto} onPress={pulsar}>
      <Text>{texto}</Text>
    </Pressable>
  )
}

function pestana(nombre: string, otra: "/" | "/cartera") {
  return function Pestana(): React.JSX.Element {
    const router = useRouter()
    const [veces, setVeces] = useState(() => {
      montajes.push(nombre)
      return 0
    })
    useFocusEffect(
      useCallback(() => {
        visitas.push(nombre)
      }, []),
    )
    useSubirPestana(() => subidas.push(nombre))
    return (
      <View>
        <Text>{`${nombre}: ${veces}`}</Text>
        <Boton texto={`Sumar en ${nombre}`} pulsar={() => setVeces((n) => n + 1)} />
        <Boton texto={`Salir de ${nombre}`} pulsar={() => router.replace(otra)} />
        <Boton texto={`Ficha desde ${nombre}`} pulsar={() => router.push("/perfil")} />
      </View>
    )
  }
}

function Ficha(): React.JSX.Element {
  const router = useRouter()
  return <Boton texto="Ir a Clientes" pulsar={() => router.dismissTo("/cartera")} />
}

const pulsar = (nombre: string) => fireEvent.press(screen.getByRole("button", { name: nombre }))

async function abrir(): Promise<void> {
  await renderRouter({
    _layout: () => <Stack screenOptions={{ headerShown: false, animation: "none" }} />,
    "(secciones)/_layout": Secciones,
    "(secciones)/index": pestana("Inicio", "/cartera"),
    "(secciones)/cartera": pestana("Clientes", "/"),
    ...Object.fromEntries(
      [
        "rutinas/index",
        "catalogo/index",
        "entrenamiento/index",
        "nutricion/index",
        "progreso",
        "mis-clientes",
      ].map((ruta) => [`(secciones)/${ruta}`, () => null]),
    ),
    perfil: Ficha,
  })
}

beforeEach(() => {
  mockCuenta = "ana"
  montajes.length = 0
  visitas.length = 0
  subidas.length = 0
})

it("monta cada pestaña solo al visitarla y al volver conserva cómo estaba", async () => {
  await abrir()
  expect(montajes).toEqual(["Inicio"])
  await pulsar("Sumar en Inicio")
  await pulsar("Salir de Inicio")
  expect(await screen.findByText("Clientes: 0")).toBeOnTheScreen()
  await pulsar("Salir de Clientes")
  expect(await screen.findByText("Inicio: 1")).toBeOnTheScreen()
  expect(montajes).toEqual(["Inicio", "Clientes"])
  // Sigue siendo una visita nueva: los datos se renuevan aunque la pantalla no se desmonte.
  expect(visitas).toEqual(["Inicio", "Clientes", "Inicio"])
})

it("desde una ficha se vuelve a las pestañas de debajo, no a otras nuevas", async () => {
  await abrir()
  await pulsar("Salir de Inicio")
  await pulsar("Sumar en Clientes")
  await pulsar("Ficha desde Clientes")
  await pulsar("Ir a Clientes")
  expect(await screen.findByText("Clientes: 1")).toBeOnTheScreen()
  expect(montajes).toEqual(["Inicio", "Clientes"])
})

it("tocar la pestaña abierta sube solo esa", async () => {
  await abrir()
  await pulsar("Salir de Inicio")
  await act(async () => subirPestanaActiva())
  expect(subidas).toEqual(["Clientes"])
})
