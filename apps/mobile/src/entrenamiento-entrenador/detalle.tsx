import { useCallback, useEffect, useMemo, useRef, useState, memo } from "react"
import { useRouter } from "expo-router"
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import type { ApiEntrenamiento } from "../entrenamiento/api"
import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { espacio, crearEstilos, useTema } from "../tema"
import { useRevisionSesion } from "./use-revision-sesion"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { Avance } from "../componentes/avance"
import { Pulsable } from "../componentes/pulsable"
import { textoDeResumen } from "./ficha-modelo"
import { resumenRevision } from "./resumen-revision"
import type { EstadoComentario } from "./comentarios-revision"
import { PautaPendiente } from "./pauta-pendiente"
import { EjerciciosRevision } from "./ejercicios-revision"

const Ejercicios = memo(EjerciciosRevision)
const diaDeSesion = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})
function useSalidaDeComentarios(activa: boolean) {
  const estados = useRef(new Map<string | null, EstadoComentario>())
  const [estado, cambiar] = useState<EstadoComentario>("limpio")
  const avisar = useCallback((id: string | null, actual: EstadoComentario) => {
    const lista = estados.current
    if (actual === "limpio") lista.delete(id)
    else lista.set(id, actual)
    cambiar(
      !lista.size ? "limpio" : [...lista.values()].includes("pendiente") ? "pendiente" : "borrador",
    )
  }, [])
  useEffect(() => {
    if (activa) return
    estados.current.clear()
    cambiar("limpio")
  }, [activa])
  const { proteger, proteccion } = useSalidaProtegida(
    activa && estado !== "limpio",
    estado === "pendiente"
      ? {
          titulo: "¿Salir con un envío pendiente?",
          texto:
            "El comentario podría llegar aunque salgas. Se perderán los demás borradores de esta sesión.",
          confirmar: "Salir de la sesión",
          cancelar: "Seguir aquí",
        }
      : {
          titulo: "¿Salir sin enviar?",
          texto: "Se perderán los comentarios que aún no hayas enviado.",
          confirmar: "Salir sin enviar",
          cancelar: "Seguir escribiendo",
        },
  )
  return { avisar, proteger, proteccion }
}

type Propiedades = {
  id: string
  api: ApiEntrenamiento
  nombreCliente?: string
  marca?: string
  prescrito?: string
  salir?: () => void
  nuevoId?: () => string
}

export function DetalleEntrenador(props: Propiedades): React.JSX.Element {
  return <RevisionSesion key={props.id} {...props} />
}

