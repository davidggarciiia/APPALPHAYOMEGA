import { useLocalSearchParams, useRouter } from "expo-router"
import { AvisoDeError } from "../../src/componentes/formulario"
import { EstadoAsignados } from "../../src/nutricion/accesos-cliente"
import { rutaFicha } from "../../src/nutricion/asignados"
import { ListaClientes } from "../../src/nutricion/lista-clientes"
import { useAsignados } from "../../src/nutricion/use-asignados"

export default function MisClientes(): React.JSX.Element {
  const { cuenta, clientes, falta, actualizar } = useAsignados()
  const { estado } = useLocalSearchParams<{ estado?: string }>()
  const filtro = estado === "pendiente" || estado === "activo" ? estado : "todos"
  const router = useRouter()
  if (!cuenta)
    return (
      <AvisoDeError mensaje="Solo los nutricionistas pueden consultar sus clientes asignados." />
    )
  return (
    <ListaClientes
      key={JSON.stringify([cuenta, filtro])}
      estadoInicial={filtro}
      clientes={clientes ?? []}
      aviso={!clientes && <EstadoAsignados falta={falta} actualizar={actualizar} />}
      actualizar={actualizar}
      abrir={(cliente) => router.push(rutaFicha(cliente))}
      abrirSeccion={(cliente, seccion) => router.push(rutaFicha(cliente, seccion))}
    />
  )
}
