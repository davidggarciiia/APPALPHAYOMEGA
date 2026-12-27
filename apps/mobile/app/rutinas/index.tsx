import { useRouter } from "expo-router"
import { useCatalogo } from "../../src/catalogo-ejercicios/use-catalogo"
import { PantallaDeFormulario } from "../../src/componentes/formulario"
import { ListadoDeRutinas } from "../../src/entrenamiento-entrenador/listado-rutinas"
import { useRutinas } from "../../src/entrenamiento-entrenador/api-rutinas"

export default function Rutinas(): React.JSX.Element {
  const api = useRutinas(),
    catalogo = useCatalogo(),
    router = useRouter()
  return (
    <PantallaDeFormulario sinTarjeta>
      <ListadoDeRutinas
        crear={() => router.push({ pathname: "/rutinas/[id]", params: { id: "nueva" } })}
        api={api}
        modo="editar"
        catalogo={catalogo}
        elegir={(r) => router.push({ pathname: "/rutinas/[id]", params: { id: r.id } })}
      />
    </PantallaDeFormulario>
  )
}
