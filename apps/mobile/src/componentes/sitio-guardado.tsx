import { useEffect, useState, type ReactNode } from "react"
import { StyleSheet, View } from "react-native"

import { recordado, recordar } from "../lib/recuerdos"
import { crearEstilos, radio } from "../tema"

/**
 * Le guarda el sitio a una tarjeta que llega más tarde que lo de debajo: el que ocupó la última vez
 * en este dispositivo. Sin esto, al llegar empuja lo que ya se está leyendo.
 */
export function SitioGuardado({
  nombre,
  cargando,
  children,
}: {
  nombre: string
  cargando: boolean
  /** Nulo si al final no hay nada que enseñar. */
  children: ReactNode
}): React.JSX.Element | null {
  const s = useEstilos()
  const apunte = `alto.${nombre}`
  const [previo] = useState(() => Number(recordado(apunte)) || 0)
  const vacio = !cargando && !children
  useEffect(() => {
    if (vacio) recordar(apunte, "0")
  }, [vacio, apunte])
  if (cargando)
    return previo > 0 ? <View aria-hidden style={[s.hueco, { height: previo }]} /> : null
  if (vacio) return null
  return (
    <View
      onLayout={({ nativeEvent }) =>
        recordar(apunte, String(Math.round(nativeEvent.layout.height)))
      }
    >
      {children}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    hueco: { borderRadius: radio.tarjetaInterna, backgroundColor: tema.superficie },
  }),
)
