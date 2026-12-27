import { Platform, StyleSheet, Text, View } from "react-native"

import { useSubrayado } from "../componentes/subrayado"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos } from "../tema"
import type { ActividadSemanal, GrupoActividad } from "./actividad-semanal"

type Props = {
  actividad: ActividadSemanal
  grupo: GrupoActividad
  elegir: (grupo: GrupoActividad) => void
  varios: boolean
}

/** Tres lecturas del mismo agregado. Sesiones filtra entregas parciales o ausentes. */
export function IndicadoresSemana({ actividad, grupo, elegir, varios }: Props): React.JSX.Element {
  const s = useEstilos()
  const { previstas, enviadas, grupos } = actividad
  const subrayado = useSubrayado(
    grupo === "todos" || grupo === "avisos" || (grupo === "pendientes" && previstas > 0)
      ? grupo
      : null,
  )
  const etiqueta = `Sesiones, ${enviadas} de ${previstas} enviadas`
  const filtros = [
    { clave: "todos", texto: "Todos" },
    { clave: "avisos", texto: "Requieren atención" },
  ] as const
  return (
    <View style={s.fila}>
      {filtros.map(({ clave, texto }) => {
        const cantidad = grupos[clave].length
        const elegido = grupo === clave
        const contenido = (
          <>
            <Text style={[s.cifra, elegido && s.activa]}>{cantidad}</Text>
            <Text style={[s.rotulo, elegido && s.activa]}>
              {clave === "avisos" ? "Atención" : texto}
            </Text>
          </>
        )
        if (clave === "avisos" && !varios && cantidad === 0 && !elegido) {
          return (
            <View style={s.indicador} key={clave}>
              {contenido}
            </View>
          )
        }
        return (
          <Pulsable
            key={clave}
            onLayout={(evento) => subrayado.medir(clave, evento)}
            style={[s.indicador, elegido && subrayado.estatico && s.marcado]}
            accessibilityLabel={Platform.OS === "web" ? undefined : `${texto} · ${cantidad}`}
            accessibilityState={{ selected: elegido }}
            onPress={() => elegir(clave)}
          >
            {contenido}
          </Pulsable>
        )
      })}
      {previstas > 0 ? (
        <Pulsable
          onLayout={(evento) => subrayado.medir("pendientes", evento)}
          style={[s.indicador, grupo === "pendientes" && subrayado.estatico && s.marcado]}
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : etiqueta + ". Mostrar clientes con sesiones pendientes"
          }
          accessibilityState={{ selected: grupo === "pendientes" }}
          onPress={() => elegir("pendientes")}
        >
          <Text style={[s.cifra, grupo === "pendientes" && s.activa]}>
            {enviadas}/{previstas}
          </Text>
          <Text style={[s.rotulo, grupo === "pendientes" && s.activa]}>Sesiones</Text>
        </Pulsable>
      ) : (
        <View style={s.indicador}>
          <Text style={s.rotulo}>Sin sesiones previstas</Text>
        </View>
      )}
      {subrayado.linea}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    fila: {
      flexDirection: "row",
      alignItems: "stretch",
      gap: 4,
      flexWrap: "wrap",
      marginBottom: 4,
    },
    indicador: {
      flex: 1,
      minWidth: 83,
      paddingVertical: 8,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      borderBottomWidth: 2,
      borderColor: tema.borde,
    },
    marcado: { borderColor: tema.acento },
    cifra: { ...tipo.reloj, color: tema.texto, textAlign: "center" },
    rotulo: { ...tipo.secundario, fontFamily: tema.fuenteSemi, textAlign: "center" },
    activa: { color: tema.acento },
  }),
)
