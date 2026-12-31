import { useCallback, useState } from "react"
import { AppState, StyleSheet, Text } from "react-native"
import { useFocusEffect, type Href } from "expo-router"

import { Aparicion } from "../componentes/aparicion"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { crearApiLeads } from "./api"

/**
 * Aviso del Inicio. Va por su cuenta: mientras no haya respuesta, si falla o si no hay nadie
 * nuevo no ocupa sitio, y el resto de la pantalla no lo espera.
 */
export function LeadsNuevos({
  pedir,
  abrir,
  intento,
}: {
  pedir: PeticionAutenticada
  abrir: (ruta: Href) => void
  /** Cambia cuando se actualiza el Inicio a mano. */
  intento: number
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const [lectura, guardar] = useState<{ pedir: PeticionAutenticada; nuevos: number } | null>(null)
  useFocusEffect(
    useCallback(() => {
      let consulta: AbortController | undefined
      const cargar = (): void => {
        consulta?.abort()
        const actual = (consulta = new AbortController())
        crearApiLeads(pedir)
          .listar({ estado: "nuevo" }, actual.signal)
          .then(({ recuento }) => {
            if (!actual.signal.aborted) guardar({ pedir, nuevos: recuento.nuevo })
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
    }, [pedir, intento]),
  )
  const nuevos = lectura?.pedir === pedir ? lectura.nuevos : 0
  if (!nuevos) return null
  return (
    <Aparicion>
      <Pulsable style={s.fila} accessibilityHint="Abre los leads" onPress={() => abrir("/leads")}>
        <Icono nombre="leads" color={tema.acento} tamano={22} />
        <Text style={s.texto}>{nuevos === 1 ? "1 lead nuevo" : `${nuevos} leads nuevos`}</Text>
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
