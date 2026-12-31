import { Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native"
import type { ResumenSesion } from "@alpha-omega/shared"

import fuerza from "../../assets/color/preparacion.jpg"
import potencia from "../../assets/potencia.webp"
import { Avance } from "../componentes/avance"
import { FotoPortada } from "../componentes/foto-portada"
import { useAccionHoy } from "../componentes/accion-hoy"
import { crearEstilos, oscuro, ContextoTema, marca, topeDeLetra } from "../tema"
import { BotonPrincipal } from "../componentes/botones"
import { Pulsable } from "../componentes/pulsable"
import { fechaLegible } from "./fechas"

/** La sesión de hoy y su acción principal. */
export function TarjetaHoy({
  sesion,
  semana,
  sinSesion,
  hoy,
  abrir,
  empezada = false,
  siguiente,
  pendienteDesde,
}: {
  semana?: { hechas: number; total: number }
  sesion: ResumenSesion | undefined
  /** Qué decir si hoy no hay nada pendiente. */
  sinSesion: string
  hoy: string
  abrir: (id: string) => void
  empezada?: boolean
  /** Debajo del título cuando no hay sesión: la próxima, o el motivo. */
  siguiente?: string
  /** Fecha en la que tocaba, si la sesión ofrecida se quedó atrasada. */
  pendienteDesde?: string
}): React.JSX.Element {
  const s = useEstilos()
  const { width } = useWindowDimensions()
  const portada = Boolean(sesion && semana)
  const nombre = sesion?.nombre ?? sinSesion
  const accion = sesion?.enviadoEn ? "Ver resumen" : empezada ? "Continuar" : "Empezar"
  useAccionHoy(
    sesion?.agenda.id,
    (sesion?.enviadoEn ? "Resumen de " : "Sesión · ") + nombre,
    sesion?.enviadoEn ? "Resumen" : "Sesión",
  )
  const estado = sesion?.enviadoEn
    ? "Sesión completada"
    : sesion && empezada
      ? "En curso"
      : pendienteDesde
        ? "Pendiente"
        : sesion
          ? "Tu entrenamiento"
          : "Tu agenda"
  return (
    <View style={[s.destacado, portada && s.portada]}>
      {portada && <FotoPortada fuente={empezada || sesion?.enviadoEn ? potencia : fuerza} />}
      <View style={[s.cuerpo, portada && s.conFoto, portada && width >= 720 && s.panoramica]}>
        <View style={s.bloque}>
          <Text style={[s.etiqueta, portada && s.oro]}>{estado}</Text>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={portada ? topeDeLetra.titular : undefined}
            style={[s.nombre, portada && s.tituloFoto, portada && width < 365 && s.tituloEstrecho]}
          >
            {nombre}
          </Text>
          {!sesion && <Text style={s.detalle}>{siguiente ?? fechaLegible(hoy)}</Text>}
          {sesion && pendienteDesde && (
            <Text style={[s.detalle, portada && s.blanco]}>
              {empezada ? "Sesión del" : "Pendiente desde el"} {fechaLegible(pendienteDesde)}
            </Text>
          )}
        </View>
        {(sesion || (semana && semana.total > 0)) && (
          <View style={s.acciones}>
            {sesion && (
              <ContextoTema.Provider value={oscuro}>
                <View style={portada && s.accion}>
                  <BotonPrincipal
                    flecha
                    acabado={portada ? "marfil" : undefined}
                    etiquetaAccesible={accion + " " + nombre}
                    texto={accion}
                    onPress={() => abrir(sesion.agenda.id)}
                    sinMargen
                  />
                </View>
              </ContextoTema.Provider>
            )}
            {semana && semana.total > 0 && (
              <View style={s.resumen}>
                <Text
                  style={[s.progreso, portada && s.blanco]}
                  accessibilityLabel={
                    semana.hechas + " de " + semana.total + " sesiones completadas esta semana"
                  }
                >
                  {semana.hechas} / {semana.total} esta semana
                </Text>
                {portada && (
                  <ContextoTema.Provider value={oscuro}>
                    <View style={s.pista} aria-hidden>
                      <Avance crecer actual={semana.hechas} total={semana.total} />
                    </View>
                  </ContextoTema.Provider>
                )}
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  )
}
/** Una sesión de días anteriores que sigue sin hacerse: se ofrece, no se esconde. */
export function SesionAtrasada({
  sesion,
  abrir,
  empezada = false,
}: {
  sesion: ResumenSesion
  empezada?: boolean
  abrir: (id: string) => void
}): React.JSX.Element {
  const s = useEstilos()
  const desde = fechaLegible(sesion.agenda.fechaActual)
  const accion = empezada ? "Continuar" : "Empezar"
  return (
    <Pulsable
      accessibilityRole="button"
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : `${accion} ${sesion.nombre}, pendiente desde el ${desde}`
      }
      onPress={() => abrir(sesion.agenda.id)}
      style={s.atrasada}
    >
      <View style={s.textosAtrasada}>
        <Text numberOfLines={1} style={s.nombreAtrasada}>
          {sesion.nombre}
        </Text>
        <Text style={s.detalleAtrasada}>Pendiente desde el {desde}</Text>
      </View>
      <Text style={s.accionAtrasada}>{accion}</Text>
    </Pulsable>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    portada: { backgroundColor: oscuro.tema.fondo, marginHorizontal: -20, borderRadius: 0 },
    conFoto: { minHeight: 290, justifyContent: "flex-end", gap: 24 },
    panoramica: { minHeight: 350 },
    tituloFoto: {
      color: oscuro.tema.texto,
      fontFamily: tema.fuentePortada,
      fontSize: 52,
      lineHeight: 57,
      maxWidth: "79%",
      letterSpacing: -0.6,
    },
    tituloEstrecho: { fontSize: 43, lineHeight: 48 },
    blanco: { color: oscuro.tema.texto },
    oro: { color: marca.marfil },
    destacado: { borderRadius: 16, backgroundColor: tema.superficie, padding: 20 },
    cuerpo: { gap: 18 },
    acciones: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      flexWrap: "wrap",
    },
    accion: { minWidth: 164, maxWidth: "100%" },
    bloque: { gap: 10 },
    etiqueta: { ...tipo.micro, color: tema.acento },
    resumen: { gap: 6, maxWidth: "100%" },
    pista: {
      height: 3,
      backgroundColor: "rgba(255,255,255,0.28)",
      borderRadius: 3,
      overflow: "hidden",
    },
    progreso: { ...tipo.secundario, ...tipo.cifras, fontFamily: tema.fuenteSemi },
    nombre: { ...tipo.tituloPantalla, color: tema.texto },
    detalle: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 16 },
    atrasada: {
      minHeight: 64,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tema.avisoBorde,
      backgroundColor: tema.superficie,
      paddingHorizontal: 16,
      paddingVertical: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    textosAtrasada: { flex: 1, gap: 2 },
    nombreAtrasada: { ...tipo.fila, color: tema.texto },
    detalleAtrasada: { ...tipo.secundario, color: tema.aviso },
    accionAtrasada: { ...tipo.fila, color: tema.acento },
  }),
)
