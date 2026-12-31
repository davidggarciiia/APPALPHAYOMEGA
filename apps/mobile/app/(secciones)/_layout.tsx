import { Tabs } from "expo-router"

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
        <PestanaSubible activa={navigation.isFocused}>{children}</PestanaSubible>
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
