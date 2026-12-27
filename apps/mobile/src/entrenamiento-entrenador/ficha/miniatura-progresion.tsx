import { memo } from "react"
import { Image, type ImageSourcePropType, StyleSheet, Text, View } from "react-native"
import { fotoDeMaterial } from "../../catalogo-ejercicios/fotos-material"
import { imagenDeEjercicio } from "../../entrenamiento/sesion/imagenes-ejercicio"
import { crearEstilos } from "../../tema"

export function fotoDeProgresion(nombre: string): ImageSourcePropType | undefined {
  return imagenDeEjercicio(nombre, true) ?? fotoDeMaterial(nombre, true)
}

export const MiniaturaProgresion = memo(function MiniaturaProgresion({
  nombre,
  foto,
}: {
  nombre: string
  foto?: ImageSourcePropType
}) {
  const s = useEstilos()
  return (
    <View style={s.miniatura} aria-hidden>
      {foto ? (
        <Image
          source={foto}
          style={s.imagen}
          accessible={false}
          resizeMode="cover"
          fadeDuration={0}
        />
      ) : (
        <Text style={s.inicial}>{nombre.trim().slice(0, 1).toLocaleUpperCase("es")}</Text>
      )}
    </View>
  )
})

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    miniatura: {
      width: 48,
      height: 50,
      backgroundColor: tema.superficieAlta,
      borderRadius: 9,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 3,
    },
    imagen: { width: "100%", height: "100%" },
    inicial: { color: tema.textoTenue, fontFamily: tema.fuenteBoton, fontSize: 18 },
  }),
)
