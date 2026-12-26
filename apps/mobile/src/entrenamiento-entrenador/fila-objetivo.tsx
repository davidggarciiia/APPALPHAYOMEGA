import { useState } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"

import { Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"
import {
  unidadCorta,
  type EjercicioEditable,
  type SerieEditable,
  type TipoMedicion,
} from "./editor-modelo"
import { problemaDeSerie } from "./resumen-prescripcion"

const UNIDADES: readonly TipoMedicion[] = ["repeticiones", "tiempo", "distancia"]
const NOMBRE_UNIDAD = {
  repeticiones: "Repeticiones",
  tiempo: "Segundos",
  distancia: "Metros",
} as const

export function FilaObjetivo({
  serie,
  ejercicio,
  numero,
  editar,
  quitar,
  comprobar,
}: {
  ejercicio: EjercicioEditable
  serie: SerieEditable
  numero: number
  editar: (valor: SerieEditable) => void
  quitar: () => void
  comprobar: boolean
}): React.JSX.Element {
  const [unidades, abrir] = useState(false)
  const { fontScale } = useWindowDimensions()
  const s = useEstilos()
  const conPeso = ejercicio.tipoCarga !== "sinCarga" && !ejercicio.calibrar
  const etiqueta = ejercicio.nombre + ", serie " + numero
  const problema = problemaDeSerie(serie, ejercicio)
  const error = comprobar || problema !== "Falta el objetivo" ? problema : null
  const unidad = unidadCorta(serie.tipoMedicion)
  const apilada = fontScale > 1.3
  const campoPeso = conPeso && (
    <View style={s.celda}>
      <Campo
        etiqueta={"Peso kg — " + etiqueta + " (opcional)"}
        placeholder="kg"
        soloPlaceholder
        keyboardType="decimal-pad"
        value={serie.peso}
        aria-invalid={error === "Revisa los kilos"}
        onChangeText={(peso) => editar({ ...serie, peso })}
        style={[s.entrada, error === "Revisa los kilos" && s.error]}
      />
    </View>
  )
  return (
    <View style={s.bloque}>
      <View style={[s.fila, apilada && s.apilada]}>
        <Text style={s.numero}>{apilada ? "Serie " + numero : numero}</Text>
        <View style={s.campos}>
          {campoPeso}
          <View style={s.celda}>
            <Campo
              etiqueta={NOMBRE_UNIDAD[serie.tipoMedicion] + " — " + etiqueta}
              placeholder={unidad}
              soloPlaceholder
              keyboardType="number-pad"
              value={serie.objetivo}
              aria-invalid={!!error && error !== "Revisa los kilos"}
              onChangeText={(objetivo) => editar({ ...serie, objetivo })}
              style={[s.entrada, !!error && error !== "Revisa los kilos" && s.error]}
            />
          </View>
        </View>
        <View style={s.medidas}>
          <Pulsable
            style={s.unidad}
            accessibilityLabel={"Unidad de " + etiqueta + ", " + unidad}
            accessibilityState={{ expanded: unidades }}
            aria-expanded={unidades}
            onPress={() => abrir(!unidades)}
          >
            <Text style={s.textoUnidad}>
              {unidad} {unidades ? "▴" : "▾"}
            </Text>
          </Pulsable>
          <Pulsable
            style={s.quitar}
            accessibilityLabel={"Quitar serie " + numero + " de " + ejercicio.nombre}
            disabled={ejercicio.series.length === 1}
            onPress={quitar}
          >
            <Text style={[s.cruz, ejercicio.series.length === 1 && s.tenue]} aria-hidden>
              ×
            </Text>
          </Pulsable>
        </View>
      </View>
      {unidades && (
        <View style={s.opciones}>
          {UNIDADES.map((tipo) => {
            const elegido = tipo === serie.tipoMedicion
            return (
              <Pulsable
                key={tipo}
                style={[s.boton, elegido && s.activo]}
                accessibilityLabel={Platform.OS === "web" ? undefined : NOMBRE_UNIDAD[tipo]}
                accessibilityState={{ selected: elegido }}
                onPress={() => {
                  if (!elegido) {
                    // Se puede conservar el peso, nunca convertir repeticiones en metros o segundos.
                    const { repeticionesMax: _max, ...resto } = serie
                    void _max
                    editar({ ...resto, tipoMedicion: tipo, objetivo: "" })
                  }
                  abrir(false)
                }}
              >
                <Text style={[s.opcion, elegido && s.textoActivo]}>{NOMBRE_UNIDAD[tipo]}</Text>
              </Pulsable>
            )
          })}
        </View>
      )}
      {serie.tipoMedicion === "repeticiones" && serie.repeticionesMax !== undefined && (
        <Text style={s.nota}>Tope del rango · {serie.repeticionesMax} rep</Text>
      )}
      {!!error && (
        <Text style={s.aviso} accessibilityLiveRegion="polite">
          {error} · serie {numero}
        </Text>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    bloque: { gap: 6 },
    fila: { flexDirection: "row", alignItems: "center", gap: 6 },
    apilada: { flexDirection: "column", alignItems: "stretch" },
    campos: { flexDirection: "row", flexGrow: 1, flexShrink: 1, gap: 6, minWidth: 0 },
    celda: { flex: 1, minWidth: 0 },
    medidas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    numero: { ...tipo.secundario, minWidth: 23, textAlign: "center" },
    entrada: {
      marginTop: 0,
      minHeight: 46,
      textAlign: "center",
      paddingHorizontal: 6,
      paddingVertical: 8,
      backgroundColor: tema.fondo,
      borderRadius: radio.celda,
      borderColor: tema.borde,
      fontFamily: tema.fuenteBoton,
      fontSize: 18,
    },
    unidad: { minWidth: 53, justifyContent: "center", alignItems: "center" },
    textoUnidad: { fontFamily: tema.fuenteSemi, fontSize: 15, color: tema.acento },
    quitar: { alignItems: "center", justifyContent: "center" },
    cruz: { fontFamily: tema.fuenteTexto, fontSize: 23, color: tema.textoSecundario },
    tenue: { opacity: 0.35 },
    opciones: { flexDirection: "row", gap: 5, flexWrap: "wrap" },
    boton: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 7,
      borderRadius: radio.celda,
      backgroundColor: tema.superficieAlta,
    },
    activo: { backgroundColor: tema.boton },
    opcion: { fontFamily: tema.fuenteSemi, fontSize: 13, color: tema.texto },
    textoActivo: { color: tema.sobreAcento },
    error: { borderColor: tema.error },
    aviso: { ...tipo.secundario, color: tema.error },
    nota: { ...tipo.secundario },
  }),
)
