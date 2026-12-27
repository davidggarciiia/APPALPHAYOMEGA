import { memo, useMemo, type ReactNode } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { Aparicion } from "../componentes/aparicion"
import { FlechaDesplegable } from "../componentes/flecha-desplegable"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { NOMBRES_DE_DIA } from "../entrenamiento/plan/modelo"
import { crearEstilos, radio, useTema } from "../tema"
import type { FilaRutina } from "./api-rutinas"

const LETRAS = ["L", "M", "X", "J", "V", "S", "D"]
const ejercicios = (n: number) => (n === 1 ? "1 ejercicio" : n + " ejercicios")
function resumenDe(r: FilaRutina) {
  const sesiones =
    "patron" in r
      ? r.patron.sesiones.map((s) => ({
          nombre: s.nombre,
          diaSemana: s.diaSemana,
          ejercicios: s.ejercicios.length,
        }))
      : r.sesiones
  const ordenadas = [...sesiones].sort((a, b) => a.diaSemana - b.diaSemana)
  const dias = Array.from({ length: 7 }, () => 0)
  let n = 0
  for (const s of sesiones) {
    dias[s.diaSemana - 1] = (dias[s.diaSemana - 1] ?? 0) + 1
    n += s.ejercicios
  }
  const activos = dias.flatMap((veces, i) =>
    veces ? [NOMBRES_DE_DIA[i]!.slice(0, 3) + (veces > 1 ? " × " + veces : "")] : [],
  )
  return {
    dias,
    actividades: activos.join(" · "),
    ordenadas,
    cantidad:
      (sesiones.length === 1 ? "1 sesión" : sesiones.length + " sesiones") + " · " + ejercicios(n),
  }
}

type Props = {
  fila: FilaRutina
  editar: boolean
  bloqueada: boolean
  abierta: boolean
  esperando: boolean
  elegir: (r: FilaRutina) => void
  alternar: (id: string) => void
  children?: ReactNode
}

export const TarjetaRutina = memo(function TarjetaRutina({
  fila: r,
  editar,
  bloqueada,
  esperando,
  abierta,
  elegir,
  alternar,
  children,
}: Props) {
  const { tema } = useTema()
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const { dias, actividades, ordenadas, cantidad } = useMemo(() => resumenDe(r), [r])
  const accion = editar ? "Editar" : "Elegir"
  const ancha = width / fontScale >= 355
  return (
    <View style={s.tarjeta}>
      <Pulsable
        disabled={bloqueada}
        accessibilityLabel={Platform.OS === "web" ? undefined : accion + " " + r.nombre}
        accessibilityHint={editar ? "Abrir la rutina para editarla" : "Cargar esta plantilla"}
        accessibilityValue={
          Platform.OS === "web" ? undefined : { text: actividades + ", " + cantidad }
        }
        accessibilityState={{ busy: esperando }}
        aria-busy={esperando || undefined}
        onPress={() => elegir(r)}
        style={[s.abrir, !ancha && s.ajustada]}
      >
        <View style={s.ir}>
          {(ancha || Platform.OS === "web") && (
            <Text style={s.accion}>{esperando ? "Abriendo…" : accion}</Text>
          )}
          <Icono nombre={esperando ? "reloj" : "adelante"} tamano={18} color={tema.acento} />
        </View>
        <View style={s.identidad}>
          <Text style={s.nombre}>{r.nombre}</Text>
          <Text style={s.datos}>{cantidad}</Text>
        </View>
      </Pulsable>
      <View style={s.desplegar}>
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={"Días de entrenamiento, " + actividades}
          style={s.diasFlex}
        >
          {width / fontScale >= 310 ? (
            <View style={s.semana} aria-hidden>
              {dias.map((veces, i) => (
                <View key={i} style={[s.casilla, ancha && s.holgada, veces > 0 && s.activa]}>
                  <Text style={[s.letra, veces > 0 && s.destacada]}>{LETRAS[i]}</Text>
                  {veces > 1 && <View style={s.doble} />}
                </View>
              ))}
            </View>
          ) : (
            <Text style={s.dias}>{actividades}</Text>
          )}
        </View>
        <Pulsable
          accessibilityLabel={(abierta ? "Ocultar detalles de " : "Detalles de ") + r.nombre}
          accessibilityState={{ expanded: abierta }}
          aria-expanded={abierta}
          disabled={bloqueada}
          onPress={() => alternar(r.id)}
          style={s.botonDetalles}
        >
          <View style={s.ir}>
            <Text style={s.accion}>{abierta ? "Ocultar" : "Detalles"}</Text>
            <FlechaDesplegable abierta={abierta} />
          </View>
        </Pulsable>
      </View>
      {abierta && (
        <Aparicion style={s.desglose}>
          {ordenadas.map((sesion, i) => (
            <View key={i} style={s.linea}>
              <Text style={s.dia}>{NOMBRES_DE_DIA[sesion.diaSemana - 1]!.slice(0, 3)}</Text>
              <View style={s.identidad}>
                <Text style={s.sesion}>{sesion.nombre}</Text>
                <Text style={s.datos}>{ejercicios(sesion.ejercicios)}</Text>
              </View>
            </View>
          ))}
          {children}
        </Aparicion>
      )}
    </View>
  )
})

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingHorizontal: 14,
      paddingVertical: 6,
    },
    abrir: {
      flexDirection: "row-reverse",
      alignItems: "center",
      gap: 12,
      paddingVertical: 9,
      borderRadius: 10,
    },
    ajustada: { gap: 6 },
    identidad: { flex: 1, minWidth: 0, gap: 4 },
    nombre: { fontFamily: tema.fuenteBoton, fontSize: 18, color: tema.texto },
    datos: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 14 },
    ir: { flexDirection: "row", alignItems: "center", gap: 4 },
    accion: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    diasFlex: { flexShrink: 1 },
    botonDetalles: { justifyContent: "center", paddingHorizontal: 3, borderRadius: 8 },
    desplegar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
    },
    semana: { flexDirection: "row", gap: 3 },
    casilla: {
      alignItems: "center",
      justifyContent: "center",
      minWidth: 19,
      minHeight: 24,
      borderRadius: 7,
    },
    holgada: { minWidth: 24, minHeight: 27 },
    activa: { backgroundColor: tema.acentoSuave },
    letra: { fontFamily: tema.fuenteTexto, fontSize: 12, color: tema.textoTenue },
    destacada: { fontFamily: tema.fuenteBoton, color: tema.acento },
    doble: {
      position: "absolute",
      bottom: 1,
      height: 2,
      width: 8,
      backgroundColor: tema.acento,
      borderRadius: 2,
    },
    dias: { fontSize: 14, color: tema.textoTenue, fontFamily: tema.fuenteSemi },
    desglose: {
      borderTopColor: tema.borde,
      borderTopWidth: 1,
      paddingTop: 14,
      paddingBottom: 8,
      marginTop: 4,
      gap: 14,
    },
    linea: { flexDirection: "row", gap: 14 },
    dia: {
      minWidth: 34,
      color: tema.acento,
      textTransform: "uppercase",
      fontFamily: tema.fuenteBoton,
      fontSize: 12,
      paddingTop: 3,
    },
    sesion: { color: tema.texto, fontSize: 15, fontFamily: tema.fuenteSemi },
  }),
)
