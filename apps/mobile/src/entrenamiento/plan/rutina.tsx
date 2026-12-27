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
import { crearEstilos, useTema } from "../../tema"
import { Aparicion } from "../../componentes/aparicion"
import { BotonPrincipal } from "../../componentes/botones"
import { Pulsable } from "../../componentes/pulsable"
import { Icono } from "../../componentes/iconos"
import { DiasDeRutina, detalleDeSesion, diaDeLaSemana } from "./dias-rutina"
export { diaDeLaSemana } from "./dias-rutina"
import { porSecciones } from "../sesion/modelo"
import {
  NOMBRES_DE_DIA,
  fechaCorta,
  cargaDeEjercicio,
  detalleDeEjercicio,
  dosisDeEjercicio,
  minutosDeFinal,
} from "./modelo"
import { Fila, Titulo } from "./piezas"

export type DiaDelPlan = { resumen: ResumenSesion; prescripcion: Prescripcion | null }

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
  const detalle = dia ? (
    <DetalleSesion
      dia={dia}
      hoy={hoy}
      verTecnica={verTecnica}
      abrir={abrir}
      cerrar={cerrar}
      contenidoTecnica={contenidoTecnica}
      empezada={empezadas[dia.resumen.agenda.id] === true}
      vistaPrevia={vistaPrevia}
      key={dia.resumen.agenda.id}
    />
  ) : null
  return (
    <DiasDeRutina
      dias={dias}
      actual={dia}
      elegir={elegir}
      hoy={hoy}
      empezadas={empezadas}
      vistaPrevia={vistaPrevia}
      detalle={detalle}
    />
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
  const { tema } = useTema()
  const { resumen, prescripcion } = dia
  const accion = vistaPrevia
    ? "Probar registro"
    : resumen.enviadoEn !== null
      ? "Ver resumen"
      : empezada
        ? "Continuar"
        : "Empezar"
  const numero = diaDeLaSemana(resumen.agenda.fechaActual)
  const detalle = (
    <PautaDelDia prescripcion={prescripcion} elegir={verTecnica} accion="Ver técnica" />
  )
  if (vistaPrevia)
    return (
      <View style={s.previa}>
        {detalle}
        <Pulsable
          onPress={() => abrir(resumen.agenda.id)}
          accessibilityLabel={`${accion} ${resumen.nombre}`}
          style={s.probar}
        >
          <Text style={s.carga}>{accion}</Text>
        </Pulsable>
      </View>
    )
  return (
    <Modal
      visible
      animationType="none"
      onRequestClose={cerrar}
      {...(Platform.OS === "web" ? { "aria-label": resumen.nombre } : {})}
    >
      <SafeAreaView style={s.pantallaDetalle}>
        <View style={s.limite}>
          <View style={s.barra}>
            <Pulsable accessibilityLabel="Cerrar detalle" onPress={cerrar} style={s.cerrarDetalle}>
              <Icono nombre="atras" color={tema.texto} tamano={23} />
            </Pulsable>
            <Text style={s.nombreDia}>
              {NOMBRES_DE_DIA[numero - 1]}
              {resumen.agenda.fechaActual === hoy ? " · hoy" : ""}
              {resumen.enviadoEn !== null ? " · hecha" : ""}
            </Text>
            <Text style={s.fecha}>{fechaCorta(resumen.agenda.fechaActual)}</Text>
          </View>
          <ScrollView style={s.scroll} contentContainerStyle={s.interior}>
            <Aparicion style={s.contenidoDetalle}>
              <View style={s.cabecera}>
                <Text style={s.nombre} accessibilityRole="header">
                  {resumen.nombre}
                </Text>
                {!!prescripcion && (
                  <Text style={s.estadisticas}>
                    {detalleDeSesion(dia)}
                    {prescripcion.duracion ? " · " + prescripcion.duracion : ""}
                  </Text>
                )}
              </View>
              {detalle}
            </Aparicion>
          </ScrollView>
          <View style={s.accion}>
            <BotonPrincipal
              texto={accion}
              flecha
              sinMargen
              etiquetaAccesible={`${accion} ${resumen.nombre}`}
              onPress={() => abrir(resumen.agenda.id)}
            />
          </View>
        </View>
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

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    pantallaDetalle: { flex: 1, backgroundColor: tema.fondo },
    limite: { flex: 1, width: "100%", maxWidth: 730, alignSelf: "center" },
    barra: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    cerrarDetalle: {
      width: 44,
      minHeight: 44,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 14,
    },
    nombreDia: {
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 15,
      lineHeight: 20,
      flex: 1,
      textTransform: "capitalize",
    },
    fecha: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 20,
      paddingRight: 8,
    },
    scroll: { flex: 1 },
    interior: { padding: 20, paddingBottom: 28 },
    contenidoDetalle: { gap: 22 },
    previa: { gap: 16, paddingVertical: 16 },
    accion: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    probar: {
      backgroundColor: tema.acentoSuave,
      minHeight: 48,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
    },
    carga: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14 },
    vacio: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 22 },
    cabecera: { gap: 6 },
    nombre: {
      fontFamily: tema.fuentePortada,
      color: tema.texto,
      fontSize: 32,
      lineHeight: 39,
      textTransform: "uppercase",
    },
    estadisticas: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 20,
    },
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
  }),
)
