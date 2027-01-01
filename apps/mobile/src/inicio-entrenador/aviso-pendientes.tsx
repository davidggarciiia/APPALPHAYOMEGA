import { useCallback, useState, type ComponentProps } from "react"
import { AppState, StyleSheet, Text, View } from "react-native"
import { useFocusEffect, type Href } from "expo-router"

import { Aparicion } from "../componentes/aparicion"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { habiaPendientes, recordarPendientes } from "./memoria-pendientes"

export type PropiedadesAviso = {
  pedir: PeticionAutenticada
  abrir: (ruta: Href) => void
  /** Cambia cuando se actualiza el Inicio a mano. */
  intento: number
  /** No se pinta todavía: el Inicio espera a tenerlo todo para enseñarlo de una vez. */
  oculto?: boolean
  /** Ha llegado la respuesta, aunque sea un fallo. */
  alSaber?: (aviso: string) => void
}

/**
 * Aviso del Inicio. Va por su cuenta: el resto de la pantalla no lo espera. Si falla o no hay
 * nada pendiente no ocupa sitio. Mientras llega la respuesta guarda el hueco solo si la última
 * vez había algo, para que al aparecer no empuje lo que ya se está leyendo.
 */
export function AvisoDePendientes({
  pedir,
  abrir,
  intento,
  oculto = false,
  alSaber,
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
  const [hueco, reservar] = useState(() => habiaPendientes(icono) === true)
  const [lectura, guardar] = useState<{ pedir: PeticionAutenticada; cuantos: number } | null>(null)
  useFocusEffect(
    useCallback(() => {
      let consulta: AbortController | undefined
      const cargar = (): void => {
        consulta?.abort()
        const actual = (consulta = new AbortController())
        contar(pedir, actual.signal)
          .then((cuantos) => {
            if (actual.signal.aborted) return
            guardar({ pedir, cuantos })
            recordarPendientes(icono, cuantos > 0)
            alSaber?.(icono)
          })
          .catch(() => {
            if (actual.signal.aborted) return
            reservar(false)
            alSaber?.(icono)
          })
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
    }, [pedir, intento, contar, icono, alSaber]),
  )
  const cuantos = lectura?.pedir === pedir ? lectura.cuantos : 0
  if (oculto) return null
  if (!lectura && hueco) return <View aria-hidden style={[s.fila, s.hueco]} />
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
    hueco: { borderColor: "transparent", backgroundColor: tema.superficie },
    texto: { ...tipo.fila, flex: 1, minWidth: 0, color: tema.texto },
  }),
)
