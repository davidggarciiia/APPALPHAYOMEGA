import { useEffect, useMemo, useRef, useState } from "react"
import { Platform, StyleSheet, Text, View } from "react-native"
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
import { espacio, crearEstilos, useTema } from "../tema"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"
import type { ApoyoRevision } from "./use-revision-sesion"
import { ComentariosRevision, type AvisarDeComentario } from "./comentarios-revision"
import { BloqueRevision } from "./bloque-revision"
import { IndiceDeRevision } from "./indice-revision"
import { Icono } from "../componentes/iconos"
import { resumenRevision, type IndiceRevision } from "./resumen-revision"
import { DialogoResponder, textoDeMolestia } from "./ficha/atencion"
import { localizarMarca, localizarPrescrito } from "./marca-revision"
import { leerComparacion } from "./comparacion-revision"

export function EjerciciosRevision({
  resultado,
  apoyo,
  indice,
  menu,
  cerrarMenu,
  alSaltar,
  borradores,
  avisar,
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
  indice?: IndiceRevision
  menu?: boolean
  cerrarMenu?: () => void
  alSaltar?: () => void
  borradores?: ReadonlySet<string>
  avisar?: AvisarDeComentario
  marca?: string
  prescrito?: string
  clienteId: string
  nombreCliente: string
  api: ApiEntrenamiento
  nuevoId?: () => string
  sinAcceso: (causa: unknown) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [comentarios, setComentarios] = useState<ComentarioSesion[]>(() => apoyo?.comentarios ?? [])
  const [molestias, setMolestias] = useState<Molestia[]>(() => apoyo?.molestias ?? [])
  const [comparaciones, setComparaciones] = useState<ComparacionEjercicio[]>(
    () => apoyo?.comparacion.ejercicios ?? [],
  )
  const mapa = useMemo(() => indice ?? resumenRevision(resultado), [indice, resultado])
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
  const [salto, ir] = useState<{ id: string; vez: number }>()
  const elegir = (id: string) => {
    if (!mapa.porId.has(id)) return
    if (menu) cerrarMenu?.()
    ir((anterior) => ({ id, vez: (anterior?.vez ?? 0) + 1 }))
    alSaltar?.()
  }
  const origen = salto ? "indice-" + salto.vez : (prescrito ?? marca)
  const destacada = useMemo(() => {
    if (salto) {
      const fila = mapa.porId.get(salto.id)
      return fila ? { ejercicio: salto.id, numero: fila.numero, total: mapa.filas.length } : null
    }
    return prescrito ? localizarPrescrito(resultado, prescrito) : localizarMarca(resultado, marca)
  }, [mapa, resultado, marca, prescrito, salto])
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
  const avisoMolestia = (m: Molestia): React.JSX.Element => (
    <View key={m.id} style={s.molestia}>
      <Text style={s.aviso}>
        Molestia · {ETIQUETA_DE_ZONA[m.zona].toLocaleLowerCase("es")}
        {m.serie != null ? `, serie ${m.serie}` : ""}
      </Text>
      <Text style={s.proxima}>
        {
          textoDeMolestia(m, !m.ejercicioPrescritoId || !mapa.porId.has(m.ejercicioPrescritoId))
            .detalle
        }
      </Text>
      {m.estado === "abierta" ? (
        <View style={s.accionMolestia}>
          <Text style={s.aviso}>Pendiente de ti</Text>
          <Pulsable
            style={s.responder}
            accessibilityLabel={`Responder: ${textoDeMolestia(m).titulo}`}
            onPress={() => setRespondiendo(m)}
          >
            <Text style={s.orden}>Responder</Text>
            <Icono nombre="adelante" color={tema.acento} tamano={15} />
          </Pulsable>
        </View>
      ) : (
        <Text style={s.proxima}>Tu respuesta: {m.respuesta}</Text>
      )}
    </View>
  )
  const { generales, incidencias, mensajes } = useMemo(() => {
    const incidencias = new Map<string, Molestia[]>()
    const mensajes = new Map<string, ComentarioSesion[]>()
    const generales: Molestia[] = []
    for (const m of molestias) {
      const id = m.ejercicioPrescritoId
      if (!id || !mapa.porId.has(id)) {
        generales.push(m)
        continue
      }
      const lista = incidencias.get(id) ?? []
      lista.push(m)
      incidencias.set(id, lista)
    }
    for (const c of comentarios) {
      const id = c.ejercicioPrescritoId
      if (!id) continue
      const lista = mensajes.get(id) ?? []
      lista.push(c)
      mensajes.set(id, lista)
    }
    return { generales, incidencias, mensajes }
  }, [mapa, molestias, comentarios])
  const pendientes = molestias.filter(
    (m) =>
      m.estado === "abierta" && m.ejercicioPrescritoId && mapa.porId.has(m.ejercicioPrescritoId),
  )
  const siguiente = pendientes.find((m) => m.ejercicioPrescritoId !== prioritaria?.ejercicio)
  const etiqueta =
    pendientes.length === 1
      ? "Ver 1 molestia pendiente"
      : `Ver ${pendientes.length} molestias pendientes`
  return (
    <View style={s.contenido}>
      {menu !== undefined && cerrarMenu && (
        <IndiceDeRevision
          visible={menu}
          cerrar={cerrarMenu}
          elegir={elegir}
          filas={mapa.filas}
          incidencias={incidencias}
          mensajes={mensajes}
          borradores={borradores ?? VACIO}
        />
      )}
      {siguiente?.ejercicioPrescritoId && mapa.filas.length > 3 && (
        <Pulsable
          accessibilityLabel={Platform.OS === "web" ? undefined : etiqueta}
          style={s.pendiente}
          onPress={() => elegir(siguiente.ejercicioPrescritoId!)}
        >
          <Icono nombre="aviso" color={tema.aviso} tamano={20} />
          <Text style={s.pendienteTexto}>{etiqueta}</Text>
          <Icono nombre="adelante" color={tema.aviso} tamano={16} />
        </Pulsable>
      )}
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
        <Aparicion key={origen} style={s.origen}>
          <Text style={s.posicion}>
            {salto || prescrito ? "Ejercicio" : "Mejor serie · Ejercicio"} {prioritaria.numero}/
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
          bloque: (e, tabla) => {
            const fila = mapa.porId.get(e.id)!
            const preferencia = prioritaria
              ? prioritaria.ejercicio === e.id
                ? origen
                : undefined
              : fila.numero === 1
                ? "inicio"
                : undefined
            return (
              <BloqueRevision
                fila={fila}
                plegable={mapa.extensa}
                preferencia={preferencia}
                sesionId={resultado.sesionId}
                comentarios={mensajes.get(e.id) ?? []}
                comparacion={porEjercicio.get(e.id)}
                molestias={incidencias.get(e.id) ?? []}
                aviso={avisoMolestia}
                api={api}
                publicado={publicado}
                sinAcceso={sinAcceso}
                nuevoId={nuevoId}
                avisar={avisar}
              >
                {tabla}
              </BloqueRevision>
            )
          },
        }}
      />
      {generales.map(avisoMolestia)}
      <ComentariosRevision
        sesionId={resultado.sesionId}
        nombre={nombreCliente}
        comentarios={comentarios}
        api={api}
        publicado={publicado}
        sinAcceso={sinAcceso}
        nuevoId={nuevoId}
        avisar={avisar}
      />
      <DialogoResponder
        molestia={respondiendo}
        cerrar={() => setRespondiendo(null)}
        responder={responder}
      />
    </View>
  )
}

const VACIO: ReadonlySet<string> = new Set()
const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { gap: espacio[16] },
    pendiente: {
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: tema.superficie,
      gap: 9,
      borderRadius: 12,
    },
    pendienteTexto: { ...tipo.secundario, flex: 1, color: tema.aviso, fontFamily: tema.fuenteSemi },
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
    proxima: { ...tipo.secundario },
    aviso: { ...tipo.secundario, color: tema.aviso },
    molestia: { gap: espacio[4], padding: 12, borderRadius: 14, backgroundColor: tema.superficie },
    accionMolestia: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
    },
    responder: {
      minHeight: 44,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: tema.acentoSuave,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
  }),
)
