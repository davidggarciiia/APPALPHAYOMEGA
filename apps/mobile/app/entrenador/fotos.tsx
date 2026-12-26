import { useRouter } from "expo-router"
import { Text } from "react-native"
import { PantallaDeFormulario } from "../../src/componentes/formulario"
import { BandejaFotosEntrenador } from "../../src/inicio-entrenador/bandeja-fotos"
import { useSesion } from "../../src/sesion"
import { useTema } from "../../src/tema"

export default function FotosEntrenador(): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const router = useRouter()
  const { tema, tipo } = useTema()
  return (
    <PantallaDeFormulario sinTarjeta>
      {estado.fase === "dentro" && estado.usuario.rol === "entrenador" ? (
        <BandejaFotosEntrenador
          key={estado.usuario.id}
          pedir={pedir}
          abrir={(ruta) => router.push(ruta)}
          volver={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        />
      ) : (
        <Text style={[tipo.cuerpo, { color: tema.texto }]}>
          Esta pantalla requiere una cuenta de entrenador.
        </Text>
      )}
    </PantallaDeFormulario>
  )
}
