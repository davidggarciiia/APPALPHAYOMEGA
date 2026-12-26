import { Platform, StyleSheet, Text, View } from "react-native"

import { Anillo } from "../componentes/anillo"
import { Avance } from "../componentes/avance"
import { Pulsable } from "../componentes/pulsable"
import { espacio, radio, crearEstilos } from "../tema"
import type { ActividadSemanal, GrupoActividad } from "./actividad-semanal"

type Props = {
  actividad: ActividadSemanal
  grupo: GrupoActividad
  elegir: (grupo: GrupoActividad) => void
  varios: boolean
}

/** Tres lecturas del mismo agregado. El anillo filtra entregas parciales o ausentes. */
export function IndicadoresSemana({ actividad, grupo, elegir, varios }: Props): React.JSX.Element {
  const s = useEstilos()
  const { previstas, enviadas, grupos } = actividad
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
            <Text style={[s.rotulo, elegido && s.activa]}>{texto}</Text>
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
            style={[s.indicador, elegido && s.marcado]}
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
          style={[s.medidor, grupo === "pendientes" && s.marcado]}
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : etiqueta + ". Mostrar clientes con sesiones pendientes"
          }
          accessibilityState={{ selected: grupo === "pendientes" }}
          onPress={() => elegir("pendientes")}
        >
          <View aria-hidden={Platform.OS !== "web"}>
            {previstas < 100 && enviadas < 100 ? (
              <Anillo
                hechas={enviadas}
                total={previstas}
                unidad="Sesiones"
                etiqueta={
                  Platform.OS === "web"
                    ? `${enviadas}/${previstas} Sesiones enviadas. Mostrar clientes con sesiones pendientes`
                    : etiqueta
                }
              />
            ) : (
              <View style={s.amplio}>
                <Text style={s.parcial}>
                  {enviadas}/{previstas}
                </Text>
                <Text style={s.rotulo}>Sesiones</Text>
                <View style={s.pista}>
                  <Avance actual={enviadas} total={previstas} />
                </View>
              </View>
            )}
          </View>
        </Pulsable>
      ) : (
        <View style={s.medidor}>
          <Text style={s.rotulo}>Sin sesiones previstas</Text>
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    fila: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", gap: espacio[8] },
    indicador: {
      flex: 1,
      minWidth: 74,
      paddingHorizontal: espacio[4],
      paddingVertical: espacio[4],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.tarjetaInterna,
      gap: espacio[4],
    },
    medidor: {
      flex: 1,
      minWidth: 88,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: espacio[4],
      borderRadius: radio.tarjetaInterna,
    },
    marcado: {
      backgroundColor: tema.acentoSuave,
      borderBottomWidth: 2,
      borderBottomColor: tema.acento,
    },
    cifra: {
      ...tipo.cifras,
      color: tema.texto,
      fontFamily: tema.fuentePortada,
      fontSize: 36,
      lineHeight: 44,
    },
    rotulo: { ...tipo.secundario, fontFamily: tema.fuenteSemi, textAlign: "center" },
    activa: { color: tema.acento },
    amplio: { gap: espacio[4], alignItems: "center" },
    parcial: { ...tipo.cifras, ...tipo.fila, color: tema.texto, textAlign: "center" },
    pista: { width: "100%", height: 4, backgroundColor: tema.borde, borderRadius: 2 },
  }),
)
