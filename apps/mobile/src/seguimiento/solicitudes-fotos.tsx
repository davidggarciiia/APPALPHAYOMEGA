import { useCallback, useEffect, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { AppState, Image, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native"
import type {
  CrearSolicitudFotos,
  ListadoSolicitudesFotos,
  MedioFoto,
  SolicitudFotos,
  VistaFoto,
} from "@alpha-omega/shared"

import {
  AvisoDeError,
  BotonPrincipal,
  BotonSecundario,
  BotonEnlace,
} from "../componentes/formulario"
import guiaFotos from "../../assets/guia-fotos.webp"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { fechaLegible, hoyAgenda } from "../entrenamiento/fechas"
import { Fila, Tarjeta, Titulo } from "../entrenamiento/plan/piezas"
import { faltaDe } from "../lib/errores"
import { ErrorDePeticion, ErrorDePermiso, ErrorDelServidor } from "../lib/http"
import { crearEstilos } from "../tema"
import { vistasPendientes } from "@alpha-omega/shared"
import { VISTAS } from "./poses"
import { PedirFotos } from "./pedir-fotos"
import { PreviaSolicitud } from "./previa-solicitud"
import {
  AvisoFotosDirectas,
  FotoRecibida,
  ordenarFotos,
  RevisionSolicitud,
} from "./revision-solicitud"
import { plazoDeFotos } from "./estado-fotos"
import type { ApiMedios } from "./medios-api"
import { obtenerFoto, type FotoPreparada, type OrigenFoto } from "./preparar-foto"
import { soltarCopia, subirFoto } from "./subir-foto"

type VistaPedible = Exclude<VistaFoto, "otra">
const NOMBRE_DE_VISTA: Record<VistaFoto, string> = { ...VISTAS, otra: "Otra" }
const NOMBRE_DE_ESTADO: Record<SolicitudFotos["estado"], string> = {
  pendiente: "Pendiente",
  recibida: "Recibida, sin revisar",
  revisada: "Revisada",
}

/** Foto elegida que aún no se ha enviado: la persona decide si la usa o la repite. */
type VistaPrevia = {
  solicitudId: string
  vista: VistaPedible
  origen: OrigenFoto
  foto: FotoPreparada
}

type FotoPendiente = {
  solicitudId: string
  vista: VistaPedible
  fechaToma: string
  operacionId: string
  foto: FotoPreparada
  fase: "subiendo" | "confirmando" | "fallo"
}

const enviadaPara = (solicitud: SolicitudFotos, vista: VistaPedible): boolean =>
  solicitud.medios.some((medio) => medio.vista === vista && medio.estado === "disponible")

const NO_SE_ENVIO =
  "No se pudo enviar la foto. La conservamos mientras sigas en esta pantalla: reintenta el envío o descártala para elegir otra."

/**
 * Por qué una foto que no se pudo enviar ya no admite reintento según la lista
 * del servidor, o `null` si su solicitud todavía la espera.
 */
function motivoSinReintento(pendiente: FotoPendiente, lista: SolicitudFotos[]): string | null {
  const vista = NOMBRE_DE_VISTA[pendiente.vista]
  const destino = lista.find((solicitud) => solicitud.id === pendiente.solicitudId)
  if (destino && enviadaPara(destino, pendiente.vista))
    return `La foto de ${vista} ya consta como enviada; no hace falta reintentarla.`
  if (!destino)
    return `Esa solicitud ya no está pendiente; la foto de ${vista} sin enviar se ha descartado.`
  if (destino.estado === "revisada")
    return `Tu entrenador ya revisó esa solicitud; la foto de ${vista} sin enviar se ha descartado.`
  return null
}

/**
 * Solicitudes de fotos. El entrenador pide vistas, ve lo recibido, lo incorpora a
 * la visita en curso sin volver a subirlo y marca la solicitud revisada. El
 * cliente consulta lo que se le pide; recibir no equivale a revisar.
 */
export function SolicitudesFotos({
  clienteId,
  api,
  modo,
  nuevoId,
  valoracionAbiertaId = null,
  registrarCierre,
  actualizacion = 0,
  compacta = false,
  titulo,
}: {
  clienteId: string
  actualizacion?: number
  compacta?: boolean
  titulo?: string
  api: Pick<
    ApiMedios,
    | "solicitudes"
    | "pedirFotos"
    | "revisarSolicitud"
    | "vincularFoto"
    | "solicitarSubida"
    | "confirmar"
  > &
    Partial<Pick<ApiMedios, "acceso" | "revisarDirecta">>
  modo: "cliente" | "entrenador"
  nuevoId: () => string
  /** Visita con borrador abierto a la que se pueden incorporar fotos recibidas. */
  valoracionAbiertaId?: string | null
  registrarCierre?: (proteger: ((salir: () => void) => void) | null) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [solicitudes, setSolicitudes] = useState<SolicitudFotos[] | null>(null)
  const [directas, setDirectas] = useState<ListadoSolicitudesFotos["directas"]>()
  const [abierta, mostrar] = useState<string | null>(null)
  const [mensajeRevision, setMensajeRevision] = useState("")
  const [historial, verHistorial] = useState(false)
  useEffect(() => {
    if (!mensajeRevision) return
    const plazo = setTimeout(() => setMensajeRevision(""), 6000)
    return () => clearTimeout(plazo)
  }, [mensajeRevision])
  const [falloLectura, falloAlLeer] = useState(false)
  const [sinPermiso, denegar] = useState(false)
  const [pidiendo, setPidiendo] = useState(false)
  const [solicitudPendiente, setSolicitudPendiente] = useState<CrearSolicitudFotos | null>(null)
  const solicitudPendienteRef = useRef<CrearSolicitudFotos | null>(null)
  const [error, setError] = useState("")
  const [ocupado, setOcupado] = useState(false)
  const [intento, setIntento] = useState(0)
  const [fotoEnPreparacion, setFotoEnPreparacion] = useState<string | null>(null)
  // Foto elegida que el servidor aún no ha confirmado. Su copia solo está en
  // el dispositivo: se conserva para reintentar con la misma operación y se
  // suelta al confirmarse, al descartarla o al salir (RI07b).
  const [fotoPendiente, setFotoPendiente] = useState<FotoPendiente | null>(null)
  const fotoPendienteRef = useRef<FotoPendiente | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState<VistaPrevia | null>(null)
  const vistaPreviaRef = useRef<VistaPrevia | null>(null)
  // Con el permiso de la cámara bloqueado, el error ofrece abrir los ajustes.
  const [ofrecerAjustes, setOfrecerAjustes] = useState(false)
  // Cambiar de pestaña o volver atrás desmonta Progreso y aborta la subida: se pregunta
  // antes, porque la foto solo existe en el móvil hasta que el servidor la confirma.
  const { proteccion, proteger } = useSalidaProtegida(
    fotoPendiente !== null || vistaPrevia !== null || pidiendo,
    modo === "cliente" ? TEXTOS_FOTO : undefined,
  )
  const protegerActual = useRef(proteger)
  protegerActual.current = proteger
  useEffect(() => {
    registrarCierre?.((salir) => protegerActual.current(salir))
    return () => registrarCierre?.(null)
  }, [registrarCierre])
  const montado = useRef(true)
  // Síncrono: dos toques antes de repintar no arrancan dos envíos de la misma copia.
  const enviandoFoto = useRef(false)
  const subidaActiva = useRef<AbortController | null>(null)
  const porLiberar = useRef(new Set<string>())
  // Última lista leída del servidor: dice si una foto que falló aún se puede reintentar.
  const listaServidor = useRef<SolicitudFotos[] | null>(null)
  const guardarFotoPendiente = (pendiente: FotoPendiente | null): void => {
    fotoPendienteRef.current = pendiente
    if (montado.current) setFotoPendiente(pendiente)
  }
  const guardarVistaPrevia = (previa: VistaPrevia | null): void => {
    vistaPreviaRef.current = previa
    if (montado.current) setVistaPrevia(previa)
  }
  /** Suelta la vista previa si su solicitud ya no admite esa foto; devuelve el motivo. */
  const soltarPreviaSiNoSirve = (lista: SolicitudFotos[]): string | null => {
    const previa = vistaPreviaRef.current
    if (!previa) return null
    const destino = lista.find((solicitud) => solicitud.id === previa.solicitudId)
    if (destino && destino.estado !== "revisada" && !enviadaPara(destino, previa.vista)) return null
    guardarVistaPrevia(null)
    soltarCopia(previa.foto.uri, porLiberar.current)
    return `Esa solicitud ya no necesita la foto de ${NOMBRE_DE_VISTA[previa.vista]}; la vista previa se ha descartado.`
  }
  /**
   * Una foto en fallo cuya solicitud ya no la admite (revisada, desaparecida o
   * con esa vista ya recibida) no tiene botones para reintentarla ni
   * descartarla: se suelta su copia para no bloquear las demás vistas y se
   * devuelve el motivo para explicarlo. Solo usa refs y el setter del estado.
   */
  const soltarSiNoSeReintenta = (lista: SolicitudFotos[]): string | null => {
    const pendiente = fotoPendienteRef.current
    if (pendiente?.fase !== "fallo") return null
    const motivo = motivoSinReintento(pendiente, lista)
    if (motivo) {
      guardarFotoPendiente(null)
      soltarCopia(pendiente.foto.uri, porLiberar.current)
    }
    return motivo
  }
  useEffect(() => {
    montado.current = true
    const copias = porLiberar.current
    return () => {
      montado.current = false
      subidaActiva.current?.abort()
      for (const uri of [...copias]) soltarCopia(uri, copias)
      // La foto que esperaba una decisión ya no la tomará nadie.
      const previa = vistaPreviaRef.current
      if (previa) {
        vistaPreviaRef.current = null
        soltarCopia(previa.foto.uri, copias)
      }
      // Un envío en curso usa su copia y la suelta al terminar; aquí solo se
      // suelta la que esperaba un reintento que ya nadie puede pedir.
      const pendiente = fotoPendienteRef.current
      if (pendiente?.fase === "fallo") {
        fotoPendienteRef.current = null
        soltarCopia(pendiente.foto.uri, copias)
      }
    }
  }, [])
  useEffect(() => {
    if (!abierta) return
    const ocultar = () => mostrar(null)
    const estado = AppState.addEventListener("change", (estado) => {
      if (estado !== "active") ocultar()
    })
    const fuera = Platform.OS === "android" ? AppState.addEventListener("blur", ocultar) : null
    return () => {
      estado.remove()
      fuera?.remove()
    }
  }, [abierta])

  // Una operación por acción: un reintento tras una respuesta perdida no duplica.
  const operaciones = useRef(new Map<string, string>())
  const operacion = (clave: string): string => {
    const actual = operaciones.current.get(clave) ?? nuevoId()
    operaciones.current.set(clave, actual)
    return actual
  }

  useFocusEffect(
    useCallback(() => {
      let vigente = true
      const incluirDirectas = modo === "entrenador" && compacta && api.revisarDirecta && api.acceso
      const consulta = incluirDirectas
        ? api.solicitudes(clienteId, true)
        : api.solicitudes(clienteId)
      consulta
        .then(({ solicitudes: lista, directas: recibidas }) => {
          if (!vigente) return
          falloAlLeer(false)
          denegar(false)
          listaServidor.current = lista
          setSolicitudes(lista)
          setDirectas(incluirDirectas && recibidas?.clienteId === clienteId ? recibidas : undefined)
          const motivo = soltarSiNoSeReintenta(lista) ?? soltarPreviaSiNoSirve(lista)
          // Una foto que sigue esperando reintento conserva su explicación.
          setError(motivo ?? (fotoPendienteRef.current?.fase === "fallo" ? NO_SE_ENVIO : ""))
        })
        .catch((fallo: unknown) => {
          if (!vigente) return
          const falta = faltaDe(fallo, "No se pudieron cargar las solicitudes de fotos.")
          falloAlLeer(falta.reintentable)
          if (!falta.reintentable) {
            mostrar(null)
            denegar(true)
            listaServidor.current = null
            setSolicitudes(null)
            setDirectas(undefined)
          }
          setError(falta.texto)
        })
      return () => {
        vigente = false
        mostrar(null)
      }
    }, [api, clienteId, intento, actualizacion, compacta, modo]),
  )

  const actuando = useRef(false)
  const accion = async (
    clave: string,
    hacer: () => Promise<void>,
    respaldo: string,
  ): Promise<void> => {
    if (actuando.current || ocupado) return
    actuando.current = true
    setOcupado(true)
    setError("")
    try {
      await hacer()
      operaciones.current.delete(clave)
      setIntento((n) => n + 1)
    } catch (fallo) {
      const falta = faltaDe(fallo, respaldo)
      if (!falta.reintentable) {
        mostrar(null)
        denegar(true)
        setSolicitudes(null)
        setDirectas(undefined)
        listaServidor.current = null
        setPidiendo(false)
      }
      setError(falta.texto)
    } finally {
      actuando.current = false
      setOcupado(false)
    }
  }

  const revisarFoto = (id: string): void => {
    const revisar = api.revisarDirecta
    if (!revisar || ocupado || actuando.current) return
    mostrar(null)
    void accion(
      "directa:" + id,
      async () => {
        try {
          const recibo = await revisar(clienteId, id)
          if (recibo.medioId !== id) throw new Error("La confirmación no corresponde a esta foto.")
          setMensajeRevision("Foto revisada. Sigue en «Comparar fotos».")
        } catch (fallo) {
          // Si el cliente retiró la foto, refrescar la bandeja sin seguir ofreciéndola.
          if (!(fallo instanceof ErrorDelServidor && fallo.codigo === 404)) throw fallo
          setMensajeRevision("Esta foto ya no está disponible.")
        }
        setDirectas((d) =>
          d?.clienteId === clienteId ? { ...d, fotos: d.fotos.filter((f) => f.id !== id) } : d,
        )
      },
      "No se pudo marcar la foto. Ábrela para volver a intentarlo.",
    )
  }

  /** Solo la confirmación del servidor da la foto por recibida. */
  const transmitirFoto = async (pendiente: FotoPendiente): Promise<void> => {
    guardarFotoPendiente({ ...pendiente, fase: "subiendo" })
    if (montado.current) setError("")
    let confirmada: MedioFoto
    const cancelacion = new AbortController()
    subidaActiva.current = cancelacion
    try {
      confirmada = await subirFoto(
        api,
        {
          operacionId: pendiente.operacionId,
          clienteId,
          destino: { tipo: "solicitud", solicitudId: pendiente.solicitudId },
          vista: pendiente.vista,
          etiqueta: null,
          fechaToma: pendiente.fechaToma,
        },
        pendiente.foto,
        cancelacion,
        () => guardarFotoPendiente({ ...pendiente, fase: "confirmando" }),
      )
    } catch {
      if (montado.current) {
        guardarFotoPendiente({ ...pendiente, fase: "fallo" })
        // Si una relectura durante el envío ya cerró su solicitud, no espera reintento.
        const lista = listaServidor.current
        const motivo = lista ? soltarSiNoSeReintenta(lista) : null
        setError(motivo ?? NO_SE_ENVIO)
      } else {
        // Sin la pantalla nadie puede reintentar: la copia ya no sirve.
        guardarFotoPendiente(null)
        soltarCopia(pendiente.foto.uri, porLiberar.current)
      }
      return
    } finally {
      if (subidaActiva.current === cancelacion) subidaActiva.current = null
    }
    // El servidor ya tiene la foto: la copia local sobra.
    guardarFotoPendiente(null)
    soltarCopia(pendiente.foto.uri, porLiberar.current)
    if (!montado.current) return
    setSolicitudes((actuales) =>
      actuales === null
        ? null
        : actuales.map((solicitud) =>
            solicitud.id !== pendiente.solicitudId
              ? solicitud
              : {
                  ...solicitud,
                  estado: "recibida",
                  recibidaEn: solicitud.recibidaEn ?? new Date().toISOString(),
                  medios: [
                    ...solicitud.medios.filter((medio) => medio.id !== confirmada.id),
                    confirmada,
                  ],
                },
          ),
    )
  }

  const aportar = async (
    solicitud: SolicitudFotos,
    vista: VistaPedible,
    origen: OrigenFoto,
  ): Promise<void> => {
    if (ocupado || enviandoFoto.current || fotoPendienteRef.current || vistaPreviaRef.current)
      return
    enviandoFoto.current = true
    const clave = `${solicitud.id}:${vista}`
    setOcupado(true)
    setFotoEnPreparacion(clave)
    setError("")
    setOfrecerAjustes(false)
    try {
      const obtenida = await obtenerFoto(origen)
      if (obtenida.tipo !== "lista") {
        if (obtenida.tipo !== "cancelada" && montado.current) {
          setError(obtenida.mensaje)
          setOfrecerAjustes(obtenida.tipo === "sinPermiso" && obtenida.ajustes)
        }
        return
      }
      if (!montado.current) {
        // Preparada después de salir: no se envía ni se queda en el dispositivo.
        soltarCopia(obtenida.foto.uri, porLiberar.current)
        return
      }
      // No se envía nada todavía: primero se ve la foto y se decide.
      guardarVistaPrevia({ solicitudId: solicitud.id, vista, origen, foto: obtenida.foto })
    } catch {
      if (montado.current)
        setError("No se pudo preparar la foto. Elige otra o inténtalo con la cámara.")
    } finally {
      enviandoFoto.current = false
      if (montado.current) {
        setOcupado(false)
        setFotoEnPreparacion(null)
      }
    }
  }

  /** «Usar esta»: ahora sí se envía, con una operación nueva para esta foto. */
  const usarFoto = async (fechaToma: string): Promise<void> => {
    const previa = vistaPreviaRef.current
    if (!previa || ocupado || enviandoFoto.current || fotoPendienteRef.current) return
    enviandoFoto.current = true
    setOcupado(true)
    try {
      const pendiente: FotoPendiente = {
        solicitudId: previa.solicitudId,
        vista: previa.vista,
        fechaToma,
        operacionId: nuevoId(),
        foto: previa.foto,
        fase: "subiendo",
      }
      guardarVistaPrevia(null)
      guardarFotoPendiente(pendiente)
      await transmitirFoto(pendiente)
    } finally {
      enviandoFoto.current = false
      if (montado.current) setOcupado(false)
    }
  }

  /** «Repetir»: se suelta esta copia y se vuelve a abrir la cámara o la galería. */
  const repetirFoto = async (): Promise<void> => {
    const previa = vistaPreviaRef.current
    if (!previa || ocupado || enviandoFoto.current) return
    const solicitud = listaServidor.current?.find((x) => x.id === previa.solicitudId)
    guardarVistaPrevia(null)
    soltarCopia(previa.foto.uri, porLiberar.current)
    if (solicitud) await aportar(solicitud, previa.vista, previa.origen)
  }

  /** Mismo contenido, misma operación: el reintento no crea otra foto. */
  const reintentarFoto = async (): Promise<void> => {
    const pendiente = fotoPendienteRef.current
    if (pendiente?.fase !== "fallo" || enviandoFoto.current) return
    enviandoFoto.current = true
    setOcupado(true)
    try {
      await transmitirFoto(pendiente)
    } finally {
      enviandoFoto.current = false
      if (montado.current) setOcupado(false)
    }
  }

  /**
   * Descarta la foto que no se pudo enviar y relee las solicitudes por si el
   * envío llegó a confirmarse y solo se perdió la respuesta.
   */
  const descartarFoto = (): void => {
    const pendiente = fotoPendienteRef.current
    if (pendiente?.fase !== "fallo" || enviandoFoto.current) return
    guardarFotoPendiente(null)
    soltarCopia(pendiente.foto.uri, porLiberar.current)
    setError("")
    setIntento((n) => n + 1)
  }

  const abiertas = (solicitudes ?? []).filter((x) => x.estado !== "revisada")
  const anteriores = (solicitudes ?? []).filter((x) => x.estado === "revisada")
  const visibles =
    modo === "cliente"
      ? abiertas
      : [
          ...abiertas.sort(
            (a, b) =>
              Number(b.estado === "recibida") - Number(a.estado === "recibida") ||
              (a.fechaLimite ?? "9999-12-31").localeCompare(b.fechaLimite ?? "9999-12-31"),
          ),
          ...(historial ? anteriores : []),
        ]
  const revelada =
    abierta &&
    visibles.find((s) => s.medios.some((m) => m.id === abierta && m.estado === "disponible"))
  const hoy = hoyAgenda()
  const resumen = modo === "entrenador" && compacta
  const enviadas = resumen && !sinPermiso && directas?.clienteId === clienteId ? directas.fotos : []
  const primera = enviadas[0]

  return (
    <View style={s.grupo}>
      {proteccion}
      {resumen && !pidiendo && !sinPermiso && mensajeRevision !== "" && (
        <Text style={s.texto} accessibilityLiveRegion="polite">
          {mensajeRevision}
        </Text>
      )}
      {primera && !pidiendo && api.acceso && api.revisarDirecta && (
        <AvisoFotosDirectas
          cantidad={enviadas.length}
          hayMas={!!directas?.hayMas}
          ocupado={ocupado}
          abrir={() => {
            setMensajeRevision("")
            mostrar(primera.id)
          }}
        />
      )}
      {resumen ? (
        !pidiendo && (
          <View style={s.encabezado}>
            <Text style={s.subtitulo} accessibilityRole="header">
              {titulo ?? "Solicitudes"}
            </Text>
            {!sinPermiso && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Pedir fotos al cliente"
                style={s.pedir}
                onPress={() => setPidiendo(true)}
              >
                <Text style={s.enlace}>Pedir fotos al cliente</Text>
              </Pressable>
            )}
          </View>
        )
      ) : (
        <Titulo>
          {titulo ?? (modo === "cliente" ? "Fotos que te pide tu entrenador" : "Fotos del cliente")}
        </Titulo>
      )}
      {error !== "" && <AvisoDeError mensaje={error} />}
      {falloLectura && (
        <BotonSecundario texto="Reintentar solicitudes" onPress={() => setIntento((n) => n + 1)} />
      )}
      {modo === "entrenador" &&
        !sinPermiso &&
        (pidiendo ? (
          <PedirFotos
            anteriores={solicitudes?.[0]?.vistas}
            cancelar={() => setPidiendo(false)}
            ocupado={ocupado}
            pendiente={solicitudPendiente !== null}
            pedir={(vistas, fechaLimite, mensaje) =>
              void accion(
                "pedir",
                async () => {
                  const datos = solicitudPendienteRef.current ?? {
                    operacionId: operacion("pedir"),
                    vistas: [...vistas],
                    fechaLimite,
                    mensaje,
                  }
                  solicitudPendienteRef.current = datos
                  setSolicitudPendiente(datos)
                  try {
                    await api.pedirFotos(clienteId, datos)
                  } catch (fallo) {
                    if (
                      (fallo instanceof ErrorDePeticion && fallo.detalle.statusCode === 400) ||
                      fallo instanceof ErrorDePermiso
                    ) {
                      solicitudPendienteRef.current = null
                      setSolicitudPendiente(null)
                      operaciones.current.delete("pedir")
                    }
                    throw fallo
                  }
                  solicitudPendienteRef.current = null
                  setSolicitudPendiente(null)
                  setPidiendo(false)
                },
                "No se pudo enviar la solicitud. Vuelve a intentarlo: no se duplicará.",
              )
            }
          />
        ) : (
          !resumen && (
            <BotonPrincipal
              sinMargen
              texto="Pedir fotos al cliente"
              onPress={() => setPidiendo(true)}
            />
          )
        ))}
      {ofrecerAjustes && error !== "" && (
        <BotonSecundario
          texto="Abrir ajustes"
          etiquetaAccesible="Abrir los ajustes del móvil para dar permiso a la cámara"
          onPress={() => void Linking.openSettings().catch(() => undefined)}
        />
      )}
      {modo === "cliente" &&
        !vistaPrevia &&
        visibles.some((x) => x.vistas.some((v) => !enviadaPara(x, v))) && <GuiaFotos />}
      {solicitudes === null ? (
        error === "" && <Text style={s.tenue}>Cargando solicitudes…</Text>
      ) : visibles.length === 0 ? (
        <Text style={s.tenue}>
          {modo === "cliente"
            ? "No tienes fotos pendientes de enviar."
            : anteriores.length
              ? "No hay solicitudes abiertas."
              : "Aún no has pedido fotos."}
        </Text>
      ) : (
        visibles.map((solicitud) => (
          <Tarjeta key={solicitud.id}>
            <Fila primera>
              <View style={s.textos}>
                {(!resumen || solicitud.estado === "revisada") && (
                  <Text style={s.fuerte}>
                    {solicitud.vistas.map((v) => NOMBRE_DE_VISTA[v]).join(" · ")}
                  </Text>
                )}
                <Text
                  style={resumen && solicitud.estado !== "revisada" ? s.tituloEstado : s.estado}
                >
                  {modo === "cliente" && solicitud.estado === "recibida"
                    ? estadoCliente(solicitud)
                    : NOMBRE_DE_ESTADO[solicitud.estado]}
                </Text>
                <Text style={s.tenue}>
                  Pedidas el {fechaLegible(solicitud.creadaEn.slice(0, 10))}
                  {solicitud.fechaLimite &&
                  solicitud.estado !== "revisada" &&
                  vistasPendientes(solicitud.vistas, solicitud.medios).length > 0
                    ? ` · ${plazoDeFotos(solicitud.fechaLimite, hoy)}`
                    : ""}
                </Text>
                {solicitud.mensaje && (
                  <Text style={resumen ? s.indicacion : s.texto}>{solicitud.mensaje}</Text>
                )}
              </View>
            </Fila>
            {modo === "cliente" && (
              <View style={s.grupo}>
                {solicitud.vistas.map((vista) => {
                  const medio = solicitud.medios.find(
                    (foto) => foto.vista === vista && foto.estado === "disponible",
                  )
                  const clave = `${solicitud.id}:${vista}`
                  const pendiente =
                    fotoPendiente?.solicitudId === solicitud.id && fotoPendiente.vista === vista
                      ? fotoPendiente
                      : null
                  const previa =
                    vistaPrevia?.solicitudId === solicitud.id && vistaPrevia.vista === vista
                      ? vistaPrevia
                      : null
                  return (
                    <View key={vista} style={s.vistaSolicitada}>
                      <Text style={s.texto}>
                        {NOMBRE_DE_VISTA[vista]} ·{" "}
                        {medio ? `enviada el ${fechaLegible(medio.fechaToma)}` : "pendiente"}
                      </Text>
                      {pendiente?.fase === "fallo" ? (
                        <View style={s.accionesFoto}>
                          <BotonSecundario
                            texto="Reintentar envío"
                            etiquetaAccesible={`Reintentar envío de la foto de ${NOMBRE_DE_VISTA[vista]}`}
                            ocupado={ocupado}
                            onPress={() => void reintentarFoto()}
                          />
                          <BotonSecundario
                            texto="Descartar foto"
                            etiquetaAccesible={`Descartar la foto de ${NOMBRE_DE_VISTA[vista]} sin enviarla`}
                            deshabilitado={ocupado}
                            onPress={descartarFoto}
                          />
                        </View>
                      ) : pendiente ? (
                        <Text style={s.estado}>
                          {pendiente.fase === "confirmando"
                            ? "Confirmando foto…"
                            : "Subiendo foto…"}
                        </Text>
                      ) : previa ? (
                        <PreviaSolicitud
                          foto={previa.foto}
                          nombre={NOMBRE_DE_VISTA[vista]}
                          galeria={previa.origen === "galeria"}
                          ocupado={ocupado}
                          enviar={(fecha) => void usarFoto(fecha)}
                          repetir={() => void repetirFoto()}
                          descartar={() => {
                            guardarVistaPrevia(null)
                            soltarCopia(previa.foto.uri, porLiberar.current)
                          }}
                        />
                      ) : !medio && solicitud.estado !== "revisada" ? (
                        <View style={s.accionesFoto}>
                          <BotonSecundario
                            texto={fotoEnPreparacion === clave ? "Abriendo cámara…" : "Hacer foto"}
                            etiquetaAccesible={`Hacer foto de ${NOMBRE_DE_VISTA[vista]} con la cámara`}
                            ocupado={ocupado}
                            deshabilitado={fotoPendiente !== null || vistaPrevia !== null}
                            onPress={() => void aportar(solicitud, vista, "camara")}
                          />
                          <BotonSecundario
                            texto={
                              fotoEnPreparacion === clave
                                ? "Abriendo galería…"
                                : "Elegir de galería"
                            }
                            etiquetaAccesible={`Elegir foto de ${NOMBRE_DE_VISTA[vista]} desde la galería`}
                            ocupado={ocupado}
                            deshabilitado={fotoPendiente !== null || vistaPrevia !== null}
                            onPress={() => void aportar(solicitud, vista, "galeria")}
                          />
                        </View>
                      ) : null}
                    </View>
                  )
                })}
              </View>
            )}
            {modo === "entrenador" && (
              <RevisionSolicitud
                solicitud={solicitud}
                ocupado={ocupado || solicitudPendiente !== null}
                ver={api.acceso ? (foto) => mostrar(foto.id) : undefined}
                incorporar={
                  valoracionAbiertaId
                    ? (medio) =>
                        void accion(
                          `vincular:${medio.id}`,
                          async () => {
                            await api.vincularFoto(clienteId, valoracionAbiertaId, medio.id)
                          },
                          "No se pudo incorporar la foto.",
                        )
                    : undefined
                }
                revisar={() =>
                  void accion(
                    `revisar:${solicitud.id}`,
                    async () => {
                      await api.revisarSolicitud(
                        clienteId,
                        solicitud.id,
                        operacion(`revisar:${solicitud.id}`),
                      )
                    },
                    "No se pudo marcar como revisada.",
                  )
                }
              />
            )}
          </Tarjeta>
        ))
      )}
      {modo === "entrenador" && anteriores.length > 0 && (
        <BotonEnlace
          texto={historial ? "Ocultar historial" : `Ver revisadas · ${anteriores.length}`}
          onPress={() => verHistorial(!historial)}
        />
      )}
      {abierta && enviadas.some((f) => f.id === abierta) && api.acceso && api.revisarDirecta && (
        <FotoRecibida
          id={abierta}
          fotos={enviadas}
          acceso={api.acceso}
          ver={mostrar}
          cerrar={() => mostrar(null)}
          ocupado={ocupado}
          revisar={revisarFoto}
        />
      )}
      {revelada && api.acceso && (
        <FotoRecibida
          id={abierta}
          fotos={ordenarFotos(revelada).filter((f) => f.estado === "disponible")}
          acceso={api.acceso}
          ver={mostrar}
          cerrar={() => mostrar(null)}
        />
      )}
    </View>
  )
}

function estadoCliente(solicitud: SolicitudFotos): string {
  const faltan = vistasPendientes(solicitud.vistas, solicitud.medios).length
  return faltan
    ? `Recibida · faltan ${faltan} ${faltan === 1 ? "vista" : "vistas"}`
    : NOMBRE_DE_ESTADO.recibida
}

function GuiaFotos(): React.JSX.Element {
  const [abierta, cambiar] = useState(false)
  const s = useEstilos()
  return (
    <View style={s.guia}>
      <Pressable
        onPress={() => cambiar(!abierta)}
        style={s.controles}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        accessibilityLabel="Cómo hacer las fotos"
      >
        <Text style={s.fuerte}>Cómo hacer las fotos</Text>
        <Text style={s.enlace} aria-hidden>
          {abierta ? "−" : "+"}
        </Text>
      </Pressable>
      {abierta && (
        <View style={s.grupo}>
          <Image
            source={guiaFotos}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Ejemplo de encuadre de cuerpo entero de frente, de perfil y de espaldas"
            style={s.ejemplo}
            resizeMode="contain"
          />
          <Text style={s.texto}>
            Deja espacio por encima de la cabeza y bajo los pies. Mantén la cámara recta y usa la
            misma distancia y luz en cada revisión.
          </Text>
          <Text style={s.tenue}>
            Usa ropa deportiva cómoda y un fondo sin otras personas. Envía solo las vistas que te
            han pedido.
          </Text>
        </View>
      )}
    </View>
  )
}

const TEXTOS_FOTO = {
  titulo: "¿Salir sin enviar la foto?",
  texto:
    "Tu foto todavía no se ha enviado. Si sales ahora se perderá y tendrás que hacerla otra vez.",
  confirmar: "Salir y perder la foto",
  cancelar: "Quedarme",
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    encabezado: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      alignItems: "center",
      columnGap: 10,
      minHeight: 44,
    },
    pedir: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
    subtitulo: { fontFamily: tema.fuenteSemi, fontSize: 15, color: tema.textoSecundario },
    tituloEstado: { fontFamily: tema.fuenteBoton, fontSize: 18, color: tema.texto },
    indicacion: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 6,
    },
    textos: { flex: 1, gap: 4 },
    texto: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 15 },
    fuerte: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    estado: { color: tema.textoSecundario, fontFamily: tema.fuenteSemi, fontSize: 13 },
    enlace: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14 },
    guia: {
      backgroundColor: tema.superficieAlta,
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 8,
      gap: 6,
    },
    controles: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 44,
    },
    ejemplo: { width: "100%", aspectRatio: 3 / 2, borderRadius: 12 },
    vistaSolicitada: { gap: 8 },
    accionesFoto: { gap: 8 },
  }),
)
