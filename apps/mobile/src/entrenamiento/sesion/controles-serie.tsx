import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { useLayoutEffect, useRef } from "react"
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import Animated from "react-native-reanimated"
import { ConfirmarSeleccion } from "../../componentes/confirmar-seleccion"
import { useSubrayado } from "../../componentes/subrayado"
import { useAjusteContinuo } from "../../componentes/use-ajuste-continuo"
import { useCambioNumerico } from "../../componentes/transiciones"
import { pasoDeAjuste } from "../../componentes/barra-ajuste"
import { vibrar } from "../../componentes/botones"
import { Icono } from "../../componentes/iconos"
import { crearEstilos, radio, useTema } from "../../tema"
import { UNIDADES, decimal, type SerieReal } from "./campos-serie"
import {
  ETIQUETAS,
  registroEnDosColumnas,
  marcaDeSerie,
  type SerieGuiada,
  type ValoresDeSerie,
} from "./guia-series"

export function SelectorDeSerie({
  ejercicio,
  series,
  actual,
  seleccionar,
}: {
  ejercicio: EjercicioPrescrito
  series: readonly SerieReal[]
  actual: string
  seleccionar: (id: string) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const { width, height, fontScale } = useWindowDimensions()
  const subrayado = useSubrayado(actual)
  const reales = new Map(series.map((serie) => [serie.serieId, serie]))
  const ancho = registroEnDosColumnas({ width, height, fontScale }) ? 304 : width
  const breve = ejercicio.series.length > Math.floor((ancho - 36) / (88 * fontScale))
  return (
    <View style={s.series}>
      {ejercicio.series.map(({ id, tipoMedicion }, i) => {
        const real = reales.get(id)
        const activa = id === actual
        const estado = real?.hecha
          ? "registrada, " +
            marcaDeSerie(tipoMedicion, real) +
            (real.rir == null ? "" : ", RIR " + (real.rir === 5 ? "5 o más" : real.rir))
          : real?.omitida
            ? "omitida"
            : "pendiente"
        return (
          <Pressable
            key={id}
            onLayout={(evento) => subrayado.medir(id, evento)}
            accessibilityRole="button"
            aria-pressed={Platform.OS === "web" ? activa : undefined}
            accessibilityLabel={`Serie ${i + 1}, ${estado} — ${ejercicio.nombre}`}
            accessibilityState={{ selected: activa }}
            style={({ pressed }) => [
              s.serie,
              real?.hecha && s.hecha,
              activa && subrayado.estatico && s.activa,
              pressed && s.pulsado,
            ]}
            onPress={() => seleccionar(id)}
          >
            {real?.hecha && (
              <ConfirmarSeleccion>
                <Icono nombre="hecho" tamano={16} color={activa ? tema.acento : tema.exito} />
              </ConfirmarSeleccion>
            )}
            <Text
              style={[
                s.serieTexto,
                real?.hecha && s.textoHecha,
                real?.omitida && s.omitida,
                activa && s.textoActiva,
              ]}
            >
              {breve ? "" : "Serie "}
              {i + 1}
            </Text>
          </Pressable>
        )
      })}
      {subrayado.linea}
    </View>
  )
}

export function ControlDeValor({
  ejercicio,
  serie,
  celda,
  cambiar,
  escribir,
  bloqueado,
}: {
  ejercicio: EjercicioPrescrito
  serie: SerieGuiada
  celda: "peso" | "cantidad"
  cambiar: (valor: Partial<SerieReal>) => void
  escribir: () => void
  bloqueado: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { height, width, fontScale = 1 } = useWindowDimensions()
  const esPeso = celda === "peso"
  const tipo = serie.prescrita.tipoMedicion
  const unidad = esPeso ? "kg" : UNIDADES[tipo].ajuste
  const nombre = esPeso ? "Peso" : ETIQUETAS[tipo].nombre
  const paso = pasoDeAjuste(unidad, ejercicio.subidaKg)
  const minimo = esPeso ? 0 : 1
  const maximo = esPeso ? 1000 : UNIDADES[tipo].maximo
  const texto = esPeso ? serie.valores.peso : serie.valores.valor
  const valor = texto ? Number(texto.replace(",", ".")) : null
  const movimiento = useCambioNumerico(valor)
  const actual = useRef(valor)
  useLayoutEffect(() => {
    actual.current = valor
  }, [valor, serie.prescrita.id])
  const { eventos } = useAjusteContinuo(
    [ejercicio.id, serie.prescrita.id, celda, unidad, paso, width, height, fontScale].join("/"),
    !bloqueado,
    (sentido, ordinal) => {
      const previo = actual.current
      if (sentido < 0 && previo === null) return false
      const nuevo = Math.min(
        maximo,
        Math.max(minimo, Number(((previo ?? 0) + paso * sentido).toPrecision(15))),
      )
      if (nuevo === previo || !Number.isFinite(nuevo)) return false
      actual.current = nuevo
      if (ordinal === 1 || ordinal % 5 === 0) vibrar("suave")
      cambiar(esPeso ? { peso: decimal(nuevo) } : { valor: String(nuevo) })
      return nuevo > minimo && nuevo < maximo
    },
    "guia",
  )
  const contexto = ejercicio.nombre + ", serie " + serie.numero
  const boton = (sentido: -1 | 1): React.JSX.Element => {
    const disabled =
      bloqueado ||
      (sentido < 0 ? valor == null || valor <= minimo : valor !== null && valor >= maximo)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${sentido > 0 ? "Subir" : "Bajar"} ${nombre.toLowerCase()} ${decimal(paso)} ${unidad} — ${contexto}`}
        disabled={disabled}
        accessibilityState={{ disabled }}
        accessibilityHint="Mantén pulsado para ajustar varios pasos"
        {...eventos(sentido)}
        style={({ pressed }) => [s.paso, pressed && s.tocado, disabled && s.apagado]}
      >
        <Text style={s.signo}>{sentido > 0 ? "+" : "−"}</Text>
      </Pressable>
    )
  }
  const etiqueta = esPeso
    ? "Peso (kg)"
    : tipo === "tiempo"
      ? "Tiempo (s)"
      : tipo === "distancia"
        ? "Distancia (m)"
        : "Repeticiones"
  const doble = registroEnDosColumnas({ width, height, fontScale })
  // La geometría depende de la pantalla, no de la posición de la serie.
  const compacto = height < 915
  const altoMinimo = (doble ? 58 : compacto ? 66 : 77) * fontScale
  // Con texto muy ampliado la cifra tiene toda la fila y los dos pasos quedan juntos.
  const dosFilas = fontScale > 1.45 || (texto.length > 6 && width < 360)
  return (
    <View
      style={[
        s.control,
        !compacto && s.controlAmplio,
        doble && s.controlLateral,
        dosFilas && s.vertical,
      ]}
    >
      {!dosFilas && boton(-1)}
      <Pressable
        accessibilityRole="button"
        disabled={bloqueado}
        accessibilityState={{ disabled: bloqueado }}
        accessibilityHint={
          "Abre el teclado numérico. Incrementos de " + decimal(paso) + " " + unidad
        }
        accessibilityLabel={
          Platform.OS === "web" ? undefined : `${etiqueta} ${texto || "Anotar"} — ${contexto}`
        }
        onPress={escribir}
        style={({ pressed }) => [
          s.centro,
          { minHeight: altoMinimo },
          dosFilas && s.todaLaFila,
          pressed && s.pulsado,
        ]}
      >
        <Text style={s.campo}>{etiqueta}</Text>
        {!texto ? (
          <Text style={s.escribir}>Anotar</Text>
        ) : (
          <Animated.Text
            style={[
              s.numero,
              movimiento,
              compacto && s.numeroPequeno,
              doble && s.numeroLateral,
              (texto.length > 5 || (texto.length === 5 && (width < 356 || doble))) && s.largo,
            ]}
          >
            {texto}
          </Animated.Text>
        )}
      </Pressable>
      {dosFilas ? (
        <View style={s.pasosSeparados}>
          {boton(-1)}
          {boton(1)}
        </View>
      ) : (
        boton(1)
      )}
    </View>
  )
}

export function ReferenciasDeSerie({
  serie,
  bloqueado,
  repetir,
}: {
  serie: SerieGuiada
  bloqueado: boolean
  repetir: (v: ValoresDeSerie) => void
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View>
      {serie.referencias.map(({ origen, valores }) => {
        const marca = marcaDeSerie(serie.prescrita.tipoMedicion, valores)
        const igual = valores.peso === serie.valores.peso && valores.valor === serie.valores.valor
        return (
          <View key={origen} style={s.referencia}>
            <Text style={s.origen}>{origen}</Text>
            <Text style={s.referenciaValor}>{marca}</Text>
            {!igual && !serie.real.hecha && !serie.real.omitida && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Repetir ${marca} de ${origen.toLowerCase()} en la serie ${serie.numero}`}
                accessibilityState={{ disabled: bloqueado }}
                disabled={bloqueado}
                onPress={() => repetir(valores)}
                style={({ pressed }) => [s.repetir, pressed && s.pulsado]}
              >
                <Text style={s.usar}>Repetir</Text>
              </Pressable>
            )}
          </View>
        )
      })}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    series: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    serie: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 46,
      minWidth: 44,
      minHeight: 50,
      borderBottomWidth: 2,
      borderColor: tema.borde,
      justifyContent: "center",
      alignItems: "center",
      gap: 3,
      flexDirection: "row",
    },
    serieTexto: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      color: tema.textoSecundario,
      flexShrink: 1,
    },
    hecha: { borderColor: tema.exitoBorde },
    textoHecha: { color: tema.exito },
    omitida: { textDecorationLine: "line-through" },
    activa: { borderColor: tema.acento },
    textoActiva: { fontFamily: tema.fuenteBoton, color: tema.acento },
    control: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 6,
      paddingHorizontal: 6,
      gap: 8,
    },
    controlAmplio: { paddingVertical: 14 },
    controlLateral: { paddingVertical: 2, paddingHorizontal: 2 },
    vertical: { flexDirection: "column" },
    todaLaFila: { flex: 0, width: "100%" },
    pasosSeparados: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-evenly" },
    campo: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      color: tema.textoTenue,
      textAlign: "center",
    },
    paso: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.superficie,
      borderRadius: radio.pastilla,
      minWidth: 54,
      minHeight: 54,
    },
    signo: { fontFamily: tema.fuenteTexto, color: tema.texto, fontSize: 28, lineHeight: 33 },
    centro: { flex: 1, minHeight: 48, justifyContent: "center", alignItems: "center" },
    numero: {
      ...tipo.cifras,
      color: tema.texto,
      fontFamily: tema.fuenteDeporte,
      fontSize: 52,
      lineHeight: 59,
      textAlign: "center",
    },
    numeroPequeno: { fontSize: 44, lineHeight: 48 },
    numeroLateral: { fontSize: 35, lineHeight: 40 },
    largo: { fontSize: 29, lineHeight: 38 },
    escribir: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 17 },
    apagado: { opacity: 0.4 },
    tocado: { backgroundColor: tema.acentoSuave },
    pulsado: { opacity: 0.72 },
    referencia: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
      minHeight: 30,
    },
    origen: { fontFamily: tema.fuenteTexto, fontSize: 14, color: tema.textoTenue },
    referenciaValor: {
      ...tipo.cifras,
      fontSize: 15,
      color: tema.textoSecundario,
      fontFamily: tema.fuenteSemi,
      marginLeft: "auto",
    },
    repetir: { minHeight: 44, paddingLeft: 9, paddingRight: 4, justifyContent: "center" },
    usar: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14 },
  }),
)
