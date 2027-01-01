import { useState, type ReactNode } from "react"
import { Image, StyleSheet } from "react-native"
import type { ImagenEjercicio } from "../entrenamiento/sesion/imagenes-ejercicio"

/** Un fallo de carga nunca deja el hueco vacío: prueba la siguiente y termina en el respaldo. */
export function ImagenDeEjercicio({
  imagenes,
  respaldo = null,
}: {
  imagenes: ImagenEjercicio
  respaldo?: ReactNode
}): React.JSX.Element {
  const [fallo, fallar] = useState({ imagenes, intento: 0 })
  const intento = fallo.imagenes === imagenes ? fallo.intento : 0
  const fuente = imagenes[intento]
  if (!fuente) return <>{respaldo}</>
  return (
    <Image
      key={intento}
      testID="imagen-ejercicio"
      source={fuente}
      fadeDuration={0}
      style={s.imagen}
      resizeMode="cover"
      accessible={false}
      onError={() => fallar({ imagenes, intento: intento + 1 })}
    />
  )
}

const s = StyleSheet.create({
  // Las imágenes incluidas en la app traen medidas propias que en web prevalecen sobre los bordes.
  imagen: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
})
