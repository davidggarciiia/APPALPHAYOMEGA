import { useCallback, useState, type ComponentProps } from "react"
import { AppState, StyleSheet, Text } from "react-native"
import { useFocusEffect, type Href } from "expo-router"

import { Aparicion } from "../componentes/aparicion"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos, espacio, radio, useTema } from "../tema"

export type PropiedadesAviso = {
  pedir: PeticionAutenticada
  abrir: (ruta: Href) => void
  /** Cambia cuando se actualiza el Inicio a mano. */
  intento: number
}

/**
 * Aviso del Inicio. Va por su cuenta: mientras no haya respuesta, si falla o si no hay nada
 * pendiente no ocupa sitio, y el resto de la pantalla no lo espera.
 */
export function AvisoDePendientes({
  pedir,
  abrir,
  intento,
  contar,
  texto,
  icono,
  ruta,
  pista,
}: PropiedadesAviso & {
  /** Función fija, fuera del componente: si cambia, se vuelve a pedir. */
  contar: (pedir: PeticionAutenticada, signal: AbortSignal) => Promise<number>
  texto: (cuantos: number) => string
  icono: ComponentProps<typeof Icono>["nombre"]
  ruta: Href
  pista: string
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const [lectura, guardar] = useState<{ pedir: PeticionAutenticada; cuantos: number } | null>(null)
  useFocusEffect(
    useCallback(() => {
      let consulta: AbortController | undefined
      const cargar = (): void => {
        consulta?.abort()
        const actual = (consulta = new AbortController())
        contar(pedir, actual.signal)
          .then((cuantos) => {
            if (!actual.signal.aborted) guardar({ pedir, cuantos })
          })
          .catch(() => undefined)
      }
      cargar()
      const actividad = AppState.addEventListener("change", (fase) => {
        if (fase === "active") cargar()
      })
      return () => {
        consulta?.abort()
        actividad.remove()
      }
      // `intento` no se lee: su cambio es la orden de volver a pedir.
    }, [pedir, intento, contar]),
  )
  const cuantos = lectura?.pedir === pedir ? lectura.cuantos : 0
  if (!cuantos) return null
  return (
    <Aparicion>
      <Pulsable style={s.fila} accessibilityHint={pista} onPress={() => abrir(ruta)}>
        <Icono nombre={icono} color={tema.acento} tamano={22} />
        <Text style={s.texto}>{texto(cuantos)}</Text>
        <Icono nombre="adelante" color={tema.acento} tamano={20} />
      </Pulsable>
    </Aparicion>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      minHeight: 52,
      marginBottom: espacio[4],
      paddingHorizontal: espacio[16],
      borderRadius: radio.tarjetaInterna,
      borderWidth: 1,
      borderColor: tema.bordeDestacado,
      backgroundColor: tema.acentoSuave,
    },
    texto: { ...tipo.fila, flex: 1, minWidth: 0, color: tema.texto },
  }),
)
