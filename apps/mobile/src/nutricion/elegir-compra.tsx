import { useState } from "react"
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, espacio, radio, useTema } from "../tema"
import { faltanOpciones, type DiaCompra, type SeleccionCompra } from "./compra-modelo"

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const

export function ElegirCompra({
  dias,
  seleccionados,
  inicial,
  seleccion,
  cambiarDias,
  elegir,
}: {
  dias: DiaCompra[]
  seleccionados: DiaCompra[]
  inicial: number
  seleccion: SeleccionCompra
  cambiarDias: (dias: number[]) => void
  elegir: (seleccion: SeleccionCompra) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [indice, setIndice] = useState(inicial)
  const { width, fontScale } = useWindowDimensions()
  const anchoDia = Math.max(alto.tactil, 38 * fontScale)
  const porFila = Math.max(
    1,
    Math.floor((width - 2 * espacio[20] + espacio[4]) / (anchoDia + espacio[4])),
  )
  const filas = Math.max(1, Math.ceil(dias.length / porFila))
  const columnas = Math.ceil(dias.length / filas)
  const activo =
    seleccionados.find((d) => d.indice === indice) ??
    seleccionados.find((d) => faltanOpciones(d, seleccion)) ??
    seleccionados[0]
  const todos = dias.length === seleccionados.length
  const repetibles =
    activo && !faltanOpciones(activo, seleccion)
      ? seleccionados.filter((d) => d.tipoId === activo.tipoId && faltanOpciones(d, seleccion) > 0)
      : []
  const repetir = () => {
    if (!activo) return
    const nueva = new Map(seleccion)
    for (const dia of repetibles) {
      dia.grupos.forEach((g, i) => {
        const elegido = seleccion.get(activo.grupos[i]!.id)
        if (elegido !== undefined && !nueva.has(g.id)) nueva.set(g.id, elegido)
      })
    }
    elegir(nueva)
  }
  return (
    <>
      <Text accessibilityRole="header" aria-level={1} style={s.titulo}>
        Prepara la compra
      </Text>
      <Text style={s.detalle}>
        Elige los días y los platos de tu plan. Esta lista se queda en esta pantalla y no registra
        comidas.
      </Text>
      <View style={s.cabecera}>
        <Text style={s.seccion}>Días con menú</Text>
        {dias.length > 1 && (
          <Pulsable
            onPress={() =>
              cambiarDias(todos ? [activo?.indice ?? inicial] : dias.map((d) => d.indice))
            }
            style={s.enlace}
          >
            <Text style={s.acento}>{todos ? "Solo un día" : "Toda la semana"}</Text>
          </Pulsable>
        )}
      </View>
      <View style={s.filas}>
        {Array.from({ length: filas }, (_, i) => (
          <View key={i} style={s.dias}>
            {dias.slice(i * columnas, (i + 1) * columnas).map(({ indice: n }) => {
              const marcado = seleccionados.some((d) => d.indice === n)
              return (
                <Pressable
                  key={n}
                  accessibilityRole="checkbox"
                  aria-checked={marcado}
                  accessibilityState={{ checked: marcado }}
                  accessibilityLabel={DIAS[n]}
                  onPress={() => {
                    const actuales = seleccionados.map((d) => d.indice)
                    cambiarDias(marcado ? actuales.filter((d) => d !== n) : [...actuales, n])
                    if (!marcado) setIndice(n)
                  }}
                  style={[s.dia, marcado && s.marcado]}
                >
                  <Text style={marcado ? s.inicialElegida : s.inicial}>{DIAS[n]?.slice(0, 3)}</Text>
                  <View style={s.seleccion}>
                    {marcado && <Icono nombre="hecho" color={tema.sobreAcento} tamano={14} />}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ))}
      </View>
      {!activo && (
        <Text style={s.detalle} accessibilityLiveRegion="polite">
          Marca al menos un día para comenzar.
        </Text>
      )}
      {seleccionados.length > 1 && (
        <View>
          {seleccionados.map((dia) => {
            const n = faltanOpciones(dia, seleccion)
            const elegido = activo === dia
            return (
              <Pressable
                key={dia.indice}
                accessibilityRole="button"
                accessibilityState={{ selected: elegido }}
                onPress={() => setIndice(dia.indice)}
                style={[s.fila, elegido && s.filaElegida]}
              >
                <Text style={s.nombre}>
                  {DIAS[dia.indice]} · {dia.tipo}
                </Text>
                <Text style={s.detalle}>{n ? `Faltan ${n}` : "Listo"}</Text>
                <Icono
                  nombre="adelante"
                  color={elegido ? tema.acento : tema.textoTenue}
                  tamano={16}
                />
              </Pressable>
            )
          })}
        </View>
      )}
      {activo && (
        <>
          <Text style={s.seccion} accessibilityRole="header">
            {DIAS[activo.indice]} · {activo.tipo}
          </Text>
          {activo.grupos.map((grupo) => {
            const unica = grupo.opciones.length === 1
            return (
              <View style={s.grupo} key={grupo.id}>
                <Text style={s.leyenda}>{grupo.nombre}</Text>
                {unica ? (
                  <View style={s.unica}>
                    <Text style={s.nombre}>{grupo.opciones[0]!.titulo}</Text>
                    {grupo.opciones[0]!.detalle && (
                      <Text style={s.detalle}>{grupo.opciones[0]!.detalle}</Text>
                    )}
                  </View>
                ) : (
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel={grupo.nombre}
                    style={s.opciones}
                  >
                    {grupo.opciones.map((opcion, n) => {
                      const elegido = seleccion.get(grupo.id) === n
                      return (
                        <Pressable
                          key={n}
                          accessibilityRole="radio"
                          aria-checked={elegido}
                          accessibilityState={{ checked: elegido }}
                          accessibilityLabel={opcion.titulo}
                          accessibilityHint={opcion.detalle}
                          style={[s.opcion, elegido && s.elegida]}
                          onPress={() => elegir(new Map(seleccion).set(grupo.id, n))}
                        >
                          <View style={[s.radio, elegido && s.radioElegido]} />
                          <View style={s.textos}>
                            <Text style={s.nombre}>{opcion.titulo}</Text>
                            {opcion.detalle && <Text style={s.detalle}>{opcion.detalle}</Text>}
                          </View>
                        </Pressable>
                      )
                    })}
                  </View>
                )}
              </View>
            )
          })}
          {repetibles.length > 0 && (
            <Pulsable style={s.enlace} onPress={repetir}>
              <Text style={s.acento}>
                Usar estas opciones en los días de {activo.tipo} que faltan
              </Text>
            </Pulsable>
          )}
        </>
      )}
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    titulo: {
      ...tipo.tituloPantalla,
      fontFamily: tema.fuentePortada,
      color: tema.texto,
      lineHeight: 46,
    },
    seccion: { ...tipo.seccion, color: tema.texto },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[8],
      flexWrap: "wrap",
    },
    detalle: tipo.secundario,
    acento: { ...tipo.cuerpo, color: tema.acento, fontFamily: tema.fuenteBoton },
    enlace: { justifyContent: "center", maxWidth: "100%" },
    filas: { gap: espacio[4] },
    seleccion: { height: 14 },
    dias: { flexDirection: "row", flexWrap: "wrap", gap: espacio[4] },
    dia: {
      flexGrow: 1,
      flexBasis: 0,
      minWidth: alto.tactil,
      minHeight: 52,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.celda,
      backgroundColor: tema.superficieAlta,
      paddingHorizontal: espacio[4],
    },
    marcado: { backgroundColor: tema.boton },
    inicial: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
    inicialElegida: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.sobreAcento },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
      paddingHorizontal: espacio[12],
      minHeight: alto.tactil,
      borderRadius: radio.celda,
    },
    filaElegida: { backgroundColor: tema.acentoSuave },
    nombre: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto, flexShrink: 1 },
    grupo: { gap: espacio[8] },
    leyenda: { ...tipo.micro, color: tema.acento },
    unica: {
      gap: espacio[4],
      paddingBottom: espacio[12],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
    },
    opciones: { gap: espacio[8] },
    opcion: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: alto.tactil,
      gap: espacio[12],
      padding: espacio[12],
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjetaInterna,
      borderColor: tema.borde,
      borderWidth: 1,
    },
    elegida: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    radio: {
      width: 20,
      height: 20,
      borderRadius: radio.pastilla,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
    },
    radioElegido: { borderColor: tema.acento, borderWidth: 6 },
    textos: { flex: 1, gap: espacio[4] },
  }),
)
