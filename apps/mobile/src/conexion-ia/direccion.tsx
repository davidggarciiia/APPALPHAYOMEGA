import { useEffect, useRef, useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import { Aviso } from "../componentes/aviso"
import { BotonPrincipal } from "../componentes/botones"
import { crearEstilos, espacio, radio } from "../tema"
import { COPIA_DIRECTA, llevarseDireccion } from "./compartir-direccion"

const COPIADA_MS = 3000

/** Lo único que hay que llevarse a la IA. Se puede seleccionar a mano si no se deja copiar. */
export function Direccion({ direccion }: { direccion: string }): React.JSX.Element {
  const s = useEstilos()
  const [copiada, marcar] = useState(false)
  const [fallo, avisar] = useState(false)
  const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(reloj.current), [])

  const llevarse = async (): Promise<void> => {
    clearTimeout(reloj.current)
    avisar(false)
    try {
      await llevarseDireccion(direccion)
      if (!COPIA_DIRECTA) return
      marcar(true)
      reloj.current = setTimeout(() => marcar(false), COPIADA_MS)
    } catch {
      marcar(false)
      avisar(true)
    }
  }

  return (
    <View style={s.tarjeta}>
      <Text accessibilityRole="header" aria-level={2} style={s.titulo}>
        Tu dirección
      </Text>
      <Text selectable style={s.direccion}>
        {direccion}
      </Text>
      <BotonPrincipal
        texto={!COPIA_DIRECTA ? "Compartir dirección" : copiada ? "Copiada" : "Copiar dirección"}
        sinMargen
        onPress={() => void llevarse()}
      />
      <Text accessibilityLiveRegion="polite" style={s.detalle}>
        {copiada
          ? "Ya la tienes. Ahora pégala en tu IA."
          : COPIA_DIRECTA
            ? "Pégala en tu IA cuando te la pida."
            : "Envíatela al ordenador y pégala en tu IA cuando te la pida."}
      </Text>
      {fallo && (
        <Aviso
          tipo="error"
          mensaje="No se ha podido copiar. Selecciona la dirección y cópiala a mano."
          alCerrar={() => avisar(false)}
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      borderWidth: 1,
      borderColor: tema.bordeDestacado,
      // El borde completa los 16 del resto de tarjetas.
      padding: 15,
      gap: espacio[12],
    },
    titulo: { ...tipo.titulo, color: tema.texto },
    direccion: {
      ...tipo.cuerpo,
      fontFamily: tema.fuenteSemi,
      color: tema.texto,
      backgroundColor: tema.hundido,
      borderRadius: radio.campo,
      paddingVertical: espacio[12],
      paddingHorizontal: espacio[12],
    },
    detalle: { ...tipo.secundario, textAlign: "center" },
  }),
)
