import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import { Modal } from "../../componentes/modal"
import { SafeAreaView } from "react-native-safe-area-context"
import type { ReactNode } from "react"
import type { EjercicioPrescrito, Prescripcion, ResumenSesion } from "@alpha-omega/shared"

import { MiniaturaEjercicio } from "../../catalogo-ejercicios/miniatura-ejercicio"
import { crearEstilos } from "../../tema"
import { porSecciones } from "../sesion/modelo"
import {
  NOMBRES_DE_DIA,
  cargaDeEjercicio,
  detalleDeEjercicio,
  dosisDeEjercicio,
  minutosDeFinal,
} from "./modelo"
import { Fila, Titulo } from "./piezas"

export type DiaDelPlan = { resumen: ResumenSesion; prescripcion: Prescripcion | null }

/** 1 = lunes … 7 = domingo. */
export function diaDeLaSemana(fecha: string): number {
  return ((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
}

const PARTES = [
  { clave: "calentamiento", texto: "Calentar" },
  { clave: "fuerza", texto: "Fuerza" },
  { clave: "cardio", texto: "Cardio" },
  { clave: "calma", texto: "Calma" },
] as const

/** Pestaña «Rutina»: los días de la semana y lo que toca cada uno. */
export function RutinaDeLaSemana({
  dias,
  elegido,
  elegir,
  hoy,
  verTecnica,
  abrir,
  cerrar,
  contenidoTecnica,
  empezadas = {},
  vistaPrevia = false,
}: {
  dias: DiaDelPlan[]
  elegido: string | null
  elegir: (id: string) => void
  hoy: string
  verTecnica: (ejercicio: EjercicioPrescrito) => void
  abrir: (id: string) => void
  cerrar?: () => void
  contenidoTecnica?: ReactNode
  /** Sesiones sin enviar que ya tienen algo hecho: se ofrece continuar, no empezar. */
  empezadas?: Record<string, boolean>
  vistaPrevia?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const dia =
    dias.find((d) => d.resumen.agenda.id === elegido) ?? (vistaPrevia ? dias[0] : undefined)
  if (dias.length === 0) return <Text style={s.vacio}>No tienes sesiones esta semana.</Text>
  const diasPorFecha = new Map<string, DiaDelPlan[]>()
  for (const sesion of dias) {
    const fecha = sesion.resumen.agenda.fechaActual
    diasPorFecha.set(fecha, [...(diasPorFecha.get(fecha) ?? []), sesion])
  }
  return (
    <View style={s.contenido}>
      <View style={s.dias} accessibilityLabel="Días de la semana">
        {[...diasPorFecha].map(([fecha, sesiones]) => (
          <View key={fecha} style={s.grupoDia}>
            <Text accessibilityRole="header" style={s.tituloDia}>
              {NOMBRES_DE_DIA[diaDeLaSemana(fecha) - 1]}
            </Text>
            {sesiones.map((d) => {
              const activo = d === dia
              return (
                <View key={d.resumen.agenda.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: activo }}
                    accessibilityLabel={`${NOMBRES_DE_DIA[diaDeLaSemana(fecha) - 1]}: ${d.resumen.nombre}${d.resumen.enviadoEn !== null ? ", hecha" : ""}`}
                    onPress={() => elegir(d.resumen.agenda.id)}
                    style={[s.dia, activo && s.diaActivo]}
                  >
                    <Text style={[s.textoDia, activo && s.textoDiaActivo]}>{d.resumen.nombre}</Text>
                    {d.resumen.enviadoEn !== null && <View style={s.hecho} />}
                  </Pressable>
                  {activo && (
                    <DetalleSesion
                      dia={d}
                      hoy={hoy}
                      verTecnica={verTecnica}
                      abrir={abrir}
                      cerrar={cerrar}
                      contenidoTecnica={contenidoTecnica}
                      empezada={empezadas[d.resumen.agenda.id] === true}
                      vistaPrevia={vistaPrevia}
                    />
                  )}
                </View>
              )
            })}
          </View>
        ))}
      </View>
    </View>
  )
}

function DetalleSesion({
  dia,
  hoy,
  verTecnica,
  abrir,
  cerrar,
  contenidoTecnica,
  empezada,
  vistaPrevia,
}: {
  dia: DiaDelPlan
  hoy: string
  verTecnica: (ejercicio: EjercicioPrescrito) => void
  abrir: (id: string) => void
  cerrar?: () => void
  contenidoTecnica?: ReactNode
  empezada: boolean
  vistaPrevia: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const { resumen, prescripcion } = dia
  const accion = vistaPrevia
    ? "Probar registro"
    : resumen.enviadoEn !== null
      ? "Ver resumen"
      : empezada
        ? "Continuar"
        : "Empezar"
  const numero = diaDeLaSemana(resumen.agenda.fechaActual)
  const contenido = (
    <View style={[s.contenidoDetalle, vistaPrevia && s.previa]}>
      {!vistaPrevia && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar detalle"
          onPress={cerrar}
          style={s.cerrarDetalle}
        >
          <Text style={s.textoDia}>Cerrar</Text>
        </Pressable>
      )}
      {!vistaPrevia && (
        <View style={s.cabecera}>
          <Text style={s.nombreDia}>
            {NOMBRES_DE_DIA[numero - 1]}
            {resumen.agenda.fechaActual === hoy ? " · hoy" : ""}
            {resumen.enviadoEn !== null ? " · hecha" : ""}
          </Text>
          <Text style={s.nombre} accessibilityRole="header">
            {resumen.nombre}
          </Text>
        </View>
      )}
      <PautaDelDia prescripcion={prescripcion} elegir={verTecnica} accion="Ver técnica" />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${accion} ${resumen.nombre}`}
        onPress={() => abrir(resumen.agenda.id)}
        style={({ pressed }) => [s.abrir, vistaPrevia && s.probar, pressed && s.pulsado]}
      >
        <Text style={[s.textoAbrir, vistaPrevia && s.carga]}>{accion}</Text>
      </Pressable>
    </View>
  )
  if (vistaPrevia) return contenido
  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={cerrar}
      {...(Platform.OS === "web" ? { "aria-label": resumen.nombre } : {})}
    >
      <SafeAreaView style={s.pantallaDetalle}>
        <ScrollView>{contenido}</ScrollView>
      </SafeAreaView>
      {contenidoTecnica}
    </Modal>
  )
}

/** El cliente, el entrenador y la prueba del plan leen las mismas pautas. */
export function PautaDelDia({
  prescripcion,
  elegir,
  accion,
}: {
  prescripcion: Prescripcion | null
  elegir: (ejercicio: EjercicioPrescrito) => void
  accion: string
}): React.JSX.Element {
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const conImagen = width >= 360 && fontScale <= 1.35
  const partes = prescripcion?.partes
  const minutos = (clave: (typeof PARTES)[number]["clave"]): string | undefined => partes?.[clave]
  return (
    <>
      {partes && PARTES.some((p) => minutos(p.clave)) && (
        <View style={s.partes}>
          {PARTES.filter((p) => minutos(p.clave)).map((p) => (
            <View
              key={p.clave}
              style={s.parte}
              accessible
              accessibilityLabel={`${p.texto}: ${minutos(p.clave)} minutos`}
            >
              <Text style={s.minutos}>
                {minutos(p.clave)}
                <Text style={s.min}> min</Text>
              </Text>
              <Text style={s.etiquetaParte}>{p.texto}</Text>
            </View>
          ))}
        </View>
      )}
      {prescripcion?.nota && <Text style={s.nota}>{prescripcion.nota}</Text>}
      {prescripcion === null ? (
        <Text style={s.vacio}>Sin conexión: abre la sesión cuando vuelvas a tener red.</Text>
      ) : (
        porSecciones(prescripcion).map((grupo) => {
          const titulo =
            grupo.seccion === "calentamiento"
              ? "Calentamiento"
              : grupo.seccion === "principal"
                ? "Parte principal"
                : grupo.seccion === "circuito"
                  ? (prescripcion.circuito?.nombre ?? "Circuito")
                  : "Final"
          const derecha =
            grupo.seccion === "calentamiento"
              ? partes?.calentamiento
              : grupo.seccion === "principal"
                ? partes?.fuerza
                : grupo.seccion === "final"
                  ? minutosDeFinal(partes)
                  : null
          return (
            <View key={grupo.seccion} style={s.seccion}>
              <Titulo
                grande
                derecha={
                  grupo.seccion === "circuito"
                    ? prescripcion.circuito
                      ? `${prescripcion.circuito.vueltas} vueltas`
                      : null
                    : derecha
                      ? `${derecha} min`
                      : null
                }
              >
                {titulo}
              </Titulo>
              <View>
                {grupo.ejercicios.map((ejercicio, n) => {
                  const detalle = detalleDeEjercicio(ejercicio)
                  const carga = cargaDeEjercicio(ejercicio)
                  const alternativas = ejercicio.alternativas ?? []
                  const textoAlternativas =
                    alternativas.length > 0 ? `Alternativas: ${alternativas.join(", ")}` : null
                  return (
                    <Pressable
                      key={ejercicio.id}
                      accessibilityRole="button"
                      accessibilityLabel={
                        Platform.OS === "web"
                          ? undefined
                          : `${ejercicio.nombre}, ${dosisDeEjercicio(ejercicio)}${detalle ? `, ${detalle}` : ""}${carga ? `, ${carga}` : ""}${ejercicio.nota ? `. ${ejercicio.nota}` : ""}${textoAlternativas ? `. ${textoAlternativas}` : ""}. ${accion}`
                      }
                      accessibilityHint={accion}
                      onPress={() => elegir(ejercicio)}
                    >
                      <Fila primera={n === 0}>
                        {conImagen && <MiniaturaEjercicio nombre={ejercicio.nombre} compacta />}
                        <Text style={s.numero}>{n + 1}</Text>
                        <View style={s.textosEjercicio}>
                          <Text style={s.ejercicio}>{ejercicio.nombre}</Text>
                          {ejercicio.nota && <Text style={s.notaEjercicio}>{ejercicio.nota}</Text>}
                          {textoAlternativas && (
                            <Text style={s.notaEjercicio}>{textoAlternativas}</Text>
                          )}
                        </View>
                        <View style={s.dosis}>
                          <Text style={s.textoDosis}>{dosisDeEjercicio(ejercicio)}</Text>
                          {carga && <Text style={s.carga}>{carga}</Text>}
                          {detalle && <Text style={s.detalle}>{detalle}</Text>}
                        </View>
                      </Fila>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          )
        })
      )}
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenido: { gap: 24 },
    pantallaDetalle: { flex: 1, backgroundColor: tema.fondo },
    contenidoDetalle: { gap: 24, padding: 20 },
    previa: { paddingHorizontal: 0, paddingVertical: 12, gap: 16 },
    probar: { backgroundColor: tema.acentoSuave, borderColor: tema.acentoSuave },
    carga: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14 },
    cerrarDetalle: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
    vacio: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 22 },
    dias: { gap: 20 },
    grupoDia: { gap: 4 },
    tituloDia: { ...tipo.titulo, color: tema.texto },
    dia: {
      minHeight: 52,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    diaActivo: { borderBottomColor: tema.acento },
    textoDia: { ...tipo.fila, color: tema.texto, flex: 1 },
    textoDiaActivo: { color: tema.acento },
    hecho: {
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: tema.exito,
    },
    cabecera: { gap: 2 },
    nombreDia: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      fontSize: 13,
      textTransform: "uppercase",
      letterSpacing: 0.6,
    },
    nombre: { ...tipo.titulo, color: tema.acento },
    partes: { flexDirection: "row", gap: 8 },
    parte: {
      flex: 1,
      paddingVertical: 10,
      alignItems: "center",
      gap: 2,
    },
    minutos: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 17 },
    min: { fontSize: 12 },
    etiquetaParte: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12 },
    nota: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    seccion: { gap: 12 },
    numero: {
      width: 18,
      color: tema.acento,
      fontFamily: tema.fuenteBoton,
      fontSize: 13,
      marginTop: 2,
    },
    textosEjercicio: { flex: 1, gap: 2 },
    ejercicio: {
      color: tema.texto,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      lineHeight: 21,
    },
    notaEjercicio: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 18,
    },
    dosis: { alignItems: "flex-end", gap: 2, maxWidth: "45%" },
    textoDosis: {
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 15,
      textAlign: "right",
    },
    detalle: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 12,
      textAlign: "right",
    },
    abrir: {
      minHeight: 48,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    pulsado: { opacity: 0.8 },
    textoAbrir: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
  }),
)
