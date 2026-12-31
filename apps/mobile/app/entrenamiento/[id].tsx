import { useLocalSearchParams, useRouter } from "expo-router"
import { Text } from "react-native"
import { PantallaDeFormulario } from "../../src/componentes/formulario"
import { useEntrenamiento } from "../../src/entrenamiento/use-entrenamiento"
import { RegistroCliente } from "../../src/entrenamiento/registro-cliente"
import { DetalleEntrenador } from "../../src/entrenamiento-entrenador/detalle"
import { useSesion } from "../../src/sesion"
import { useTema } from "../../src/tema"

export default function DetalleEntrenamiento(): React.JSX.Element {
  const { tema } = useTema()
  const { id, nombre, marca, prescrito } = useLocalSearchParams<{
    id: string
    nombre?: string
    marca?: string
    prescrito?: string
  }>()
  const { estado } = useSesion()
  const api = useEntrenamiento()
  const router = useRouter()
  const esEntrenador = estado.fase === "dentro" && estado.usuario.rol === "entrenador"
  const volver = (): void =>
    router.canGoBack()
      ? router.back()
      : router.replace(esEntrenador ? "/cartera" : "/entrenamiento")
  if ("usuario" in estado && estado.usuario.rol === "cliente")
    return (
      <RegistroCliente
        vistaInicial="guiada"
        cuenta={estado.usuario.id}
        id={id}
        api={api}
        salir={volver}
        listo={() => router.dismissTo("/")}
      />
    )
  if (esEntrenador)
    return (
      <DetalleEntrenador
        id={id}
        api={api}
        marca={typeof marca === "string" ? marca : undefined}
        prescrito={typeof prescrito === "string" ? prescrito : undefined}
        nombreCliente={typeof nombre === "string" ? nombre : undefined}
        salir={volver}
      />
    )
  return (
    <PantallaDeFormulario sinTarjeta>
      <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>
        Inicia sesión para abrir el entrenamiento.
      </Text>
    </PantallaDeFormulario>
  )
}
