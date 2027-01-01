import { AvisoDePendientes, type PropiedadesAviso } from "../inicio-entrenador/aviso-pendientes"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearApiLeads } from "./api"

const contar = async (pedir: PeticionAutenticada, signal: AbortSignal): Promise<number> =>
  (await crearApiLeads(pedir).listar({ estado: "nuevo" }, signal)).recuento.nuevo

export function LeadsNuevos(props: PropiedadesAviso): React.JSX.Element {
  return (
    <AvisoDePendientes
      {...props}
      contar={contar}
      texto={(n) => (n === 1 ? "1 lead nuevo" : `${n} leads nuevos`)}
      icono="leads"
      ruta="/leads"
      pista="Abre los leads"
    />
  )
}
