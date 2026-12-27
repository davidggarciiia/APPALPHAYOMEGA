import { useEffect, useRef, useState } from "react"
import { StyleSheet, Text, TextInput, View } from "react-native"
import { randomUUID } from "expo-crypto"
import type { ComentarioSesion, ComentarSesion } from "@alpha-omega/shared"

import { Aparicion } from "../componentes/aparicion"
import { Icono } from "../componentes/iconos"
import { AvisoDeError, BotonPrincipal } from "../componentes/formulario"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { faltaDe } from "../lib/errores"
import { ErrorDePermiso, ErrorDeSesion, ErrorDelServidor } from "../lib/http"
import { espacio, radio, crearEstilos, useTema } from "../tema"

const fecha = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
})
export type EstadoComentario = "limpio" | "borrador" | "pendiente"
export type AvisarDeComentario = (ejercicioId: string | null, estado: EstadoComentario) => void

/** Cada destino conserva su propia operación hasta saber si el servidor la aceptó. */
export function ComentariosRevision({
  sesionId,
  ejercicioId = null,
  nombre,
  comentarios,
  abierto = true,
  oculto = false,
  avisar,
  api,
  publicado,
  sinAcceso,
  nuevoId = randomUUID,
}: {
  sesionId: string
  ejercicioId?: string | null
  nombre: string
  comentarios: ComentarioSesion[]
  abierto?: boolean
  oculto?: boolean
  avisar?: AvisarDeComentario
  api: ApiEntrenamiento
  publicado: (comentario: ComentarioSesion) => void
  sinAcceso: (causa: unknown) => void
  nuevoId?: () => string
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const [texto, setTexto] = useState("")
  const [error, setError] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [incierto, setIncierto] = useState(false)
  const [reciente, publicadoAhora] = useState<string | null>(null)
  const [enFoco, enfocar] = useState(false)
  const estado = useRef<EstadoComentario>("limpio")
  const indicar = (valor: EstadoComentario): void => {
    if (estado.current === valor) return
    estado.current = valor
    avisar?.(ejercicioId, valor)
  }
  const solicitud = useRef<ComentarSesion | null>(null)
  const enCurso = useRef(false)
  const vigente = useRef(true)
  useEffect(() => {
    vigente.current = true
    return () => {
      vigente.current = false
    }
  }, [])
  const destino = ejercicioId ? `sobre ${nombre}` : "general"
  const etiqueta = ejercicioId ? `Comentario sobre ${nombre}` : `Comentario para ${nombre}`
  const enviar = async (): Promise<void> => {
    if (enCurso.current) return
    if (!solicitud.current && !texto.trim()) return setError("Escribe el comentario.")
    solicitud.current ??= {
      operacionId: nuevoId(),
      ejercicioPrescritoId: ejercicioId,
      texto: texto.trim(),
    }
    enCurso.current = true
    indicar("pendiente")
    setOcupado(true)
    setError("")
    try {
      const nuevo = await api.comentar(sesionId, solicitud.current)
      if (!vigente.current) return
      if (nuevo.sesionId !== sesionId || nuevo.ejercicioPrescritoId !== ejercicioId)
        throw new ErrorDePermiso()
      solicitud.current = null
      indicar("limpio")
      publicadoAhora(nuevo.id)
      publicado(nuevo)
      setTexto("")
      setIncierto(false)
    } catch (e) {
      if (e instanceof ErrorDePermiso || e instanceof ErrorDeSesion) {
        solicitud.current = null
        if (vigente.current) sinAcceso(e)
        return
      }
      if (e instanceof ErrorDelServidor && e.codigo >= 400 && e.codigo < 500 && e.codigo !== 401)
        solicitud.current = null
      if (vigente.current) {
        if (!solicitud.current) indicar("borrador")
        setIncierto(solicitud.current !== null)
        setError(faltaDe(e, "No se pudo enviar el comentario.").texto)
      }
    } finally {
      enCurso.current = false
      if (vigente.current) setOcupado(false)
    }
  }
  const Editor = ejercicioId ? Aparicion : View
  if (oculto) return null
  const visibles = comentarios.filter((c) => c.ejercicioPrescritoId === ejercicioId)
  if (!abierto && !visibles.length) return null
  return (
    <View testID={`comentarios-${ejercicioId ?? "generales"}`} style={s.grupo}>
      {abierto && (
        <Editor style={s.grupo}>
          <TextInput
            autoFocus={!!ejercicioId && !incierto && !ocupado}
            onFocus={() => enfocar(true)}
            onBlur={() => enfocar(false)}
            accessibilityLabel={etiqueta}
            placeholder={etiqueta}
            placeholderTextColor={tema.marcador}
            value={texto}
            editable={!ocupado && !incierto}
            onChangeText={(valor) => {
              if (enCurso.current || solicitud.current) return
              setTexto(valor)
              indicar(valor.trim() ? "borrador" : "limpio")
              setError("")
            }}
            multiline
            maxLength={2000}
            style={[s.campo, enFoco && s.enFoco]}
          />
          {error !== "" && <AvisoDeError mensaje={error} />}
          <BotonPrincipal
            sinMargen
            texto={incierto ? "Reintentar comentario" : "Enviar comentario"}
            etiquetaAccesible={`${incierto ? "Reintentar" : "Enviar"} comentario ${destino}`}
            ocupado={ocupado}
            onPress={() => void enviar()}
          />
        </Editor>
      )}
      {visibles.map((c) => {
        const nuevo = c.id === reciente
        const cuerpo = (
          <View style={s.comentario}>
            <View style={s.autor}>
              <Text style={s.tenue}>
                {c.autor.nombre} · {fecha.format(new Date(c.creadoEn))}
              </Text>
              {nuevo && (
                <View style={s.enviado}>
                  <Icono nombre="hecho" tamano={15} color={tema.exito} />
                  <Text style={s.confirmado} accessibilityLiveRegion="polite">
                    Enviado
                  </Text>
                </View>
              )}
            </View>
            <Text style={s.texto}>{c.texto}</Text>
          </View>
        )
        return nuevo ? <Aparicion key={c.id}>{cuerpo}</Aparicion> : <View key={c.id}>{cuerpo}</View>
      })}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: espacio[8] },
    enFoco: { borderColor: tema.acento },
    autor: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
    },
    confirmado: { color: tema.exito, fontFamily: tema.fuenteSemi, fontSize: 13 },
    enviado: { flexDirection: "row", alignItems: "center", gap: 4 },
    comentario: {
      padding: espacio[12],
      borderRadius: radio.tarjetaInterna,
      backgroundColor: tema.superficie,
      gap: espacio[4],
    },
    tenue: { ...tipo.secundario },
    texto: { ...tipo.cuerpo, color: tema.texto },
    campo: {
      ...tipo.cuerpo,
      color: tema.texto,
      minHeight: 88,
      textAlignVertical: "top",
      padding: espacio[12],
      borderRadius: radio.campo,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: tema.superficie,
    },
  }),
)
