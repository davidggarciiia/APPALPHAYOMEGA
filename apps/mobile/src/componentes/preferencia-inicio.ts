import * as SecureStore from "expo-secure-store"
import { useEffect, useState } from "react"
import { Platform } from "react-native"

export type ModoInicio = "completo" | "rapido"
const CLAVE = "alphaomega.inicio"

async function leerModoInicio(): Promise<ModoInicio> {
  const valor =
    Platform.OS === "web"
      ? globalThis.localStorage?.getItem(CLAVE)
      : await SecureStore.getItemAsync(CLAVE)
  return valor === "rapido" ? "rapido" : "completo"
}

export async function guardarModoInicio(modo: ModoInicio): Promise<void> {
  if (Platform.OS === "web") {
    if (!globalThis.localStorage) throw new Error("Almacenamiento no disponible")
    globalThis.localStorage.setItem(CLAVE, modo)
  } else await SecureStore.setItemAsync(CLAVE, modo)
}

/** Lectura única por apertura. Una respuesta tardía no debe arrancar un vídeo sobre la sesión. */
export function useModoInicial(): ModoInicio | null {
  const [modo, fijar] = useState<ModoInicio | null>(null)
  useEffect(() => {
    let pendiente = true
    const resolver = (valor: ModoInicio) => {
      if (!pendiente) return
      pendiente = false
      clearTimeout(limite)
      fijar(valor)
    }
    const limite = setTimeout(() => resolver("rapido"), 300)
    void leerModoInicio().then(resolver, () => resolver("completo"))
    return () => {
      pendiente = false
      clearTimeout(limite)
    }
  }, [])
  return modo
}
