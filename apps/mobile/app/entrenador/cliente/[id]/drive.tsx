import { useLocalSearchParams } from "expo-router"
import { Text } from "react-native"
import { ExpedientePrivado } from "../../../../src/cartera/expediente-drive"
import { PantallaDeFormulario } from "../../../../src/componentes/formulario"
import { useSesion } from "../../../../src/sesion"
import { useTema } from "../../../../src/tema"

export default function DriveCliente(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { estado, pedir } = useSesion()
  const { tema } = useTema()
  return (
    <PantallaDeFormulario sinTarjeta>
      {estado.fase === "dentro" && estado.usuario.rol === "entrenador" && typeof id === "string" ? (
        <ExpedientePrivado key={id} origen={{ cliente: id }} pedir={pedir} />
      ) : (
        <Text style={{ color: tema.texto }}>Esta pantalla requiere una cuenta de entrenador.</Text>
      )}
    </PantallaDeFormulario>
  )
}
