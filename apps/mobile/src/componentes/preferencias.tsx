import { useRef, useState } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"

import { crearEstilos, radio, useTema } from "../tema"
import { CambiarApariencia } from "./apariencia"
import { Aviso } from "./aviso"
import { Hoja } from "./hoja"
import { Icono } from "./iconos"
import { useMovimientoReducido } from "./movimiento"
import { guardarModoInicio, useModoInicial, type ModoInicio } from "./preferencia-inicio"
import { Pulsable } from "./pulsable"

const opciones = [
  {
    id: "completo",
    titulo: "Vídeo completo",
    detalle: "Ver el vídeo de 8,4 segundos. Puedes saltarlo en cualquier momento.",
  },
  {
    id: "rapido",
    titulo: "Inicio rápido",
    detalle: "Ver el logo mientras se carga la app y entrar en cuanto esté lista.",
  },
] as const

/** Ambos ajustes se guardan en este dispositivo y no cambian los de otros usuarios remotos. */
export function Preferencias(): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const apilado = width < 360 || fontScale > 1.15
  const reducida = useMovimientoReducido()
  const inicial = useModoInicial()
  const [elegido, fijarElegido] = useState<ModoInicio>()
  const [abierta, abrir] = useState(false)
  const [error, fijarError] = useState(false)
  const [ocupado, fijarOcupado] = useState(false)
  const guardando = useRef(false)
  const modo = elegido ?? inicial
  const actual = modo === "rapido" ? "Rápida" : modo === "completo" ? "Completa" : "…"
  const cerrar = () => {
    if (!guardando.current) abrir(false)
  }
  const elegir = async (valor: ModoInicio) => {
    if (guardando.current) return
    if (modo === valor) return cerrar()
    guardando.current = true
    fijarOcupado(true)
    fijarError(false)
    try {
      await guardarModoInicio(valor)
      fijarElegido(valor)
      abrir(false)
    } catch {
      fijarError(true)
    } finally {
      guardando.current = false
      fijarOcupado(false)
    }
  }
  return (
    <View style={s.tarjeta}>
      <CambiarApariencia integrada />
      <View style={s.divisor} />
      <Pulsable
        accessibilityLabel={Platform.OS === "web" ? undefined : `Animación de inicio, ${actual}`}
        accessibilityState={{ busy: modo === null, expanded: abierta }}
        disabled={modo === null}
        onPress={() => {
          fijarError(false)
          abrir(true)
        }}
        style={s.fila}
      >
        <Icono nombre="reproducir" color={tema.texto} tamano={21} />
        <View style={[s.textos, apilado && s.apilado]}>
          <Text style={s.rotulo}>Animación de inicio</Text>
          <Text style={s.valor}>{actual}</Text>
        </View>
      </Pulsable>
      <Hoja visible={abierta} alCerrar={cerrar} titulo="Animación de inicio" anchoMaximo={510}>
        <View style={s.opciones}>
          <Text style={s.nota}>Se aplica al volver a abrir la app en este dispositivo.</Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Al abrir la app"
            {...(Platform.OS === "web" ? { dataSet: { confirmacion: "manual" } } : {})}
            style={s.grupo}
          >
            {opciones.map((op) => {
              const activa = op.id === modo
              return (
                <Pulsable
                  key={op.id}
                  style={[s.opcion, activa && s.activa]}
                  onPress={() => void elegir(op.id)}
                  disabled={ocupado}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: activa, busy: ocupado }}
                  accessibilityLabel={
                    Platform.OS === "web" ? undefined : `${op.titulo}. ${op.detalle}`
                  }
                >
                  <View style={s.descripcion}>
                    <Text style={[s.rotulo, activa && s.valorActivo]}>{op.titulo}</Text>
                    <Text style={s.nota}>{op.detalle}</Text>
                  </View>
                  <View style={[s.radio, activa && s.marcado]}>
                    {activa && <Icono nombre="hecho" color={tema.sobreAcento} tamano={16} />}
                  </View>
                </Pulsable>
              )
            })}
          </View>
          {reducida && (
            <Text style={s.nota}>Con «Reducir movimiento» activado solo se mostrará el logo.</Text>
          )}
          {error && (
            <Aviso
              tipo="error"
              mensaje="No se ha podido guardar la preferencia. Vuelve a elegir una opción."
            />
          )}
        </View>
      </Hoja>
    </View>
  )
}
const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    tarjeta: { borderRadius: radio.tarjeta, backgroundColor: tema.superficie },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 56,
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
      borderBottomLeftRadius: radio.tarjeta,
      borderBottomRightRadius: radio.tarjeta,
    },
    textos: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    apilado: { flexDirection: "column", alignItems: "flex-start", gap: 4 },
    rotulo: { fontSize: 16, fontFamily: tema.fuenteSemi, color: tema.texto, flexShrink: 1 },
    valor: { fontSize: 15, fontFamily: tema.fuenteTexto, color: tema.acento },
    divisor: { height: 1, marginLeft: 49, marginRight: 16, backgroundColor: tema.borde },
    nota: { ...tipo.cuerpo, color: tema.textoTenue },
    opciones: { gap: 18, paddingTop: 4, paddingBottom: 8 },
    grupo: { gap: 12 },
    opcion: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      borderWidth: 1,
      borderRadius: radio.tarjetaInterna,
      padding: 16,
      borderColor: tema.borde,
      backgroundColor: tema.superficie,
    },
    activa: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    valorActivo: { color: tema.acento },
    descripcion: { flex: 1, gap: 6 },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    marcado: { borderColor: tema.acento, backgroundColor: tema.acento },
  }),
)
