import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { AppState, Image, StyleSheet, Text, View } from "react-native"
import {
  PASOS_INICIALES,
  type EstadoConsentimiento,
  type ValoracionProfesional,
} from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, BotonEnlace } from "../componentes/formulario"
import { hoyAgenda } from "../entrenamiento/fechas"
import { faltaDe } from "../lib/errores"
import { crearEstilos } from "../tema"
import type { ApiValoraciones } from "./valoraciones-api"
import guia from "../../assets/guia-fotos.webp"

export type EntradaVisita = {
  consentimiento?: (clienteId: string) => Promise<EstadoConsentimiento>
  correoFallido?: string
  acceso?: () => void
  plan?: () => void
  otro?: () => void
}

export function InicioVisita({
  clienteId,
  api,
  nuevoId,
  consentimiento,
  correoFallido,
  acceso,
  plan,
  otro,
  abrir,
  volver,
}: EntradaVisita & {
  clienteId: string
  api: ApiValoraciones
  nuevoId: () => string
  abrir: (valoracion: ValoracionProfesional) => void
  volver: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const [fase, cambiar] = useState<"comprobando" | "pendiente" | "abriendo" | "error">(
    "comprobando",
  )
  const [error, setError] = useState("")
  const [intento, reintentar] = useState(0)
  const operacion = useRef<{ operacionId: string; fechaToma: string } | null>(null)
  useFocusEffect(
    useCallback(() => {
      let activo = true
      let reloj: ReturnType<typeof setTimeout> | undefined
      const revisar = async (): Promise<void> => {
        try {
          if (AppState.currentState === "background") {
            reloj = setTimeout(() => void revisar(), 8000)
            return
          }
          const estado = await consentimiento?.(clienteId)
          if (!activo) return
          if (!estado?.vigente) {
            cambiar("pendiente")
            reloj = setTimeout(() => void revisar(), 8000)
            return
          }
          cambiar("abriendo")
          operacion.current ??= { operacionId: nuevoId(), fechaToma: hoyAgenda() }
          const visita = await api.crear(clienteId, {
            ...operacion.current,
            tipo: "inicial",
            protocoloInicial: true,
            bloques: [...PASOS_INICIALES],
          })
          if (activo) abrir(visita)
        } catch (causa) {
          if (!activo) return
          cambiar("error")
          setError(
            faltaDe(
              causa,
              "No hemos podido abrir la valoración. Reintenta o vuelve a las visitas del cliente.",
            ).texto,
          )
        }
      }
      void revisar()
      return () => {
        activo = false
        clearTimeout(reloj)
      }
    }, [api, clienteId, consentimiento, nuevoId, intento, abrir]),
  )
  return (
    <View style={s.grupo}>
      <Text style={s.paso}>VALORACIÓN INICIAL / 01 DE 05</Text>
      <Text style={s.titulo} accessibilityRole="header">
        Fotos de partida
      </Text>
      <Image source={guia} resizeMode="contain" style={s.imagen} accessible={false} />
      <Text style={s.texto}>
        Frontal, perfil y espalda. Una foto en reposo y otra en tensión por cada vista.
      </Text>
      <Text style={s.tenue}>Después, peso, perímetros, pliegues y pruebas físicas.</Text>
      {correoFallido === "1" && (
        <AvisoDeError mensaje="La cuenta está creada, pero no se pudo enviar el correo. Reenvía la invitación desde Datos y acceso." />
      )}
      <View style={s.aviso} accessibilityLiveRegion="polite">
        {fase === "error" ? (
          <AvisoDeError mensaje={error} />
        ) : fase === "pendiente" ? (
          <>
            <Text style={s.texto}>
              {correoFallido === "0" ? "Invitación enviada · " : ""}Pendiente de consentimiento
            </Text>
            <Text style={s.tenue}>
              El cliente debe activar su cuenta y aceptar el uso de sus datos de salud en su móvil.
              La cámara estará disponible automáticamente cuando lo haga.
            </Text>
          </>
        ) : (
          <Text style={s.tenue}>
            {fase === "abriendo" ? "Abriendo la visita…" : "Comprobando el consentimiento…"}
          </Text>
        )}
      </View>
      {(fase === "pendiente" || fase === "error") && (
        <BotonPrincipal
          texto={fase === "error" ? "Reintentar" : "Comprobar ahora"}
          onPress={() => {
            cambiar("comprobando")
            reintentar((n) => n + 1)
          }}
        />
      )}
      {acceso && <BotonEnlace texto="Datos y acceso" onPress={acceso} />}
      {plan && <BotonEnlace texto="Crear plan" onPress={plan} />}
      {otro && <BotonEnlace texto="Añadir otro cliente" onPress={otro} />}
      <BotonEnlace texto="Ver valoraciones" onPress={volver} />
    </View>
  )
}
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    paso: { color: tema.acento, fontFamily: tema.fuenteSemi, fontSize: 12, letterSpacing: 1.4 },
    titulo: { ...tipo.seccion, color: tema.texto, fontSize: 32, lineHeight: 36 },
    texto: { ...tipo.fila, color: tema.texto },
    tenue: { ...tipo.secundario, color: tema.textoTenue },
    imagen: { width: "100%", height: 148, borderRadius: 12 },
    aviso: { padding: 16, borderRadius: 14, backgroundColor: tema.acentoSuave, gap: 8 },
  }),
)
