import { useRef, useState } from "react"
import {
  Keyboard,
  ScrollView,
  type ScrollViewInstance,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"

import { Campo, BotonPrincipal } from "../componentes/formulario"
import { ChipsRir } from "../componentes/chips-rir"
import { Pulsable } from "../componentes/pulsable"
import { modoDeRir } from "../entrenamiento/sesion/campos-serie"
import { textoRir } from "../entrenamiento/sesion/modelo"
import { crearEstilos, radio } from "../tema"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { nuevaSerie, type EjercicioEditable } from "./editor-modelo"
import { FilaObjetivo } from "./fila-objetivo"
import { problemaDeSerie } from "./resumen-prescripcion"

function Opcion({
  activa,
  texto,
  etiqueta,
  elegir,
}: {
  activa: boolean
  texto: string
  etiqueta: string
  elegir: () => void
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Pulsable
      style={[s.opcion, activa && s.activa]}
      accessibilityState={{ selected: activa }}
      accessibilityLabel={Platform.OS === "web" ? undefined : etiqueta}
      onPress={elegir}
    >
      <Text style={[s.opcionTexto, activa && s.elegida]}>{texto}</Text>
    </Pulsable>
  )
}

const MODOS = [
  ["cadaSerie", "Cada serie", "cada serie"],
  ["alFinalizarEjercicio", "Al final", "al finalizar"],
  ["desactivado", "No pedir", "no preguntar"],
] as const

/** Los borradores viven en la sesión. Cerrar la hoja nunca los descarta ni envía al cliente. */
export function PautaEjercicio({
  ejercicio: e,
  numero,
  cambiar,
  listo,
  quitar,
}: {
  ejercicio: EjercicioEditable
  numero: number
  cambiar: (valor: EjercicioEditable) => void
  listo: () => void
  quitar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const { fontScale, height } = useWindowDimensions()
  const fijo = height >= 535 && e.nombre.length <= 55 && fontScale <= 1.35
  const titulo = (
    <Text style={s.destacado}>
      {numero}. {e.nombre}
    </Text>
  )
  const zona = useRef<ScrollViewInstance>(null)
  const filaY = useRef(new Map<string, number>())
  const bloqueY = useRef(0)
  const [mostrarNota, nota] = useState(!!e.indicaciones)
  const [comprobar, validar] = useState(false)
  const conPeso = e.tipoCarga !== "sinCarga" && !e.calibrar
  const modo = modoDeRir(e)
  const objetivo = e.rir?.min === e.rir?.max ? (e.rir?.min ?? null) : null
  const ultima = e.series.at(-1)!
  const completa = e.series.length >= 30
  const editar = (cambios: Partial<EjercicioEditable>): void => cambiar({ ...e, ...cambios })
  function anadir(copiar: boolean): void {
    if (completa) return
    const nueva = nuevaSerie()
    editar({
      series: [
        ...e.series,
        copiar ? { ...ultima, id: nueva.id } : { ...nueva, tipoMedicion: ultima.tipoMedicion },
      ],
    })
  }
  return (
    <View style={s.editor}>
      {fijo && titulo}
      <ScrollView
        ref={zona}
        style={s.contenido}
        contentContainerStyle={s.panel}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={cierreAlDesplazar}
      >
        {!fijo && titulo}
        <View style={s.grupo}>
          <Text style={s.titulo}>Carga</Text>
          <View style={s.controles}>
            <Opcion
              activa={conPeso}
              texto="Con peso"
              etiqueta={e.nombre + " con carga externa"}
              elegir={() => editar({ tipoCarga: "conCargaExterna", calibrar: false })}
            />
            <Opcion
              activa={e.tipoCarga === "sinCarga"}
              texto="Sin peso"
              etiqueta={e.nombre + " sin carga externa"}
              elegir={() => editar({ tipoCarga: "sinCarga", calibrar: false })}
            />
            <Opcion
              activa={!!e.calibrar && e.tipoCarga !== "sinCarga"}
              texto="Calibrar"
              etiqueta={"Calibrar carga de " + e.nombre}
              elegir={() => editar({ tipoCarga: "conCargaExterna", calibrar: true })}
            />
          </View>
          {e.calibrar && (
            <Text style={s.secundario}>El cliente buscará su carga en las primeras sesiones.</Text>
          )}
        </View>
        <View
          style={s.grupo}
          onLayout={(ev) => {
            bloqueY.current = ev.nativeEvent.layout.y
          }}
        >
          {fontScale <= 1.3 ? (
            <View style={s.cabecera}>
              <Text style={[s.numero, s.secundario]}>#</Text>
              {conPeso && <Text style={[s.columna, s.secundario]}>Kg</Text>}
              <Text style={[s.columna, s.secundario]}>Objetivo</Text>
              <Text style={[s.unidad, s.secundario]}>Unidad</Text>
            </View>
          ) : (
            <Text style={s.titulo}>{conPeso ? "Kilos y objetivo" : "Objetivo"}</Text>
          )}
          {e.series.map((serie, i) => (
            <View
              key={serie.id}
              onLayout={(ev) => {
                filaY.current.set(serie.id, ev.nativeEvent.layout.y)
              }}
            >
              <FilaObjetivo
                serie={serie}
                ejercicio={e}
                numero={i + 1}
                comprobar={comprobar}
                editar={(nueva) =>
                  editar({
                    series: e.series.map((actual) => (actual.id === serie.id ? nueva : actual)),
                  })
                }
                quitar={() => {
                  if (e.series.length > 1)
                    editar({ series: e.series.filter((actual) => actual.id !== serie.id) })
                }}
              />
            </View>
          ))}
          {!completa ? (
            <View style={s.linea}>
              <Pulsable
                style={s.enlace}
                accessibilityLabel={"Añadir serie a " + e.nombre}
                onPress={() => anadir(false)}
              >
                <Text style={s.accion}>+ Serie</Text>
              </Pulsable>
              <Pulsable
                style={s.enlace}
                accessibilityLabel={"Copiar última serie de " + e.nombre}
                onPress={() => anadir(true)}
              >
                <Text style={s.accion}>Copiar última</Text>
              </Pulsable>
            </View>
          ) : (
            <Text style={s.secundario}>Máximo de 30 series por ejercicio.</Text>
          )}
        </View>
        <View style={s.grupo}>
          <Text style={s.titulo}>Cuándo pedir el RIR</Text>
          <View style={s.controles}>
            {MODOS.map(([opcion, texto, etiqueta]) => (
              <Opcion
                key={opcion}
                activa={modo === opcion}
                texto={texto}
                etiqueta={"RIR " + etiqueta + " " + e.nombre}
                elegir={() => editar({ modoRir: opcion })}
              />
            ))}
          </View>
          {(modo !== "desactivado" || !!e.rir) && (
            <>
              <View style={s.linea}>
                <Text style={s.secundario}>
                  {e.rir ? "Objetivo · " + textoRir(e.rir) : "RIR objetivo (opcional)"}
                </Text>
                {e.rir && (
                  <Pulsable
                    style={s.enlace}
                    accessibilityLabel="Quitar objetivo de RIR"
                    onPress={() => editar({ rir: undefined })}
                  >
                    <Text style={s.accion}>Quitar</Text>
                  </Pulsable>
                )}
              </View>
              <ChipsRir
                registro
                etiqueta="RIR objetivo"
                valor={objetivo}
                cambiar={(n) => editar({ rir: n === objetivo ? undefined : { min: n, max: n } })}
              />
            </>
          )}
        </View>
        <View style={s.grupo}>
          <View style={s.linea}>
            <Pulsable
              style={s.enlace}
              accessibilityState={{ expanded: mostrarNota }}
              aria-expanded={mostrarNota}
              onPress={() => nota(!mostrarNota)}
            >
              <Text style={s.accion}>
                {mostrarNota
                  ? "Ocultar indicaciones"
                  : e.indicaciones
                    ? "Ver indicaciones"
                    : "+ Indicaciones"}
              </Text>
            </Pulsable>
            <Pulsable
              style={[s.enlace, s.borrar]}
              accessibilityLabel={
                (Platform.OS === "web" ? "Quitar ejercicio " : "Quitar ") + e.nombre
              }
              onPress={quitar}
            >
              <Text style={s.peligro}>Quitar ejercicio</Text>
            </Pulsable>
          </View>
          {mostrarNota && (
            <Campo
              etiqueta={"Indicaciones para " + e.nombre}
              placeholder="Instrucciones para el cliente"
              soloPlaceholder
              style={s.nota}
              value={e.indicaciones}
              onChangeText={(indicaciones) => editar({ indicaciones })}
              multiline
              maxLength={2000}
            />
          )}
        </View>
      </ScrollView>
      <BotonPrincipal
        texto="Listo"
        sinMargen
        onPress={() => {
          const problema = e.series.find((serie) => problemaDeSerie(serie, e))
          Keyboard.dismiss()
          if (problema) {
            validar(true)
            zona.current?.scrollTo({
              y: Math.max(0, bloqueY.current + (filaY.current.get(problema.id) ?? 0) - 36),
              animated: false,
            })
            return
          }
          listo()
        }}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    editor: { flex: 1, minHeight: 0, gap: 10 },
    destacado: { fontFamily: tema.fuenteBoton, color: tema.acento, fontSize: 18, marginBottom: 4 },
    contenido: { flex: 1, minHeight: 0 },
    panel: { gap: 14, paddingBottom: 8 },
    grupo: { gap: 7 },
    linea: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
      minHeight: 36,
    },
    controles: { flexDirection: "row", gap: 5, flexWrap: "wrap" },
    opcion: {
      flexGrow: 1,
      borderRadius: radio.celda,
      paddingHorizontal: 9,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.superficieAlta,
      borderWidth: 1,
      borderColor: "transparent",
    },
    activa: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    opcionTexto: { fontFamily: tema.fuenteSemi, color: tema.textoSecundario, fontSize: 14 },
    elegida: { color: tema.acento, fontFamily: tema.fuenteBoton },
    titulo: { ...tipo.fila, fontSize: 16, color: tema.texto },
    secundario: { ...tipo.secundario, fontSize: 13 },
    cabecera: { flexDirection: "row", alignItems: "center", gap: 6 },
    numero: { width: 23, textAlign: "center" },
    columna: { flex: 1, minWidth: 0, textAlign: "center" },
    unidad: { width: 97, paddingLeft: 3 },
    enlace: { justifyContent: "center" },
    accion: { fontFamily: tema.fuenteSemi, fontSize: 15, color: tema.acento },
    peligro: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.error },
    borrar: { alignSelf: "center" },
    nota: { minHeight: 80, marginTop: 0, textAlignVertical: "top" },
  }),
)