function RevisionSesion({
  id,
  api,
  nombreCliente,
  marca,
  prescrito,
  salir,
  nuevoId,
}: Propiedades): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const router = useRouter()
  const { sesion, resultado, apoyo, error, retirarAcceso, reintentar, reintentando } =
    useRevisionSesion(id, api)
  const volver = (): void => {
    if (salir) return salir()
    if (router.canGoBack()) router.back()
    else router.replace("/cartera")
  }
  const fecha = sesion && diaDeSesion.format(new Date(`${sesion.agenda.fechaActual}T00:00:00Z`))
  const indice = useMemo(() => (resultado ? resumenRevision(resultado) : undefined), [resultado])
  const { avisar, proteger, proteccion } = useSalidaDeComentarios(!!resultado)
  // Solo las API anteriores necesitan el nombre recibido de la pantalla de origen.
  const nombreVisible = sesion ? sesion.nombreCliente || nombreCliente?.trim() || "Cliente" : ""
  const resumen =
    resultado &&
    indice &&
    textoDeResumen(resultado, indice.hechas, indice.total).replace(
      /^0 min(?= · |$)/,
      "Menos de 1 min",
    )
  return (
    <SafeAreaView edges={["left", "right"]} style={s.pantalla}>
      <KeyboardAvoidingView
        style={s.pantalla}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={s.barraSuperior}>
          <Pulsable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={() => proteger(volver)}
            style={s.volver}
          >
            <Icono nombre="atras" tamano={20} color={tema.texto} />
          </Pulsable>
          <Text style={[s.tenue, s.cliente]} numberOfLines={2}>
            {nombreVisible}
          </Text>
        </View>
        <ScrollView
          style={s.pantalla}
          contentContainerStyle={s.contenido}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={cierreAlDesplazar}
        >
          {error !== "" && (
            <View>
              <AvisoDeError mensaje={error} />
              <BotonEnlace texto="Reintentar" ocupado={reintentando} onPress={reintentar} />
            </View>
          )}
          {sesion ? (
            <View style={s.sesion}>
              <View style={s.cabecera}>
                <Text style={s.titulo} accessibilityRole="header">
                  {sesion.prescripcion.nombre}
                </Text>
                <Text style={s.tenue}>
                  {[fecha, !sesion.enviadoEn ? "Pendiente de envío" : resumen]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {indice && indice.total > 0 && (
                  <View style={s.avance}>
                    <Avance actual={indice.hechas} total={indice.total} />
                  </View>
                )}
              </View>
              {resultado?.notas && <Text style={s.nota}>«{resultado.notas}»</Text>}
              {resultado ? (
                <Ejercicios
                  indice={indice}
                  avisar={avisar}
                  resultado={resultado}
                  apoyo={apoyo}
                  marca={marca}
                  prescrito={prescrito}
                  clienteId={sesion.agenda.clienteId}
                  nombreCliente={nombreVisible}
                  api={api}
                  nuevoId={nuevoId}
                  sinAcceso={retirarAcceso}
                />
              ) : sesion.enviadoEn ? (
                <EsqueletoRevision />
              ) : null}
              {sesion.permiteAjuste && (
                <BotonEnlace
                  texto="Ajustar esta sesión"
                  onPress={() =>
                    router.push({ pathname: "/entrenador/sesion/[id]/ajustar", params: { id } })
                  }
                />
              )}
              {!sesion.enviadoEn && !resultado && (
                <PautaPendiente
                  key={sesion.revisionPrescripcion}
                  prescripcion={sesion.prescripcion}
                />
              )}
            </View>
          ) : (
            !error && <EsqueletoRevision />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {proteccion}
    </SafeAreaView>
  )
}

function EsqueletoRevision(): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.sesion} accessibilityLabel="Cargando sesión" accessibilityState={{ busy: true }}>
      <GrupoEsqueletos>
        <Esqueleto ancho="70%" alto={38} />
        {[0, 1, 2].map((n) => (
          <View key={n} style={s.bloqueEsqueleto}>
            <Esqueleto ancho="55%" alto={24} />
            {[0, 1, 2].map((serie) => (
              <Esqueleto key={serie} alto={44} />
            ))}
          </View>
        ))}
      </GrupoEsqueletos>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1 },
    avance: { height: 3, backgroundColor: tema.borde, borderRadius: 2, overflow: "hidden" },
    barraSuperior: {
      maxWidth: 820,
      width: "100%",
      alignSelf: "center",
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
      paddingHorizontal: espacio[20],
    },
    volver: {
      width: 44,
      height: 44,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: 22,
      backgroundColor: tema.superficie,
    },
    contenido: {
      padding: espacio[20],
      paddingTop: espacio[12],
      gap: espacio[24],
      maxWidth: 820,
      width: "100%",
      alignSelf: "center",
    },
    sesion: { gap: espacio[24] },
    cliente: { flex: 1, color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 15 },
    cabecera: { gap: espacio[8] },
    titulo: { ...tipo.tituloPantalla, color: tema.texto },
    tenue: { ...tipo.secundario, ...tipo.cifras },
    nota: { ...tipo.cuerpo, color: tema.textoSecundario },
    bloqueEsqueleto: { marginTop: espacio[24], gap: espacio[8] },
  }),
)
