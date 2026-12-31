import type { Href } from "expo-router"
import { Text, View, StyleSheet } from "react-native"
import type { AvisoSeguimiento } from "@alpha-omega/shared"
import { NovedadesEntrenamiento } from "../entrenamiento/novedades"
import { useEntrenamiento } from "../entrenamiento/use-entrenamiento"
import { AvisosSeguimiento } from "../seguimiento/valoraciones-novedades"
import { useValoraciones } from "../seguimiento/use-valoraciones"
import { useAbrirDetalle } from "../componentes/abrir-detalle"
import { crearEstilos, espacio } from "../tema"
import { useNotificaciones } from "./contexto"
import { AvisosReservas } from "./avisos-reservas"
import { contadoresEntrenamiento, type BuzonCliente } from "./cargar"

function destinoEnProgreso(tipo: AvisoSeguimiento["tipo"]): Href {
  if (tipo === "fotosSolicitadas") return "/progreso?abrir=fotos"
  if (tipo === "valoracionPublicada" || tipo === "valoracionCorregida")
    return "/progreso?abrir=valoraciones"
  if (tipo === "dietaPublicada") return "/nutricion"
  return "/progreso"
}

export function useDestinosAvisos(
  cliente: BuzonCliente,
  modo: "entrenador" | "cliente",
): { sesion: (id: string) => void; seguimiento: (aviso: AvisoSeguimiento) => void } {
  const abrir = useAbrirDetalle()
  return {
    sesion: (id: string) =>
      abrir({
        pathname: "/entrenamiento/[id]",
        params: { id, ...(modo === "entrenador" ? { nombre: cliente.nombre } : {}) },
      }),
    seguimiento: (aviso: AvisoSeguimiento) =>
      abrir(
        modo === "cliente"
          ? destinoEnProgreso(aviso.tipo)
          : {
              pathname: "/entrenador/cliente/[id]",
              params: { id: cliente.id, pestana: "progreso" },
            },
      ),
  }
}

export function CanalesAvisos({
  cliente,
  modo,
}: {
  cliente: BuzonCliente
  modo: "cliente" | "entrenador"
}): React.JSX.Element | null {
  const s = useEstilos()
  const api = useEntrenamiento()
  const seguimiento = useValoraciones()
  const buzon = useNotificaciones()
  const abrir = useDestinosAvisos(cliente, modo)
  if (!buzon) return null
  const reservas = modo === "cliente" && cliente.reservas
  const entrenos = contadoresEntrenamiento(cliente.entrenamiento).total > 0
  const fotos = cliente.seguimiento.avisos.length > 0
  const agrupar =
    Number(!!reservas && !!reservas.avisos.length) + Number(entrenos) + Number(fotos) > 1
  return (
    <View style={s.grupo}>
      {reservas && (
        <AvisosReservas
          clienteId={cliente.id}
          listado={reservas}
          actualizar={buzon.actualizarReservas}
          accesoRevocado={buzon.accesoRevocado}
          bloqueado={buzon.marcando || buzon.cargando}
        />
      )}
      {agrupar && entrenos && (
        <Text accessibilityRole="header" style={s.nombre}>
          Entrenamiento
        </Text>
      )}
      {entrenos && (
        <NovedadesEntrenamiento
          clienteId={cliente.id}
          api={api}
          inicial={cliente.entrenamiento}
          agrupadas={modo === "entrenador"}
          bloqueado={buzon.marcando}
          accesoRevocado={buzon.accesoRevocado}
          alLeer={(id) => buzon.confirmarEntrenamiento(cliente.id, id)}
          abrir={abrir.sesion}
        />
      )}
      {agrupar && fotos && (
        <Text accessibilityRole="header" style={s.nombre}>
          {modo === "entrenador" ? "Fotos" : "Seguimiento"}
        </Text>
      )}
      {fotos && (
        <AvisosSeguimiento
          clienteId={cliente.id}
          api={seguimiento}
          inicial={cliente.seguimiento}
          accesoRevocado={buzon.accesoRevocado}
          modo={modo}
          agrupadas={modo === "entrenador"}
          bloqueado={buzon.marcando}
          alLeer={(listado) => buzon.confirmarSeguimiento(cliente.id, listado)}
          abrir={abrir.seguimiento}
        />
      )}
    </View>
  )
}
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({ grupo: { gap: espacio[12] }, nombre: { ...tipo.fila, color: tema.texto } }),
)
