import type { ReactNode } from "react"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { MiniaturaEjercicio } from "../../catalogo-ejercicios/miniatura-ejercicio"
import { Avance } from "../../componentes/avance"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, useTema } from "../../tema"
import { imagenDeEjercicio } from "../sesion/imagenes-ejercicio"
import { NOMBRES_DE_DIA } from "./modelo"
import type { DiaDelPlan } from "./rutina"

export function diaDeLaSemana(fecha: string): number {
  return ((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
}

export function detalleDeSesion(dia: DiaDelPlan): string {
  const ejercicios = dia.prescripcion?.ejercicios
  if (!ejercicios?.length) return ""
  const series = ejercicios.reduce((s, e) => s + e.series.length, 0)
  return [
    ejercicios.length === 1 ? "1 ejercicio" : ejercicios.length + " ejercicios",
    series === 1 ? "1 serie" : series + " series",
  ].join(" · ")
}

/** Dos días pueden empezar por el mismo ejercicio. Solo se eligen movimientos
 * que figuran en la pauta. Si no hay imagen, MiniaturaEjercicio resuelve el material. */
export function portadasDeSemana(dias: DiaDelPlan[]): Map<string, string> {
  const usadas = new Set<string>()
  const portadas = new Map<string, string>()
  for (const { resumen, prescripcion } of dias) {
    const ejercicios = prescripcion?.ejercicios
    if (!ejercicios?.length) continue
    const principales = ejercicios.filter((e) => !e.seccion || e.seccion === "principal")
    const opciones = principales.length ? principales : ejercicios
    const foto =
      opciones.find((e) => !usadas.has(e.ejercicioId) && imagenDeEjercicio(e.nombre, true)) ??
      opciones.find((e) => imagenDeEjercicio(e.nombre, true)) ??
      opciones.find((e) => !usadas.has(e.ejercicioId)) ??
      opciones[0]!
    usadas.add(foto.ejercicioId)
    portadas.set(resumen.agenda.id, foto.nombre)
  }
  return portadas
}

export function DiasDeRutina({
  dias,
  actual,
  elegir,
  hoy,
  empezadas,
  vistaPrevia,
  detalle,
}: {
  dias: DiaDelPlan[]
  actual: DiaDelPlan | undefined
  elegir: (id: string) => void
  hoy: string
  empezadas: Record<string, boolean>
  vistaPrevia: boolean
  detalle: ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const { width, fontScale } = useWindowDimensions()
  const sencilla = width < 315 || fontScale > 1.3
  const portadas = sencilla ? null : portadasDeSemana(dias)
  const porFecha = new Map<string, DiaDelPlan[]>()
  let hechas = 0
  for (const dia of dias) {
    const fecha = dia.resumen.agenda.fechaActual
    const grupo = porFecha.get(fecha)
    if (grupo) grupo.push(dia)
    else porFecha.set(fecha, [dia])
    if (dia.resumen.enviadoEn) hechas++
  }
  return (
    <View style={s.lista} accessibilityLabel="Días de la semana">
      {!vistaPrevia && dias.length > 1 && (
        <View
          style={s.balance}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Sesiones completadas"
          accessibilityValue={{
            min: 0,
            max: dias.length,
            now: hechas,
            text: `${hechas} de ${dias.length}`,
          }}
        >
          <Text style={s.pie}>
            {hechas} de {dias.length} completadas
          </Text>
          <View style={s.linea}>
            <Avance crecer actual={hechas} total={dias.length} />
          </View>
        </View>
      )}
      {[...porFecha].map(([fecha, sesiones]) => {
        const nombreDia = NOMBRES_DE_DIA[diaDeLaSemana(fecha) - 1]!
        const hoyMismo = fecha === hoy
        return (
          <View key={fecha} style={s.grupo}>
            {sesiones.map((d, i) => {
              const { resumen, prescripcion } = d
              const enviada = !!resumen.enviadoEn
              const curso = !enviada && !!empezadas[resumen.agenda.id]
              const activo = actual === d
              const portada = portadas?.get(resumen.agenda.id)
              const detalleSesion = detalleDeSesion(d)
              const repetida = sesiones.some((x) => x !== d && x.resumen.nombre === resumen.nombre)
              const numero = repetida ? ` · ${i + 1} de ${sesiones.length}` : ""
              const estado = enviada ? ", hecha" : curso ? ", en curso" : ""
              return (
                <View key={resumen.agenda.id}>
                  <View style={s.fila}>
                    {i === 0 ? (
                      <View style={[s.dia, hoyMismo && s.hoy]}>
                        <Text
                          accessibilityRole="header"
                          accessibilityLabel={nombreDia}
                          style={[s.semana, hoyMismo && s.enfasis]}
                        >
                          {nombreDia.slice(0, 3)}
                        </Text>
                        <Text style={[s.numero, hoyMismo && s.enfasis]}>
                          {Number(fecha.slice(-2))}
                        </Text>
                      </View>
                    ) : (
                      <View style={s.columna} aria-hidden />
                    )}
                    <Pulsable
                      accessibilityLabel={
                        Platform.OS === "web"
                          ? undefined
                          : `${nombreDia}: ${resumen.nombre}${numero}${estado}`
                      }
                      accessibilityHint={`${detalleSesion}. ${vistaPrevia ? "Muestra la pauta de este día" : "Abre los ejercicios de la sesión"}`}
                      accessibilityState={{ expanded: activo }}
                      onPress={() => elegir(resumen.agenda.id)}
                      style={[s.sesion, i > 0 && s.separada, activo && s.activa]}
                    >
                      {Platform.OS === "web" && <Text style={s.soloLectura}>{nombreDia}: </Text>}
                      {portada && <MiniaturaEjercicio nombre={portada} compacta />}
                      <View style={s.textos}>
                        <Text style={[s.nombre, activo && s.enfasis]}>
                          {resumen.nombre}
                          {numero}
                        </Text>
                        {!!prescripcion && <Text style={s.pie}>{detalleSesion}</Text>}
                        {curso && <Text style={s.curso}>En curso</Text>}
                      </View>
                      {enviada ? (
                        <View style={s.completa}>
                          {Platform.OS === "web" && <Text style={s.soloLectura}>Hecha</Text>}
                          <Icono nombre="hecho" color={tema.exito} tamano={16} />
                        </View>
                      ) : (
                        <Icono
                          nombre="adelante"
                          color={curso ? tema.acento : tema.textoTenue}
                          tamano={18}
                        />
                      )}
                    </Pulsable>
                  </View>
                  {activo && vistaPrevia && detalle}
                </View>
              )
            })}
          </View>
        )
      })}
      {!vistaPrevia && detalle}
    </View>
  )
}
const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    lista: { gap: 0 },
    soloLectura: { position: "absolute", overflow: "hidden", width: 1, height: 1, opacity: 0 },
    balance: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      marginBottom: 8,
      flexWrap: "wrap",
    },
    linea: {
      height: 4,
      flex: 1,
      minWidth: 32,
      borderRadius: 4,
      backgroundColor: tema.borde,
      overflow: "hidden",
    },
    grupo: { borderBottomWidth: 1, borderBottomColor: tema.borde },
    fila: { flexDirection: "row", alignItems: "center", gap: 10 },
    dia: {
      minHeight: 54,
      width: 43,
      justifyContent: "center",
      alignItems: "center",
      gap: 2,
      borderRadius: 12,
    },
    hoy: { backgroundColor: tema.acentoSuave },
    columna: { width: 43 },
    semana: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      textTransform: "uppercase",
      fontSize: 12,
      lineHeight: 16,
    },
    numero: { color: tema.texto, fontFamily: tema.fuentePortada, fontSize: 23, lineHeight: 28 },
    sesion: {
      flex: 1,
      minHeight: 84,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 16,
      paddingRight: 2,
    },
    activa: { backgroundColor: tema.acentoSuave, paddingHorizontal: 8, borderRadius: 12 },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
    textos: { flex: 1, gap: 3 },
    nombre: { ...tipo.fila, color: tema.texto },
    pie: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 18,
      flexShrink: 1,
    },
    curso: { color: tema.acento, fontFamily: tema.fuenteSemi, fontSize: 13, lineHeight: 18 },
    enfasis: { color: tema.acento },
    completa: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.exitoSuave,
    },
  }),
)
