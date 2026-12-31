import type { Href } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import type { ListadoUsuarios } from "@alpha-omega/shared"

import { BotonEnlace } from "../componentes/botones"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { nombreCliente } from "./actividad-semanal"
import { ACTIVACIONES_POR_PAGINA } from "./cargar-trabajo"

/** Las altas pertenecen a la cartera de hoy, aunque se esté viendo otra semana. */
export function Activaciones({
  pendientes,
  desde,
  cambiar,
  abrir,
  abierta,
  desplegar,
}: {
  pendientes: ListadoUsuarios
  desde: number
  cambiar: (inicio: number) => void
  abrir: (ruta: Href) => void
  abierta: boolean
  desplegar: (mostrar: boolean) => void
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const { usuarios, total } = pendientes
  if (total === 0) return null
  const siguiente = desde + ACTIVACIONES_POR_PAGINA
  const rango =
    usuarios.length === 0 ? "0" : `${desde + 1}–${Math.min(desde + usuarios.length, total)}`
  return (
    <View style={s.grupo}>
      <Pulsable
        style={s.titulo}
        accessibilityState={{ expanded: abierta }}
        accessibilityLabel={
          Platform.OS === "web"
            ? undefined
            : `Pendientes de activar · ${total} ${abierta ? "Ocultar" : "Ver"}`
        }
        onPress={() => desplegar(!abierta)}
      >
        <Text style={s.destacado}>Pendientes de activar · {total}</Text>
        <Text style={s.control}>{abierta ? "Ocultar" : "Ver"}</Text>
      </Pulsable>
      {abierta && (
        <>
          {usuarios.map((cliente) => (
            <Pulsable
              key={cliente.id}
              style={s.pendiente}
              accessibilityLabel={
                Platform.OS === "web" ? undefined : `Activar a ${nombreCliente(cliente)}`
              }
              onPress={() => abrir({ pathname: "/cliente/[id]", params: { id: cliente.id } })}
            >
              <View style={s.textos}>
                <Text style={s.nombre}>{nombreCliente(cliente)}</Text>
                <Text style={s.tenue}>Datos y activación</Text>
              </View>
              <Icono nombre="adelante" color={tema.acento} />
            </Pulsable>
          ))}
          {(desde > 0 || total > ACTIVACIONES_POR_PAGINA || usuarios.length < total) && (
            <>
              <Text style={s.tenue} accessibilityLiveRegion="polite">
                {`Pendientes de activar · ${rango} de ${total}`}
              </Text>
              <View style={s.paginacion}>
                {desde > 0 && (
                  <BotonEnlace
                    texto="Anteriores"
                    etiquetaAccesible="Pendientes de activar anteriores"
                    onPress={() => cambiar(Math.max(0, desde - ACTIVACIONES_POR_PAGINA))}
                  />
                )}
                {siguiente < total && (
                  <BotonEnlace
                    texto="Siguientes"
                    etiquetaAccesible="Siguientes pendientes de activar"
                    onPress={() => cambiar(siguiente)}
                  />
                )}
              </View>
            </>
          )}
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: {
      gap: espacio[8],
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjetaInterna,
      paddingHorizontal: espacio[12],
      paddingVertical: espacio[4],
    },
    titulo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[8],
      flexWrap: "wrap",
      // Con `flexWrap`, centrar la línea en el alto mínimo depende de esto.
      alignContent: "center",
      paddingVertical: espacio[4],
    },
    destacado: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
    control: { ...tipo.secundario, fontFamily: tema.fuenteSemi, color: tema.acento },
    pendiente: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      borderTopWidth: 1,
      borderTopColor: tema.borde,
      paddingVertical: espacio[8],
    },
    nombre: { ...tipo.fila, color: tema.texto },
    tenue: tipo.secundario,
    textos: { flex: 1, minWidth: 0, gap: espacio[4] },
    paginacion: {
      flexDirection: "row",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: espacio[12],
    },
  }),
)
