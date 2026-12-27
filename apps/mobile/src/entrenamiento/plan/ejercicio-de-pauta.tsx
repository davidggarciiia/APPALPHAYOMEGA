import type { FilaDePauta } from "./filas-de-pauta"
import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { memo } from "react"
import { Platform, StyleSheet, Text, View } from "react-native"

import { MiniaturaEjercicio } from "../../catalogo-ejercicios/miniatura-ejercicio"
import { Hoja } from "../../componentes/hoja"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, useTema } from "../../tema"
import { valoresDeFila } from "../formato-serie"
import { detalleDeEjercicio } from "./modelo"
import { resumenDePauta } from "./resumen-de-pauta"

export const EjercicioDePauta = memo(function EjercicioDePauta({
  fila,
  primera,
  accion,
  elegir,
  desglosar,
}: {
  fila: FilaDePauta
  primera: boolean
  accion: string
  elegir: (ejercicio: EjercicioPrescrito) => void
  desglosar: ((ejercicio: EjercicioPrescrito) => void) | undefined
}) {
  const s = useEstilos()
  const { tema } = useTema()
  const { ejercicio, numero, repetido } = fila
  const distintivo = repetido ? `, ejercicio ${numero}` : ""
  const { dosis, carga, variable } = resumenDePauta(ejercicio)
  const { series, nombre, nota } = ejercicio
  const detalle = detalleDeEjercicio(ejercicio)
  const variantes = ejercicio.alternativas?.length
    ? `Alternativas: ${ejercicio.alternativas.join(", ")}`
    : null
  const etiqueta = `${nombre}${distintivo}, ${dosis}${detalle ? ", " + detalle : ""}${carga ? ", " + carga : ""}${nota ? ". " + nota : ""}${variantes ? ". " + variantes : ""}. ${accion}`
  return (
    <View style={[s.fila, !primera && s.separada]}>
      <View style={s.cabecera}>
        <Pulsable
          accessibilityLabel={Platform.OS === "web" ? undefined : etiqueta}
          accessibilityHint={accion}
          onPress={() => elegir(ejercicio)}
          style={s.tecnica}
        >
          <View style={s.foto} aria-hidden>
            <MiniaturaEjercicio nombre={nombre} compacta />
            <Text style={s.orden}>{numero}</Text>
            {desglosar && (
              <View style={s.ver}>
                <Icono nombre="reproducir" tamano={12} color={tema.texto} />
              </View>
            )}
          </View>
          <View style={s.textos}>
            <Text style={s.nombre}>{nombre}</Text>
            {Platform.OS === "web" && repetido && (
              <Text style={s.soloLectura}>Ejercicio {numero}.</Text>
            )}
            <View style={s.dosis}>
              <Text style={s.cantidad}>{dosis}</Text>
              {!!carga && <Text style={s.carga}>{carga}</Text>}
            </View>
            {!!detalle && <Text style={s.nota}>{detalle}</Text>}
            {Platform.OS === "web" && <Text style={s.soloLectura}>{accion}</Text>}
          </View>
        </Pulsable>
        {desglosar && variable && (
          <Pulsable
            accessibilityLabel={`Ver las ${series.length} series de ${nombre}${distintivo}`}
            onPress={() => desglosar(ejercicio)}
            style={s.boton}
          >
            <Text style={s.series}>{series.length} series</Text>
            <Icono nombre="adelante" color={tema.acento} tamano={16} />
          </Pulsable>
        )}
      </View>
      {!!nota && <Text style={s.nota}>{nota}</Text>}
      {!!variantes && <Text style={s.nota}>{variantes}</Text>}
    </View>
  )
})

export function SeriesDePauta({
  fila,
  cerrar,
}: {
  fila: FilaDePauta | null
  cerrar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const ejercicio = fila?.ejercicio
  const detalle = ejercicio ? detalleDeEjercicio(ejercicio) : null
  return (
    <Hoja
      visible={!!ejercicio}
      alCerrar={cerrar}
      titulo={ejercicio?.nombre ?? ""}
      anchoMaximo={510}
      areaLectura="Series previstas"
    >
      {ejercicio && (
        <View style={s.desglose}>
          <Text style={s.bajada}>
            {fila?.repetido ? `Ejercicio ${fila.numero} · ` : ""}
            {ejercicio.series.length} series{detalle ? " · " + detalle : ""}
          </Text>
          {ejercicio.series.map((serie, i) => {
            const valor = valoresDeFila(serie)
            return (
              <View
                key={serie.id}
                style={[s.serie, i > 0 && s.separada]}
                accessible
                accessibilityRole="text"
                accessibilityLabel={`Serie ${i + 1} prevista, ${valor}`}
              >
                <Text style={s.nota}>Serie {i + 1}</Text>
                <Text style={s.valor}>{valor}</Text>
              </View>
            )
          })}
        </View>
      )}
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    fila: { gap: 8, paddingVertical: 14 },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
    cabecera: { flexDirection: "row", alignItems: "center", gap: 8 },
    tecnica: { flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 },
    foto: {
      width: 44,
      height: 44,
      borderRadius: 10,
      backgroundColor: tema.superficie,
      justifyContent: "center",
      alignItems: "center",
    },
    orden: {
      position: "absolute",
      left: -5,
      top: -5,
      minWidth: 20,
      paddingHorizontal: 3,
      lineHeight: 20,
      borderRadius: 6,
      overflow: "hidden",
      textAlign: "center",
      fontFamily: tema.fuenteBoton,
      color: tema.texto,
      backgroundColor: tema.superficieAlta,
      fontSize: 12,
    },
    soloLectura: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 },
    ver: {
      position: "absolute",
      bottom: -3,
      right: -4,
      width: 19,
      height: 19,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.borde,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    textos: { flex: 1, gap: 3 },
    nombre: { fontFamily: tema.fuenteBoton, fontSize: 16, lineHeight: 21, color: tema.texto },
    dosis: { flexDirection: "row", gap: 8, rowGap: 0, flexWrap: "wrap", alignItems: "center" },
    cantidad: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 19,
      color: tema.textoSecundario,
      flexShrink: 1,
    },
    carga: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 19,
      color: tema.acento,
      flexShrink: 1,
    },
    nota: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 18,
      flexShrink: 1,
    },
    boton: {
      minHeight: 50,
      minWidth: 64,
      maxWidth: "32%",
      borderRadius: 12,
      paddingVertical: 5,
      paddingHorizontal: 7,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
    },
    bajada: {
      paddingVertical: 12,
      fontFamily: tema.fuenteSemi,
      color: tema.acento,
      fontSize: 14,
      lineHeight: 20,
    },
    series: {
      fontFamily: tema.fuenteSemi,
      color: tema.acento,
      fontSize: 13,
      lineHeight: 18,
      textAlign: "center",
    },
    desglose: { borderRadius: 14, backgroundColor: tema.superficie, paddingHorizontal: 14 },
    serie: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      minHeight: 46,
      paddingVertical: 8,
    },
    valor: {
      fontFamily: tema.fuenteBoton,
      color: tema.texto,
      fontSize: 15,
      lineHeight: 21,
      flexShrink: 1,
    },
  }),
)
