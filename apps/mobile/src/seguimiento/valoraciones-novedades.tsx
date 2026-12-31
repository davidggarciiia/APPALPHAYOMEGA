import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Platform, StyleSheet, Text, View } from "react-native"
import {
  ZONA_AGENDA,
  type AvisoSeguimiento,
  type ListadoAvisosSeguimiento,
} from "@alpha-omega/shared"

import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { comprobarDestinatario } from "../notificaciones/cargar"
import { Icono } from "../componentes/iconos"
import { fechaLegible } from "../entrenamiento/fechas"
import { Fila, Tarjeta } from "../entrenamiento/plan/piezas"
import { faltaDe, type Falta } from "../lib/errores"
import { crearEstilos, useTema } from "../tema"
import type { ApiEvolucionAvisos } from "./valoraciones-api"

type Modo = "cliente" | "entrenador"

/** El servidor manda hasta 50; Notificaciones los enseña poco a poco. */
const POR_PAGINA = 8

const DIA_DE_AGENDA = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_AGENDA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** El día de la agenda en que nació el aviso: a las 00:30 en Madrid ya es el día siguiente. */
function fechaDelAviso(aviso: AvisoSeguimiento): string {
  const partes = DIA_DE_AGENDA.formatToParts(new Date(aviso.creadoEn))
  const parte = (tipo: string): string => partes.find((p) => p.type === tipo)!.value
  return fechaLegible(`${parte("year")}-${parte("month")}-${parte("day")}`)
}

function descripcion(aviso: AvisoSeguimiento, modo: Modo): string {
  const autor = aviso.autor.nombre
  const propia = modo === "cliente"
  switch (aviso.tipo) {
    case "valoracionPublicada":
      return `${autor} publicó ${propia ? "tu" : "una"} valoración`
    case "valoracionCorregida":
      return `${autor} corrigió ${propia ? "tu" : "una"} valoración`
    case "fotosSolicitadas":
      return `${autor} ${propia ? "te pidió" : "pidió"} fotos`
    case "fotosRecibidas":
      return `${autor} envió fotos`
    case "dietaPublicada":
      return `${autor} publicó ${propia ? "tu" : "una"} dieta`
  }
}

/** Por qué un aviso ya no pide nada. Se conserva como historial, sin acción. */
function yaNoVigente(aviso: AvisoSeguimiento): string {
  switch (aviso.tipo) {
    case "valoracionPublicada":
    case "valoracionCorregida":
      return "Sustituida por una corrección"
    case "fotosSolicitadas":
      return "Ya enviadas"
    case "fotosRecibidas":
      return "Ya revisadas"
    case "dietaPublicada":
      return "Hay una más reciente"
  }
}

