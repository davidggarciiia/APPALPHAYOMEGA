import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Linking,
  Platform,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native"
import { useFocusEffect, type Href } from "expo-router"
import { SafeAreaView } from "react-native-safe-area-context"
import { ESTADOS_LEAD, type EstadoLead, type Lead } from "@alpha-omega/shared"

import { Actualizar } from "../componentes/actualizar"
import { Aviso } from "../componentes/aviso"
import { AvisoDeshacer } from "../componentes/aviso-deshacer"
import { BotonEnlace } from "../componentes/botones"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { EstadoVacio } from "../componentes/estado-vacio"
import { Pestanas } from "../componentes/piezas"
import { faltaDe } from "../lib/errores"
import { ErrorDePeticion } from "../lib/http"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { empezarAlta, tomarAltaCreada } from "./alta-desde-lead"
import { crearApiLeads } from "./api"
import { compartirFormulario, formularioPublico } from "./formulario-publico"
import { OpcionesLead } from "./opciones-lead"
import { TarjetaLead, TARJETAS_ESCALONADAS } from "./tarjeta-lead"
import { enlaceWhatsApp, PESTANA, primerNombre } from "./textos"
import { useLeads } from "./use-leads"

const VACIO: Record<EstadoLead, { titulo: string; texto: string }> = {
  nuevo: {
    titulo: "Nadie nuevo por ahora",
    texto: "Aquí aparecerán las personas que rellenen el formulario de tu Instagram.",
  },
  contactado: {
    titulo: "Nadie contactado",
    texto: "Al escribir a alguien por WhatsApp, pasa aquí solo.",
  },
  cliente: { titulo: "Aún sin clientes", texto: "Cuando des de alta a un lead, lo verás aquí." },
  descartado: { titulo: "Nadie descartado", texto: "Lo que descartes se guarda por si vuelve." },
}

const MOVIDO: Record<EstadoLead, string> = {
  nuevo: "vuelve a Nuevos",
  contactado: "pasa a Contactados",
  cliente: "ya es cliente",
  descartado: "pasa a Descartados",
}

/** WhatsApp deja la app detrás: el plazo para deshacer empieza a contar al volver. */
function usePrimerPlano(): boolean {
  const [delante, fijar] = useState(AppState.currentState !== "background")
  useEffect(() => {
    const actividad = AppState.addEventListener("change", (fase) => fijar(fase !== "background"))
    return () => actividad.remove()
  }, [])
  return delante
}

