import * as SecureStore from "expo-secure-store"
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import { useTema, ContextoTema, claro, oscuro } from "../tema"

const CLAVE = "alphaomega.apariencia"
const Cambiar = createContext<() => void>(() => undefined)

async function leer() {
  if (Platform.OS === "web") return globalThis.localStorage?.getItem(CLAVE)
  return SecureStore.getItemAsync(CLAVE)
}
async function guardar(valor: string) {
  if (Platform.OS === "web") globalThis.localStorage?.setItem(CLAVE, valor)
  else await SecureStore.setItemAsync(CLAVE, valor)
}

export function Apariencia({ children }: { children: ReactNode }): React.JSX.Element {
  const [luz, setLuz] = useState(false)
  const elegido = useRef(false)
  const pendiente = useRef(Promise.resolve())
  useEffect(() => {
    let vigente = true
    void leer()
      .then((valor) => {
        if (vigente && !elegido.current && valor === "claro") setLuz(true)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [])
  const alternar = () => {
    elegido.current = true
    setLuz(!luz)
    pendiente.current = pendiente.current
      .then(() => guardar(luz ? "oscuro" : "claro"))
      .catch(() => undefined)
  }
  return (
    <ContextoTema.Provider value={luz ? claro : oscuro}>
      <Cambiar.Provider value={alternar}>{children}</Cambiar.Provider>
    </ContextoTema.Provider>
  )
}

export function CambiarApariencia({
  compacto = false,
  integrada = false,
}: {
  compacto?: boolean
  integrada?: boolean
}): React.JSX.Element {
  const { tema, claro: luz } = useTema()
  const cambiar = useContext(Cambiar)
  const accion = luz ? "Usar modo oscuro" : "Usar modo claro"
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={compacto || Platform.OS !== "web" ? accion : undefined}
      aria-description={accion}
      onPress={cambiar}
      style={({ pressed }) => [
        s.fila,
        compacto ? s.circulo : integrada ? s.integrada : s.tarjeta,
        {
          backgroundColor: pressed ? tema.superficieAlta : tema.superficie,
          borderColor: tema.borde,
        },
      ]}
    >
      <View aria-hidden>
        <Svg
          width={21}
          height={21}
          viewBox="0 0 24 24"
          fill="none"
          stroke={tema.texto}
          strokeWidth={1.7}
          strokeLinecap="round"
        >
          {luz ? (
            <Path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z" />
          ) : (
            <>
              <Circle cx="12" cy="12" r="4.3" />
              <Path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
            </>
          )}
        </Svg>
      </View>
      {!compacto && (
        <>
          <Text style={{ flex: 1, fontFamily: tema.fuenteSemi, color: tema.texto, fontSize: 16 }}>
            Apariencia
          </Text>
          <Text style={{ fontFamily: tema.fuenteTexto, color: tema.acento, fontSize: 15 }}>
            {luz ? "Claro" : "Oscuro"}
          </Text>
        </>
      )}
    </Pressable>
  )
}
const s = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  circulo: { width: 44, height: 44, borderRadius: 22, borderWidth: 1 },
  tarjeta: { padding: 20, borderRadius: 20 },
  integrada: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
})
