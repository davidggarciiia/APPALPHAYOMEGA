import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import type { ListadoNovedades, NovedadEntrenamiento } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "./api"
import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { tiempoRelativo } from "../lib/tiempo-relativo"
import { Pulsable } from "../componentes/pulsable"
import { comprobarDestinatario } from "../notificaciones/cargar"
import { espacio, radio, crearEstilos } from "../tema"

export function descripcionNovedad(novedad: NovedadEntrenamiento, agrupada = false): string {
  const sesion = novedad.sesionNombre
  const sujeto = (accion: string) =>
    agrupada && novedad.autor.id === novedad.clienteId
      ? accion.charAt(0).toUpperCase() + accion.slice(1)
      : novedad.autor.nombre + " " + accion
  switch (novedad.tipo) {
    case "entrenamiento_enviado":
      return sujeto(`envió ${sesion}`)
    case "sesion_revisada":
      return ""
    case "comentario":
      return sujeto(`comentó ${sesion}`)
    case "molestia":
      return sujeto(`comunicó una molestia en ${sesion}`)
    case "molestia_atendida":
      return sujeto(`respondió a una molestia en ${sesion}`)
    case "fecha_cambiada":
      return sujeto(`cambió el día de ${sesion}`)
    case "plan_publicado":
      return sujeto(`publicó tu plan. La primera sesión es ${sesion}`)
    case "sesion_ajustada":
      return sujeto(`ajustó ${sesion}`)
  }
}

