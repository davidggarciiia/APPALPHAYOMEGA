import { AvisoDePendientes, type PropiedadesAviso } from "../inicio-entrenador/aviso-pendientes"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearApiSolicitudes } from "./api"

const contar = async (pedir: PeticionAutenticada, signal: AbortSignal): Promise<number> =>
  (await crearApiSolicitudes(pedir).pendientes(signal)).total

export function EntrenosPorConfirmar(props: PropiedadesAviso): React.JSX.Element {
  return (
    <AvisoDePendientes
      {...props}
      contar={contar}
      texto={(n) => (n === 1 ? "1 entreno por confirmar" : `${n} entrenos por confirmar`)}
      icono="plan"
      ruta="/reservas"
      pista="Abre la agenda con las solicitudes"
    />
  )
}