export function BandejaLeads({
  pedir,
  abrir,
}: {
  pedir: PeticionAutenticada
  abrir: (ruta: Href) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const api = useMemo(() => crearApiLeads(pedir), [pedir])
  const [filtro, filtrar] = useState<EstadoLead>("nuevo")
  const { leads, tramos, recuento, leyendo, falta, leer, cambiar, borrar } = useLeads(api, filtro)
  const delante = usePrimerPlano()
  /** Siguen un instante en la lista que dejan, mientras se pliegan. */
  const [saliendo, fijarSaliendo] = useState<readonly string[]>([])
  const [elegido, elegir] = useState<string | null>(null)
  const [movido, avisar] = useState<{ lead: Lead; estado: EstadoLead; vez: number } | null>(null)
  const [error, informar] = useState<{ texto: string; reintentar?: () => void } | null>(null)
  const [copiado, fijarCopiado] = useState(false)
  const vez = useRef(0)
  const vistos = useRef(new Set<string>())

  const visibles = useMemo(
    () => leads.filter((lead) => lead.estado === filtro || saliendo.includes(lead.id)),
    [leads, filtro, saliendo],
  )
  useEffect(() => {
    for (const { id } of visibles) vistos.current.add(id)
  }, [visibles])

  const fallar = useCallback((causa: unknown, respaldo: string, reintentar?: () => void): void => {
    avisar(null)
    // El servidor explica por qué no puede ser, p. ej. que esa persona ha vuelto a escribir.
    if (causa instanceof ErrorDePeticion) return informar({ texto: causa.message })
    const { texto, reintentable } = faltaDe(causa, respaldo)
    informar({ texto, reintentar: reintentable ? reintentar : undefined })
  }, [])

  const mover = useCallback(
    async (lead: Lead, estado: EstadoLead, conAviso = true): Promise<void> => {
      informar(null)
      if (lead.estado === filtro) fijarSaliendo((previos) => [...previos, lead.id])
      avisar(conAviso ? { lead, estado, vez: ++vez.current } : null)
      try {
        await cambiar(lead, { estado })
      } catch (causa) {
        fallar(causa, `No se ha podido mover a ${primerNombre(lead)}.`, () => {
          void mover(lead, estado, conAviso)
        })
      }
    },
    [filtro, cambiar, fallar],
  )

  const anotar = async (lead: Lead, nota: string | null): Promise<void> => {
    informar(null)
    try {
      await cambiar(lead, { nota })
    } catch (causa) {
      fallar(causa, "No se ha podido guardar la nota.", () => void anotar(lead, nota))
    }
  }

  const escribir = useCallback(
    (lead: Lead): void => {
      // Primero abrir: el navegador solo deja hacerlo dentro del propio toque.
      const apertura = Linking.openURL(enlaceWhatsApp(lead))
      const nuevo = lead.estado === "nuevo"
      if (nuevo) void mover(lead, "contactado")
      apertura.catch(() => {
        if (nuevo) void mover({ ...lead, estado: "contactado" }, "nuevo", false)
        informar({ texto: "No se ha podido abrir WhatsApp." })
      })
    },
    [mover],
  )
  const llamar = useCallback((lead: Lead): void => {
    Linking.openURL(`tel:${lead.telefono}`).catch(() =>
      informar({ texto: "Este dispositivo no puede llamar." }),
    )
  }, [])
  const retirar = useCallback((id: string): void => {
    fijarSaliendo((previos) => previos.filter((otro) => otro !== id))
  }, [])

  useFocusEffect(
    useCallback(() => {
      const lead = tomarAltaCreada()
      if (lead) void mover(lead, "cliente")
    }, [mover]),
  )

  const tramo = tramos[filtro]
  const vacia = !!tramo && !visibles.length
  const puedeSeguir = !!tramo?.hayMas && !leyendo && !falta
  // Si se vacía lo leído moviendo leads, la lista no tiene un final al que llegar para pedir más.
  useEffect(() => {
    if (vacia && puedeSeguir) void leer("mas")
  }, [vacia, puedeSeguir, leer])

  const enlace = formularioPublico()
  const compartir = async (url: string): Promise<void> => {
    try {
      fijarCopiado((await compartirFormulario(url)) === "copiado")
    } catch {
      informar({ texto: `No se ha podido compartir. El enlace es ${url}` })
    }
  }

  return (
    <SafeAreaView edges={["left", "right"]} style={s.pantalla}>
      <View style={s.filtros}>
        <View style={s.pestanas}>
          <Pestanas
            opciones={ESTADOS_LEAD.map((valor) => ({
              valor,
              texto: recuento ? `${PESTANA[valor]} · ${recuento[valor]}` : PESTANA[valor],
            }))}
            activa={filtro}
            cambiar={(estado) => {
              fijarSaliendo([])
              filtrar(estado)
            }}
          />
        </View>
        {/* El navegador no tiene el gesto de tirar para refrescar. */}
        {Platform.OS === "web" && (
          <Actualizar
            etiqueta="Actualizar leads"
            ocupado={!!leyendo}
            actualizar={() => void leer("gesto")}
          />
        )}
      </View>
      {falta && falta.de !== "mas" && (
        <View style={s.aviso}>
          <Aviso
            tipo={tramo ? "conexion" : "error"}
            mensaje={falta.texto}
            alReintentar={falta.reintentable ? () => void leer("entrada") : undefined}
          />
        </View>
      )}
      {!tramo ? (
        !falta && <Carga />
      ) : (
        <FlatList
          key={filtro}
          testID="lista-leads"
          data={visibles}
          keyExtractor={(lead) => lead.id}
          contentContainerStyle={s.lista}
          refreshControl={
            <RefreshControl
              refreshing={leyendo === "gesto"}
              onRefresh={() => void leer("gesto")}
              tintColor={tema.acento}
              colors={[tema.acento]}
              progressBackgroundColor={tema.superficie}
            />
          }
          onEndReached={puedeSeguir ? () => void leer("mas") : undefined}
          onEndReachedThreshold={0.5}
          renderItem={({ item, index }) => (
            <TarjetaLead
              lead={item}
              turno={index < TARJETAS_ESCALONADAS && !vistos.current.has(item.id) ? index : null}
              saliendo={item.estado !== filtro}
              escribir={escribir}
              llamar={llamar}
              opciones={elegir}
              alSalir={retirar}
            />
          )}
          ListEmptyComponent={
            tramo.hayMas ? undefined : (
              <EstadoVacio
                icono="leads"
                {...VACIO[filtro]}
                accion={
                  filtro === "nuevo" && enlace
                    ? {
                        texto: copiado ? "Enlace copiado" : "Compartir formulario",
                        pulsar: () => void compartir(enlace),
                      }
                    : undefined
                }
              />
            )
          }
          ListFooterComponent={
            tramo.hayMas ? (
              <View style={s.pie}>
                {leyendo === "mas" ? (
                  <ActivityIndicator color={tema.acento} accessibilityLabel="Cargando más leads" />
                ) : falta?.de === "mas" ? (
                  <Aviso
                    tipo="error"
                    mensaje={falta.texto}
                    alReintentar={falta.reintentable ? () => void leer("mas") : undefined}
                  />
                ) : (
                  <BotonEnlace
                    texto="Cargar más"
                    etiquetaAccesible="Cargar más leads"
                    onPress={() => void leer("mas")}
                  />
                )}
              </View>
            ) : undefined
          }
        />
      )}
      {(error || movido) && (
        <View style={s.flotante}>
          {error ? (
            <Aviso
              tipo="error"
              mensaje={error.texto}
              alReintentar={error.reintentar}
              alCerrar={() => informar(null)}
            />
          ) : (
            movido && (
              <AvisoDeshacer
                id={movido.vez}
                visible={delante}
                mensaje={`${primerNombre(movido.lead)} ${MOVIDO[movido.estado]}`}
                alDeshacer={() => {
                  const { lead, estado } = movido
                  void mover({ ...lead, estado }, lead.estado, false)
                }}
                alExpirar={() => avisar(null)}
              />
            )
          )}
        </View>
      )}
      <OpcionesLead
        lead={leads.find(({ id }) => id === elegido)}
        cerrar={() => elegir(null)}
        darDeAlta={(lead) => {
          empezarAlta(lead)
          abrir({ pathname: "/cliente/nuevo", params: { lead: lead.id } })
        }}
        mover={(lead, estado) => void mover(lead, estado)}
        anotar={(lead, nota) => void anotar(lead, nota)}
        borrar={borrar}
      />
    </SafeAreaView>
  )
}

function Carga(): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.lista} accessibilityLabel="Cargando leads" accessibilityState={{ busy: true }}>
      <GrupoEsqueletos>
        {[0, 1, 2].map((n) => (
          <Esqueleto key={n} alto={172} radio={radio.tarjeta} estilo={s.hueco} />
        ))}
      </GrupoEsqueletos>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: "transparent" },
    filtros: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
      paddingHorizontal: espacio[20],
    },
    pestanas: { flex: 1, minWidth: 0 },
    aviso: { paddingHorizontal: espacio[20], paddingTop: espacio[12] },
    // El hueco final deja leer la última tarjeta por encima del aviso de deshacer.
    lista: {
      flexGrow: 1,
      paddingHorizontal: espacio[20],
      paddingTop: espacio[16],
      paddingBottom: 88,
    },
    hueco: { marginBottom: espacio[12] },
    pie: { alignItems: "center", paddingVertical: espacio[12] },
    flotante: {
      position: "absolute",
      bottom: espacio[12],
      left: espacio[20],
      right: espacio[20],
      borderRadius: radio.tarjetaInterna,
      backgroundColor: tema.superficie,
    },
  }),
)
