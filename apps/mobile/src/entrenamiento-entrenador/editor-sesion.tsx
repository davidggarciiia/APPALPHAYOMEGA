import { useState } from "react"
import { Text, View, StyleSheet, useWindowDimensions } from "react-native"
import { Pulsable } from "../componentes/pulsable"
import { BotonSecundario, Campo } from "../componentes/formulario"
import { alto, crearEstilos, radio, useTema } from "../tema"
import {
  moverEjercicio,
  nuevaSerie,
  type EjercicioEditable,
  type SesionEditable,
  type TipoMedicion,
} from "./editor-modelo"

const NOMBRE_DE_UNIDAD = {
  repeticiones: "Repeticiones",
  tiempo: "Segundos",
  distancia: "Metros",
} as const satisfies Record<TipoMedicion, string>

/** Las unidades que se ofrecen al pautar; los metros, desde D01.g. */
const UNIDADES_OFRECIDAS: readonly TipoMedicion[] = ["repeticiones", "tiempo", "distancia"]

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const

function DiaDeSesion({
  valor,
  cambiar,
}: {
  valor: number
  cambiar: (dia: number) => void
}): React.JSX.Element {
  const s = useDia()
  const [ancho, medir] = useState(0)
  const { fontScale } = useWindowDimensions()
  const minimo = Math.max(alto.tactil, Math.ceil(30 * fontScale))
  const columnas = ancho >= 7 * minimo + 24 ? 7 : 4
  const anchoDia = ancho
    ? Math.max(minimo, Math.floor((ancho - (columnas - 1) * 4) / columnas))
    : minimo
  return (
    <View style={s.panel}>
      <View style={s.titulo}>
        <Text style={s.etiqueta}>Día de la semana</Text>
        <Text style={s.elegido} accessibilityLiveRegion="polite">
          {DIAS[valor - 1]}
        </Text>
      </View>
      <View style={s.dias} onLayout={(e) => medir(e.nativeEvent.layout.width)}>
        {DIAS.map((dia, i) => {
          const activo = valor === i + 1
          return (
            <Pulsable
              key={dia}
              accessibilityState={{ selected: activo }}
              accessibilityLabel={dia.slice(0, 3)}
              accessibilityHint={dia}
              onPress={() => cambiar(i + 1)}
              style={[s.dia, { width: anchoDia }, activo && s.activo]}
            >
              <Text style={[s.nombre, activo && s.marca]}>{dia.slice(0, 3)}</Text>
              {activo && <View aria-hidden style={s.punto} />}
            </Pulsable>
          )
        })}
      </View>
    </View>
  )
}

const useDia = crearEstilos(({ tema }) =>
  StyleSheet.create({
    panel: { gap: 10 },
    titulo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
    },
    etiqueta: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
    elegido: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    dias: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: 4 },
    dia: {
      justifyContent: "center",
      alignItems: "center",
      borderRadius: radio.celda,
      backgroundColor: tema.superficieAlta,
      paddingVertical: 9,
      maxWidth: "100%",
    },
    activo: { backgroundColor: tema.boton },
    nombre: { color: tema.textoSecundario, fontFamily: tema.fuenteSemi, fontSize: 13 },
    marca: { color: tema.sobreAcento, fontFamily: tema.fuenteBoton },
    punto: {
      position: "absolute",
      bottom: 5,
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: tema.sobreAcento,
    },
  }),
)