function FilaAviso({
  aviso,
  modo,
  abriendo,
  ocupado,
  pulsar,
  agrupadas,
}: {
  agrupadas: boolean
  aviso: AvisoSeguimiento
  modo: Modo
  abriendo: boolean
  ocupado: boolean
  pulsar: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const titulo = descripcion(aviso, modo)
  const texto =
    agrupadas &&
    modo === "entrenador" &&
    aviso.tipo === "fotosRecibidas" &&
    aviso.autor.id === aviso.clienteId
      ? "Envió fotos"
      : titulo
  const fecha = fechaDelAviso(aviso)
  const nuevo = aviso.vigente && aviso.leidoEn === null
  const imagen = (
    <View style={[s.icono, nuevo && s.iconoNuevo]} aria-hidden>
      <Icono
        nombre={
          aviso.tipo === "fotosSolicitadas" || aviso.tipo === "fotosRecibidas"
            ? "fotos"
            : aviso.tipo === "dietaPublicada"
              ? "nutricion"
              : "progreso"
        }
        tamano={19}
        color={nuevo ? tema.acento : tema.textoTenue}
      />
    </View>
  )
  if (!aviso.vigente) {
    const estado = yaNoVigente(aviso)
    return (
      <View
        style={s.aviso}
        accessible
        accessibilityLabel={`${texto}, ${fecha}, ${estado.toLowerCase()}`}
      >
        {imagen}
        <View style={s.textos}>
          <Text style={s.historial}>{texto}</Text>
          <View style={s.meta}>
            <Text style={s.tenue}>{fecha}</Text>
            <View style={s.confirmado}>
              <Icono nombre="hecho" tamano={14} color={tema.exito} />
              <Text style={s.estado}>{estado}</Text>
            </View>
          </View>
        </View>
      </View>
    )
  }
  return (
    <Pulsable
      accessibilityRole="button"
      accessibilityLabel={
        Platform.OS === "web" ? undefined : `${titulo}, ${fecha}${nuevo ? ", sin leer" : ""}`
      }
      accessibilityState={{ busy: abriendo, disabled: ocupado }}
      disabled={ocupado}
      onPress={pulsar}
      style={[s.aviso, abriendo && s.pulsado]}
    >
      {imagen}
      <View style={s.textos}>
        <Text style={s.fuerte}>{texto}</Text>
        <Text style={s.tenue}>{fecha}</Text>
      </View>
      {nuevo && <Text style={s.nueva}>Nueva</Text>}
      <Icono nombre="adelante" color={nuevo ? tema.acento : tema.textoTenue} />
    </Pulsable>
  )
}

/**
 * Avisos de valoraciones y fotos en Notificaciones. Abrir uno guarda solo su
 * lectura: no publica, corrige ni revisa
 * nada. Si la lectura no se guarda, se abre igualmente y el aviso sigue sin leer.
 */
export function AvisosSeguimiento({
  clienteId,
  api,
  modo,
  abrir,
  inicial,
  alLeer,
  accesoRevocado,
  bloqueado = false,
  agrupadas = false,
}: {
  agrupadas?: boolean
  bloqueado?: boolean
  clienteId: string
  api: Pick<ApiEvolucionAvisos, "avisos" | "leerAvisos">
  modo: Modo
  abrir: (aviso: AvisoSeguimiento) => void
  inicial?: ListadoAvisosSeguimiento
  alLeer?: (listado: ListadoAvisosSeguimiento) => void
  accesoRevocado?: (causa: unknown) => boolean
}): React.JSX.Element | null {
  const s = useEstilos()
  const [cargados, setCargados] = useState<{
    clienteId: string
    listado: ListadoAvisosSeguimiento
  } | null>(inicial ? { clienteId, listado: inicial } : null)
  const [falloCarga, setFalloCarga] = useState<Falta | null>(null)
  const [cargando, setCargando] = useState(false)
  const [intento, setIntento] = useState(0)
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const [reintentando, setReintentando] = useState(false)
  const [sinGuardar, setSinGuardar] = useState<string[]>([])
  const [falloLectura, setFalloLectura] = useState<Falta | null>(null)
  const [mostrados, setMostrados] = useState(POR_PAGINA)
  // Una consulta que sale antes de guardar una lectura no la pisa al llegar.
  const turno = useRef(0)
  const ocupado = useRef(false)
  const foco = useRef(0)

  useFocusEffect(
    useCallback(() => {
      foco.current += 1
      ocupado.current = false
      setAbriendo(null)
      setReintentando(false)
      setSinGuardar([])
      setFalloLectura(null)
      return () => {
        foco.current += 1
      }
    }, [clienteId, api]),
  )

  useFocusEffect(
    useCallback(() => {
      let vigente = true
      const propio = ++turno.current
      if (inicial && intento === 0) {
        setCargados((prev) =>
          prev?.clienteId === clienteId && prev.listado === inicial
            ? prev
            : { clienteId, listado: inicial },
        )
        setFalloCarga(null)
        setCargando(false)
        return
      }
      const salida = new AbortController()
      setCargando(true)
      const carga = api.avisos(clienteId, salida.signal)
      carga
        .then((listado) => {
          if (!vigente || propio !== turno.current) return
          comprobarDestinatario(clienteId, listado.avisos)
          setCargados({ clienteId, listado })
          setFalloCarga(null)
        })
        .catch((fallo: unknown) => {
          if (vigente && propio === turno.current)
            setFalloCarga(faltaDe(fallo, "No se pudieron cargar los avisos de seguimiento."))
        })
        .finally(() => {
          if (vigente) setCargando(false)
        })
      return () => {
        vigente = false
        salida.abort()
      }
    }, [api, clienteId, intento, inicial]),
  )

  const listado = cargados?.clienteId === clienteId ? cargados.listado : null
  const avisos = listado?.avisos ?? []
  const pendientes = sinGuardar.filter((id) =>
    avisos.some((a) => a.id === id && a.vigente && a.leidoEn === null),
  )

  const guardarLectura = async (
    ids: string[],
    visita: number,
  ): Promise<"guardada" | "pendiente" | "cancelada"> => {
    try {
      const nuevo = await api.leerAvisos(clienteId, ids)
      if (visita !== foco.current) return "cancelada"
      comprobarDestinatario(clienteId, nuevo.avisos)
      turno.current += 1
      setCargados({ clienteId, listado: nuevo })
      setFalloCarga(null)
      setSinGuardar((actual) => actual.filter((id) => !ids.includes(id)))
      alLeer?.(nuevo)
      return "guardada"
    } catch (fallo) {
      if (visita !== foco.current || accesoRevocado?.(fallo)) return "cancelada"
      setSinGuardar((actual) => [...actual, ...ids.filter((id) => !actual.includes(id))])
      setFalloLectura(
        faltaDe(fallo, "No se pudo guardar que has leído el aviso. Puedes reintentarlo."),
      )
      return "pendiente"
    }
  }

  const pulsar = async (aviso: AvisoSeguimiento): Promise<void> => {
    if (ocupado.current) return
    const visita = foco.current
    if (aviso.leidoEn === null) {
      ocupado.current = true
      setAbriendo(aviso.id)
      const resultado = await guardarLectura([aviso.id], visita)
      if (visita !== foco.current || resultado === "cancelada") return
      ocupado.current = false
      setAbriendo(null)
    }
    if (visita === foco.current) abrir(aviso)
  }

  const reintentarLectura = async (): Promise<void> => {
    if (ocupado.current || pendientes.length === 0) return
    ocupado.current = true
    setReintentando(true)
    const visita = foco.current
    const guardada = await guardarLectura(pendientes, visita)
    if (visita !== foco.current) return
    if (guardada === "guardada") setFalloLectura(null)
    ocupado.current = false
    setReintentando(false)
  }

  // Un grupo vacío no reserva sitio en Notificaciones.
  if (falloCarga === null && avisos.length === 0) return null
  const sinLeer = listado?.sinLeer ?? 0
  return (
    <View style={s.grupo}>
      {modo === "cliente" && (
        <Text style={s.anuncio} accessibilityLiveRegion="polite">
          {sinLeer > 0
            ? `${sinLeer} ${sinLeer === 1 ? "aviso" : "avisos"} sin leer`
            : "Sin avisos pendientes de leer"}
        </Text>
      )}
      {falloCarga !== null && (
        <>
          <AvisoDeError mensaje={falloCarga.texto} />
          {falloCarga.reintentable && (
            <BotonSecundario
              texto="Reintentar"
              etiquetaAccesible="Reintentar cargar los avisos de seguimiento"
              ocupado={cargando}
              onPress={() => setIntento((n) => n + 1)}
            />
          )}
        </>
      )}
      {falloLectura !== null && pendientes.length > 0 && (
        <>
          <AvisoDeError mensaje={falloLectura.texto} />
          {falloLectura.reintentable && (
            <BotonSecundario
              texto="Reintentar"
              etiquetaAccesible="Reintentar guardar la lectura de los avisos"
              ocupado={reintentando}
              deshabilitado={abriendo !== null}
              onPress={() => void reintentarLectura()}
            />
          )}
        </>
      )}
      {avisos.length > 0 && (
        <Tarjeta>
          {avisos.slice(0, mostrados).map((aviso, indice) => (
            <Fila key={aviso.id} primera={indice === 0}>
              <FilaAviso
                aviso={aviso}
                modo={modo}
                agrupadas={agrupadas}
                abriendo={abriendo === aviso.id}
                ocupado={bloqueado || abriendo !== null || reintentando}
                pulsar={() => void pulsar(aviso)}
              />
            </Fila>
          ))}
        </Tarjeta>
      )}
      {avisos.length > mostrados && (
        <BotonSecundario
          texto="Ver más avisos"
          onPress={() => setMostrados((n) => n + POR_PAGINA)}
        />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    anuncio: { position: "absolute", left: 0, opacity: 0, width: 1, height: 1, overflow: "hidden" },
    aviso: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
    pulsado: { opacity: 0.8 },
    textos: { flex: 1, gap: 4 },
    fuerte: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    historial: { color: tema.textoSecundario, fontFamily: tema.fuenteTexto, fontSize: 15 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    estado: { color: tema.exito, fontFamily: tema.fuenteSemi, fontSize: 13, flexShrink: 1 },
    meta: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 10,
      rowGap: 2,
    },
    confirmado: { flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 1 },
    icono: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: tema.suave,
      alignItems: "center",
      justifyContent: "center",
    },
    iconoNuevo: { backgroundColor: tema.acentoSuave },
    nueva: { color: tema.acento, fontFamily: tema.fuenteSemi, fontSize: 12 },
  }),
)
