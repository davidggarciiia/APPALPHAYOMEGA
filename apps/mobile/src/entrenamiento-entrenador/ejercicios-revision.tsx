import { useEffect, useMemo, useRef, useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import {
  ETIQUETA_DE_ZONA,
  type ComparacionEjercicio,
  type ComentarioSesion,
  type Molestia,
  type ResultadoEntrenamiento,
} from "@alpha-omega/shared"

import { Aparicion } from "../componentes/aparicion"
import { Pulsable } from "../componentes/pulsable"
import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { PrescripcionVisible } from "../entrenamiento/resultado"
import { espacio, crearEstilos } from "../tema"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"
import type { ApoyoRevision } from "./use-revision-sesion"
import { ComentariosRevision } from "./comentarios-revision"
import { DialogoResponder, textoDeMolestia } from "./ficha/atencion"
import { localizarMarca, localizarPrescrito } from "./marca-revision"
import { CompararSeries, leerComparacion } from "./comparacion-revision"

export function EjerciciosRevision({
  resultado,
  apoyo,
  marca,
  prescrito,
  clienteId,
  nombreCliente,
  api,
  nuevoId,
  sinAcceso,
}: {
  resultado: ResultadoEntrenamiento
  apoyo?: ApoyoRevision
  marca?: string
  prescrito?: string
  clienteId: string
  nombreCliente: string
  api: ApiEntrenamiento
  nuevoId?: () => string
  sinAcceso: (causa: unknown) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [comentarios, setComentarios] = useState<ComentarioSesion[]>(() => apoyo?.comentarios ?? [])
  const [molestias, setMolestias] = useState<Molestia[]>(() => apoyo?.molestias ?? [])
  const [comparaciones, setComparaciones] = useState<ComparacionEjercicio[]>(
    () => apoyo?.comparacion.ejercicios ?? [],
  )
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState("")
  const [intento, setIntento] = useState(0)
  const [respondiendo, setRespondiendo] = useState<Molestia | null>(null)
  const versionMolestias = useRef(0)
  const montado = useRef(true)
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])
  useEffect(() => {
    if (apoyo) return
    let vigente = true
    const lectura = new AbortController()
    const version = versionMolestias.current
    const vigilar = async <T,>(promesa: Promise<T>): Promise<T> => {
      try {
        return await promesa
      } catch (causa) {
        if (vigente && (causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion)) {
          vigente = false
          lectura.abort()
          setComentarios([])
          setMolestias([])
          setComparaciones([])
          setRespondiendo(null)
          sinAcceso(causa)
        }
        throw causa
      }
    }
    void Promise.allSettled([
      vigilar(
        api.comentarios(resultado.sesionId, lectura.signal).then((lista) => {
          if (lista.comentarios.some((c) => c.sesionId !== resultado.sesionId))
            throw new ErrorDePermiso()
          return lista
        }),
      ),
      vigilar(
        api.molestias(clienteId, "todas", lectura.signal).then((lista) => {
          if (lista.molestias.some((m) => m.clienteId !== clienteId)) throw new ErrorDePermiso()
          return lista
        }),
      ),
      vigilar(
        leerComparacion(
          api,
          clienteId,
          resultado.sesionId,
          resultado.revisionPrescripcion,
          lectura.signal,
        ),
      ),
    ]).then(([c, m, h]) => {
      if (!vigente) return
      if (c.status === "fulfilled")
        setComentarios((anteriores) => {
          const lista = new Map(
            c.value.comentarios.map((comentario) => [comentario.id, comentario]),
          )
          anteriores.forEach((comentario) => lista.set(comentario.id, comentario))
          return [...lista.values()]
        })
      if (m.status === "fulfilled" && version === versionMolestias.current)
        setMolestias(
          m.value.molestias.filter((molestia) => molestia.sesionId === resultado.sesionId),
        )
      if (h.status === "fulfilled") setComparaciones(h.value)
      setError(
        c.status === "rejected" || m.status === "rejected" || h.status === "rejected"
          ? "No se pudieron cargar los comentarios, las molestias o la progresión."
          : "",
      )
    })
    return () => {
      vigente = false
      lectura.abort()
    }
  }, [
    api,
    apoyo,
    resultado.sesionId,
    resultado.revisionPrescripcion,
    clienteId,
    intento,
    sinAcceso,
  ])
  const responder = async (molestia: Molestia, texto: string): Promise<void> => {
    try {
      const atendida = await api.atenderMolestia(molestia.id, texto)
      if (!montado.current) return
      if (
        atendida.id !== molestia.id ||
        atendida.clienteId !== clienteId ||
        atendida.sesionId !== resultado.sesionId
      )
        throw new ErrorDePermiso()
      versionMolestias.current += 1
      setMolestias((lista) => lista.map((m) => (m.id === atendida.id ? atendida : m)))
    } catch (causa) {
      if (montado.current && (causa instanceof ErrorDePermiso || causa instanceof ErrorDeSesion))
        sinAcceso(causa)
      throw causa
    }
  }
  const [restaurada, restaurar] = useState<string | null>(null)
  const origen = prescrito ?? marca
  const destacada = useMemo(
    () => (prescrito ? localizarPrescrito(resultado, prescrito) : localizarMarca(resultado, marca)),
    [resultado, marca, prescrito],
  )
  const prioritaria = destacada && restaurada !== origen ? destacada : null
  const porEjercicio = useMemo(() => {
    const porSerie = new Map(comparaciones.map((fila) => [fila.serieId, fila]))
    const indice = new Map<string, ComparacionEjercicio>()
    for (const ejercicio of resultado.prescripcion.ejercicios) {
      if ((ejercicio.seccion ?? "principal") !== "principal") continue
      for (const serie of ejercicio.series) {
        const dato = porSerie.get(serie.id)
        if (dato?.ejercicioId === ejercicio.ejercicioId) indice.set(ejercicio.id, dato)
      }
    }
    return indice
  }, [comparaciones, resultado.prescripcion])
  const publicado = (nuevo: ComentarioSesion): void =>
    setComentarios((lista) => [...lista.filter((c) => c.id !== nuevo.id), nuevo])
  const comentariosDe = (ejercicioId?: string, nombre = nombreCliente): React.JSX.Element => (
    <ComentariosRevision
      sesionId={resultado.sesionId}
      ejercicioId={ejercicioId}
      nombre={nombre}
      comentarios={comentarios}
      abierto={!ejercicioId || abiertos.has(ejercicioId)}
      api={api}
      publicado={publicado}
      sinAcceso={sinAcceso}
      nuevoId={nuevoId}
    />
  )
  const avisoMolestia = (m: Molestia): React.JSX.Element => (
    <View key={m.id} style={s.molestia}>
      <Text style={s.aviso}>
        Molestia · {ETIQUETA_DE_ZONA[m.zona].toLocaleLowerCase("es")}
        {m.serie != null ? `, serie ${m.serie}` : ""}
      </Text>
      <Text style={s.proxima}>{textoDeMolestia(m).detalle}</Text>
      {m.estado === "abierta" ? (
        <>
          <Text style={s.aviso}>Pendiente de ti</Text>
          <BotonEnlace
            texto="Responder"
            etiquetaAccesible={`Responder: ${textoDeMolestia(m).titulo}`}
            onPress={() => setRespondiendo(m)}
          />
        </>
      ) : (
        <Text style={s.proxima}>Tu respuesta: {m.respuesta}</Text>
      )}
    </View>
  )
  const ejercicios = new Set(resultado.prescripcion.ejercicios.map((e) => e.id))
  const generales = molestias.filter(
    (m) => !m.ejercicioPrescritoId || !ejercicios.has(m.ejercicioPrescritoId),
  )
  return (
    <View style={s.contenido}>
      {error !== "" && (
        <View>
          <AvisoDeError mensaje={error} />
          <BotonEnlace
            texto="Reintentar"
            etiquetaAccesible="Reintentar comentarios y molestias"
            onPress={() => setIntento((n) => n + 1)}
          />
        </View>
      )}
      {prioritaria && (
        <Aparicion style={s.origen}>
          <Text style={s.posicion}>
            {prescrito ? "Ejercicio" : "Mejor serie · Ejercicio"} {prioritaria.numero}/
            {prioritaria.total}
          </Text>
          <Pulsable onPress={() => restaurar(origen ?? null)} style={s.comentar}>
            <Text style={s.orden}>
              {prioritaria.numero > 1 ? "Orden original" : "Ver sin destacar"}
            </Text>
          </Pulsable>
        </Aparicion>
      )}
      <PrescripcionVisible
        prescripcion={resultado.prescripcion}
        resultado={resultado}
        revision={{
          destacada: prioritaria ?? undefined,
          cabecera: (e) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Comentar ${e.nombre}`}
              accessibilityState={{ expanded: abiertos.has(e.id) }}
              onPress={() => setAbiertos((previos) => new Set([...previos, e.id]))}
              style={s.comentar}
            >
              <Text style={s.enlace}>Comentar</Text>
            </Pressable>
          ),
          pie: (e) => {
            const comparacion = porEjercicio.get(e.id)
            return (
              <View style={s.pie}>
                {comparacion && <CompararSeries nombre={e.nombre} datos={comparacion} />}
                {molestias.filter((m) => m.ejercicioPrescritoId === e.id).map(avisoMolestia)}
                {comentariosDe(e.id, e.nombre)}
              </View>
            )
          },
        }}
      />
      {generales.map(avisoMolestia)}
      {comentariosDe()}
      <DialogoResponder
        molestia={respondiendo}
        cerrar={() => setRespondiendo(null)}
        responder={responder}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { gap: espacio[16] },
    origen: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: tema.acentoSuave,
    },
    posicion: { fontFamily: tema.fuenteSemi, fontSize: 13, color: tema.texto, paddingVertical: 8 },
    orden: { fontFamily: tema.fuenteBoton, fontSize: 13, color: tema.acento },
    comentar: { minWidth: 68, minHeight: 44, justifyContent: "center", alignItems: "flex-end" },
    enlace: { ...tipo.secundario, color: tema.textoSecundario },
    pie: { gap: espacio[8] },
    proxima: { ...tipo.secundario },
    aviso: { ...tipo.secundario, color: tema.aviso },
    molestia: { gap: espacio[4] },
  }),
)