export function EditorSesion({
  valor,
  cambiar,
  mostrarDia = true,
}: {
  valor: SesionEditable
  cambiar: (sesion: SesionEditable) => void
  mostrarDia?: boolean
}): React.JSX.Element {
  const { tema } = useTema()
  function ejercicio(id: string, cambios: Partial<EjercicioEditable>): void {
    cambiar({
      ...valor,
      ejercicios: valor.ejercicios.map((e) => (e.id === id ? { ...e, ...cambios } : e)),
    })
  }
  return (
    <View style={{ gap: 12 }}>
      <Campo
        etiqueta="Nombre de sesión"
        value={valor.nombre}
        onChangeText={(nombre) => cambiar({ ...valor, nombre })}
        maxLength={120}
      />
      {mostrarDia && (
        <DiaDeSesion
          valor={valor.diaSemana}
          cambiar={(diaSemana) => cambiar({ ...valor, diaSemana })}
        />
      )}
      {valor.ejercicios.map((e, indice) => (
        <View
          key={e.id}
          style={{
            borderColor: tema.borde,
            borderWidth: 1,
            borderRadius: 18,
            padding: 12,
            gap: 8,
            backgroundColor: tema.superficie,
          }}
        >
          <Text style={{ fontFamily: tema.fuenteBoton, color: tema.texto, fontSize: 18 }}>
            {indice + 1}. {e.nombre}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            <BotonSecundario
              texto="↑ Subir"
              etiquetaAccesible={`Subir ${e.nombre}`}
              deshabilitado={indice === 0}
              onPress={() => cambiar(moverEjercicio(valor, indice, -1))}
            />
            <BotonSecundario
              texto="Quitar"
              etiquetaAccesible={`Quitar ${e.nombre}`}
              onPress={() =>
                cambiar({
                  ...valor,
                  ejercicios: valor.ejercicios.filter((otro) => otro.id !== e.id),
                })
              }
            />
          </View>
          <Campo
            etiqueta={`Indicaciones para ${e.nombre}`}
            value={e.indicaciones}
            onChangeText={(indicaciones) => ejercicio(e.id, { indicaciones })}
            multiline
            maxLength={2000}
          />
          <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>
            Preguntar RIR a {e.nombre} (respuesta opcional)
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {(
              [
                ["desactivado", "No preguntar"],
                ["alFinalizarEjercicio", "Al finalizar"],
                ["cadaSerie", "Cada serie"],
              ] as const
            ).map(([modo, etiqueta]) => (
              <BotonSecundario
                key={modo}
                texto={`${e.modoRir === modo ? "✓ " : ""}${etiqueta}`}
                etiquetaAccesible={`RIR ${etiqueta.toLowerCase()} ${e.nombre}`}
                onPress={() => ejercicio(e.id, { modoRir: modo })}
              />
            ))}
          </View>
          <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>
            Carga de {e.nombre}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <BotonSecundario
              texto={`${e.tipoCarga !== "sinCarga" ? "✓ " : ""}Con carga externa`}
              etiquetaAccesible={`${e.nombre} con carga externa`}
              onPress={() => ejercicio(e.id, { tipoCarga: "conCargaExterna" })}
            />
            <BotonSecundario
              texto={`${e.tipoCarga === "sinCarga" ? "✓ " : ""}Sin carga externa`}
              etiquetaAccesible={`${e.nombre} sin carga externa`}
              onPress={() =>
                ejercicio(e.id, {
                  tipoCarga: "sinCarga",
                  calibrar: false,
                  series: e.series.map((serie) => ({ ...serie, peso: "" })),
                })
              }
            />
          </View>
          {e.tipoCarga !== "sinCarga" && (
            <BotonSecundario
              texto={`${e.calibrar ? "✓ " : ""}Calibrar carga`}
              etiquetaAccesible={`Calibrar carga de ${e.nombre}`}
              onPress={() => ejercicio(e.id, { calibrar: !e.calibrar })}
            />
          )}
          {e.series.map((s, numero) => {
            const editar = (cambios: Partial<typeof s>): void =>
              ejercicio(e.id, {
                series: e.series.map((otra) => (otra.id === s.id ? { ...otra, ...cambios } : otra)),
              })
            const etiqueta = `${e.nombre}, serie ${numero + 1}`
            return (
              <View key={s.id} style={{ gap: 4 }}>
                <Text style={{ fontFamily: tema.fuenteTexto, color: tema.texto }}>
                  Serie {numero + 1}
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  {UNIDADES_OFRECIDAS.map((unidad) => (
                    <BotonSecundario
                      key={unidad}
                      texto={`${s.tipoMedicion === unidad ? "✓ " : ""}${NOMBRE_DE_UNIDAD[unidad]}`}
                      onPress={() => editar({ tipoMedicion: unidad, objetivo: "" })}
                    />
                  ))}
                </View>
                {e.tipoCarga !== "sinCarga" && !e.calibrar && (
                  <Campo
                    etiqueta={`Peso kg — ${etiqueta} (opcional)`}
                    value={s.peso}
                    keyboardType="decimal-pad"
                    onChangeText={(peso) => editar({ peso })}
                    placeholder="Sin carga prescrita"
                  />
                )}
                <Campo
                  etiqueta={`${NOMBRE_DE_UNIDAD[s.tipoMedicion]} — ${etiqueta}`}
                  value={s.objetivo}
                  keyboardType="number-pad"
                  onChangeText={(objetivo) => editar({ objetivo })}
                />
                <BotonSecundario
                  texto={`Quitar serie ${numero + 1}`}
                  etiquetaAccesible={`Quitar serie ${numero + 1} de ${e.nombre}`}
                  deshabilitado={e.series.length === 1}
                  onPress={() =>
                    ejercicio(e.id, { series: e.series.filter((otra) => otra.id !== s.id) })
                  }
                />
              </View>
            )
          })}
          <BotonSecundario
            texto="+ Añadir serie"
            etiquetaAccesible={`Añadir serie a ${e.nombre}`}
            deshabilitado={e.series.length >= 30}
            onPress={() => ejercicio(e.id, { series: [...e.series, nuevaSerie()] })}
          />
        </View>
      ))}
    </View>
  )
}
