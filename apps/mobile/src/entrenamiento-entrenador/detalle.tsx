import { useRouter } from "expo-router"
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import type { ApiEntrenamiento } from "../entrenamiento/api"
import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { espacio, crearEstilos, useTema } from "../tema"
import { useRevisionSesion } from "./use-revision-sesion"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { resumenDeResultado } from "./ficha-modelo"
import { PautaPendiente } from "./pauta-pendiente"
import { EjerciciosRevision } from "./ejercicios-revision"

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
  const fecha =
    sesion &&
    new Intl.DateTimeFormat("es-ES", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${sesion.agenda.fechaActual}T00:00:00Z`))
  // Solo las API anteriores necesitan el nombre recibido de la pantalla de origen.
  const nombreVisible = sesion ? sesion.nombreCliente || nombreCliente?.trim() || "Cliente" : ""
  const resumen = resultado && resumenDeResultado(resultado)
  return (
    <SafeAreaView edges={["left", "right"]} style={s.pantalla}>
      <KeyboardAvoidingView
        style={s.pantalla}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={s.barraSuperior}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={volver}
            style={s.volver}
          >
            <Icono nombre="atras" tamano={20} color={tema.texto} />
          </Pressable>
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
              </View>
              {resultado?.notas && <Text style={s.nota}>«{resultado.notas}»</Text>}
              {resultado ? (
                <EjerciciosRevision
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
    barraSuperior: {
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
      paddingHorizontal: espacio[20],
    },
    volver: { width: 44, height: 44, justifyContent: "center", alignItems: "flex-start" },
    contenido: {
      padding: espacio[20],
      paddingTop: espacio[12],
      gap: espacio[24],
      maxWidth: 820,
      width: "100%",
      alignSelf: "center",
    },
    sesion: { gap: espacio[24] },
    cliente: { flexShrink: 1 },
    cabecera: { gap: espacio[8] },
    titulo: { ...tipo.tituloPantalla, color: tema.texto },
    tenue: { ...tipo.secundario, ...tipo.cifras },
    nota: { ...tipo.cuerpo, color: tema.textoSecundario },
    bloqueEsqueleto: { marginTop: espacio[24], gap: espacio[8] },
  }),
)