/** Lectura por usuario: abrir una novedad confirma únicamente esa lectura. */
export function NovedadesEntrenamiento({
  clienteId,
  api,
  abrir,
  inicial,
  alLeer,
  accesoRevocado,
  agrupadas = false,
  bloqueado = false,
}: {
  agrupadas?: boolean
  bloqueado?: boolean
  clienteId: string
  api: ApiEntrenamiento
  abrir: (sesionId: string) => void
  inicial?: ListadoNovedades
  alLeer?: (novedadId: string) => void
  accesoRevocado?: (causa: unknown) => boolean
}): React.JSX.Element | null {
  const s = useEstilos()
  const [novedades, setNovedades] = useState<NovedadEntrenamiento[]>(inicial?.novedades ?? [])
  const [total, setTotal] = useState(inicial?.total ?? 0)
  const [sinLeer, setSinLeer] = useState(inicial?.sinLeer ?? 0)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState("")
  const consulta = useRef(0)
  const lectura = useRef<AbortController | null>(null)
  const abriendo = useRef(false)
  const ultimaApertura = useRef(-Infinity)
  const foco = useRef(0)
  useFocusEffect(
    useCallback(() => {
      abriendo.current = false
      ultimaApertura.current = -Infinity
      foco.current += 1
      return () => {
        foco.current += 1
      }
    }, []),
  )
  useFocusEffect(
    useCallback(() => {
      const control = new AbortController()
      lectura.current = control
      consulta.current += 1
      setCargando(false)
      setNovedades(inicial?.novedades ?? [])
      setTotal(inicial?.total ?? 0)
      setSinLeer(inicial?.sinLeer ?? 0)
      setError("")
      if (!inicial)
        void api
          .novedades(clienteId, 0, control.signal)
          .then((lista) => {
            if (control.signal.aborted) return
            comprobarDestinatario(clienteId, lista.novedades)
            setNovedades(lista.novedades)
            setTotal(lista.total)
            setSinLeer(lista.sinLeer)
          })
          .catch(() => {
            if (!control.signal.aborted) setError("No se pudieron actualizar las novedades.")
          })
      return () => {
        control.abort()
        consulta.current += 1
      }
    }, [api, clienteId, inicial]),
  )

  const cargarMas = async (): Promise<void> => {
    if (cargando || novedades.length >= total) return
    const vigente = consulta.current
    setCargando(true)
    setError("")
    try {
      const pagina = await api.novedades(
        clienteId,
        novedades.filter((n) => n.tipo !== "sesion_revisada").length,
        lectura.current?.signal,
      )
      if (vigente !== consulta.current) return
      comprobarDestinatario(clienteId, pagina.novedades)
      setNovedades((actual) => {
        const visibles = actual.filter((n) => n.tipo !== "sesion_revisada")
        const ids = new Set(visibles.map((n) => n.id))
        return [...visibles, ...pagina.novedades.filter((n) => !ids.has(n.id))]
      })
      setTotal(pagina.total)
      setSinLeer(pagina.sinLeer)
    } catch (causa) {
      if (vigente === consulta.current && !accesoRevocado?.(causa))
        setError("No se pudieron cargar más novedades. Puedes reintentarlo.")
    } finally {
      if (vigente === consulta.current) setCargando(false)
    }
  }

  const visibles = novedades.filter((novedad) => novedad.tipo !== "sesion_revisada")
  const sinLeerVisibles = Math.max(
    0,
    sinLeer - novedades.filter((n) => n.tipo === "sesion_revisada" && !n.leidaEn).length,
  )
  if (visibles.length === 0 && novedades.length >= total && !error) return null
  return (
    <View style={s.contenedor}>
      {!agrupadas && (
        <Text style={s.anuncio} accessibilityLiveRegion="polite">
          {sinLeerVisibles > 0
            ? `${sinLeerVisibles} ${sinLeerVisibles === 1 ? "novedad" : "novedades"} sin leer`
            : "Sin novedades pendientes de leer"}
        </Text>
      )}
      {error !== "" && <AvisoDeError mensaje={error} />}
      <View testID="tarjeta-novedades" style={s.tarjeta}>
        {visibles.map((novedad, indice) => {
          const texto = descripcionNovedad(novedad, agrupadas)
          const autor = novedad.autor.rol === "entrenador" ? "Tu entrenador · " : ""
          const detalle = autor + tiempoRelativo(novedad.creadaEn, Date.now())
          return (
            <View key={novedad.id} style={indice > 0 && s.separada}>
              <Pulsable
                disabled={bloqueado}
                accessibilityRole="button"
                accessibilityLabel={
                  Platform.OS === "web"
                    ? undefined
                    : `${texto}${novedad.leidaEn ? "" : ", sin leer"}`
                }
                accessibilityHint="Abrir entrenamiento"
                style={s.fila}
                onPress={() => {
                  if (abriendo.current || Date.now() - ultimaApertura.current < 350) return
                  abriendo.current = true
                  const visita = foco.current
                  void (async () => {
                    if (!novedad.leidaEn) {
                      try {
                        await api.leerNovedades(novedad.sesionId, { novedadIds: [novedad.id] })
                        if (visita !== foco.current) return
                        setNovedades((actual) =>
                          actual.map((item) =>
                            item.id === novedad.id
                              ? { ...item, leidaEn: new Date().toISOString() }
                              : item,
                          ),
                        )
                        setSinLeer((total) => Math.max(0, total - 1))
                        alLeer?.(novedad.id)
                      } catch (causa) {
                        if (visita !== foco.current || accesoRevocado?.(causa)) return
                        setError("No se pudo guardar la lectura. Podrás reintentarlo después.")
                      }
                    }
                    if (visita === foco.current) {
                      ultimaApertura.current = Date.now()
                      abrir(novedad.sesionId)
                    }
                  })().finally(() => {
                    if (visita === foco.current) abriendo.current = false
                  })
                }}
              >
                <View style={s.textos}>
                  <Text style={s.texto} numberOfLines={3}>
                    {texto}
                  </Text>
                  <Text style={s.atribucion} numberOfLines={1}>
                    {detalle}
                  </Text>
                  {Platform.OS === "web" && !novedad.leidaEn && (
                    <Text style={s.anuncio}>sin leer</Text>
                  )}
                </View>
                {!novedad.leidaEn && (
                  <View testID={`punto-novedad-${novedad.id}`} style={s.indicador} />
                )}
              </Pulsable>
            </View>
          )
        })}
        {novedades.length < total && (
          <BotonEnlace
            texto="Ver más novedades"
            ocupado={cargando}
            onPress={() => void cargarMas()}
          />
        )}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenedor: { gap: espacio[12] },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingHorizontal: espacio[16],
    },
    fila: {
      minHeight: 56,
      paddingVertical: espacio[8],
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
    },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
    textos: { flex: 1, gap: 2 },
    texto: { ...tipo.cuerpo, color: tema.texto },
    atribucion: tipo.secundario,
    indicador: { width: 8, height: 8, borderRadius: 2, backgroundColor: tema.acento },
    anuncio: { position: "absolute", left: 0, opacity: 0, width: 1, height: 1, overflow: "hidden" },
  }),
)
