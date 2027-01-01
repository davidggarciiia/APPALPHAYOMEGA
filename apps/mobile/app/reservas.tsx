import { useLocalSearchParams, useRouter } from "expo-router"
import { useMemo } from "react"
import { z } from "zod"
import { FechaAgendaSchema } from "@alpha-omega/shared"
import { AvisoDeError, BotonSecundario, PantallaDeFormulario } from "../src/componentes/formulario"
import { useSesion } from "../src/sesion"
import { crearApiReservas } from "../src/reservas/api"
import { PantallaReservas } from "../src/reservas/pantalla"
import { crearApiSolicitudes } from "../src/solicitudes/api"

export default function Reservas(): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const params = useLocalSearchParams()
  const router = useRouter()
  const api = useMemo(() => crearApiReservas(pedir), [pedir])
  const solicitudes = useMemo(() => crearApiSolicitudes(pedir), [pedir])
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/"))
  const usuario = estado.fase === "dentro" ? estado.usuario : null
  const entrenador = usuario?.rol === "entrenador"
  const id = z.uuid().safeParse(params.clienteId)
  const fecha = FechaAgendaSchema.safeParse(params.fecha)
  const reserva = z.uuid().safeParse(params.reservaId)
  if (
    !usuario ||
    (!entrenador && usuario.rol !== "cliente") ||
    (entrenador && params.clienteId !== undefined && !id.success)
  ) {
    return (
      <PantallaDeFormulario sinTarjeta>
        <AvisoDeError mensaje="Este enlace de citas no está disponible para esta cuenta." />
        <BotonSecundario texto="Volver" onPress={volver} />
      </PantallaDeFormulario>
    )
  }
  const clienteId = entrenador ? id.data : usuario.id
  return (
    <PantallaReservas
      key={[usuario.id, usuario.rol, clienteId, fecha.data, reserva.data].join(":")}
      api={api}
      solicitudes={solicitudes}
      entrenador={entrenador}
      clienteId={clienteId}
      fechaInicial={fecha.data}
      reservaId={reserva.data}
      volver={volver}
    />
  )
}
