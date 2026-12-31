import { Tabs, useIsFocused } from "expo-router"
import type { ReactNode } from "react"
import { Platform, StyleSheet, View } from "react-native"

import { PestanaSubible } from "../../src/componentes/subir-pestana"
import { useSesion } from "../../src/sesion"

/** Solo se pintan las declaradas aquí: un archivo nuevo en esta carpeta tiene que añadirse. */
const PANTALLAS = [
  "index",
  "cartera",
  "rutinas/index",
  "catalogo/index",
  "entrenamiento/index",
  "nutricion/index",
  "progreso",
  "mis-clientes",
]

const sinBarra = (): null => null

/**
 * En la web las pestañas de detrás solo bajan de plano y, sin fondo propio, se verían
 * mezcladas con la activa. Se ocultan sin quitarles el sitio: así conservan la posición
 * y no repiten su entrada al volver.
 */
function EscenaWeb({ children }: { children: ReactNode }): React.JSX.Element {
  return <View style={[s.escena, !useIsFocused() && s.oculta]}>{children}</View>
}

/**
 * Las pestañas de cada perfil. Quedan montadas al cambiar de una a otra: conservan lo ya
 * cargado, los filtros y la posición, y solo se monta la que se visita. La barra visible la
 * pinta `Armazon`, que también decide qué pestañas tiene cada perfil.
 */
export default function Secciones(): React.JSX.Element {
  const { estado } = useSesion()
  // Con otra cuenta se empieza de cero: ninguna pestaña hereda datos de la anterior.
  const cuenta = "usuario" in estado ? `${estado.usuario.id}:${estado.usuario.rol}` : "fuera"
  return (
    <Tabs
      key={cuenta}
      tabBar={sinBarra}
      backBehavior="none"
      screenLayout={({ children, navigation }) => (
        <PestanaSubible activa={navigation.isFocused}>
          {Platform.OS === "web" ? <EscenaWeb>{children}</EscenaWeb> : children}
        </PestanaSubible>
      )}
      screenOptions={{
        headerShown: false,
        animation: "none",
        sceneStyle: { backgroundColor: "transparent" },
      }}
    >
      {PANTALLAS.map((nombre) => (
        <Tabs.Screen key={nombre} name={nombre} />
      ))}
    </Tabs>
  )
}

const s = StyleSheet.create({
  escena: { flex: 1 },
  // `visibility` solo existe en la web y además saca la pestaña del tabulador.
  oculta: { opacity: 0, ...({ visibility: "hidden" } as object) },
})
