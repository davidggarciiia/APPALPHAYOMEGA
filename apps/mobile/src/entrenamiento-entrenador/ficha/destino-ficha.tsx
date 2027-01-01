import { useAbrirDetalle } from "../../componentes/abrir-detalle"
import { useCallback, useState } from "react"
import { randomUUID } from "expo-crypto"
import { useLocalSearchParams, useRouter } from "expo-router"
import { StyleSheet, Text, View, Platform, KeyboardAvoidingView } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { FichaDeUsuarioSchema, type Molestia } from "@alpha-omega/shared"

import { Aviso } from "../../componentes/aviso"
import { Esqueleto, GrupoEsqueletos } from "../../componentes/esqueleto"
import {
  AvisoDeError,
  BotonEnlace,
  BotonPrincipal,
  BotonSecundario,
  PantallaDeFormulario,
} from "../../componentes/formulario"
import { useSalidaProtegida } from "../../componentes/salida-protegida"
import { useEntrenamiento } from "../../entrenamiento/use-entrenamiento"
import { fechaLegible } from "../../entrenamiento/fechas"
import { BotonAtras } from "../../entrenamiento/sesion/controles"
import { useNutricion } from "../../nutricion/api"
import { ValoracionesProfesional } from "../../seguimiento/editor-valoracion"
import { Pestanas } from "../../componentes/piezas"
import { EvolucionValoraciones, FotosEvolucion } from "../../seguimiento/evolucion-valoraciones"
import { TomaDeProgreso } from "../../seguimiento/toma-de-progreso"
import { SolicitudesFotos } from "../../seguimiento/solicitudes-fotos"
import { ProgresoCliente } from "../../seguimiento/progreso"
import { useSeguimiento } from "../../seguimiento/use-seguimiento"
import { useMedios } from "../../seguimiento/use-medios"
import type { ApiMedios } from "../../seguimiento/medios-api"
import { useValoraciones } from "../../seguimiento/use-valoraciones"
import { useSesion } from "../../sesion"
import { radio, crearEstilos, useTema } from "../../tema"
import { DialogoResponder, textoDeMolestia } from "./atencion"
import { SesionesDelCliente } from "./sesiones"
import { useDatosFicha, type FuentesFicha } from "./use-datos-ficha"

type Destino = "sesiones" | "progreso" | "valoraciones" | "molestias" | "fotos"
type VistaProgreso = "ejercicios" | "visitas" | "registro"
const TITULOS = {
  sesiones: "Sesiones",
  fotos: "Fotos de progreso",
  progreso: "Progreso",
  valoraciones: "Valoraciones",
  molestias: "Molestias",
}

export function DestinoFicha({ destino }: { destino: Destino }): React.JSX.Element {
  const s = useEstilos()
  const { id, valoracionInicial, visitas, correoFallido } = useLocalSearchParams<{
    id: string
    valoracionInicial?: string
    correoFallido?: string
    visitas?: string
  }>()
  const { estado, pedir } = useSesion()
  const api = useEntrenamiento()
  const seguimiento = useSeguimiento()
  const valoraciones = useValoraciones()
  const medios = useMedios()
  const nutricion = useNutricion()
  const leerFicha = useCallback(
    (signal?: AbortSignal) =>
      pedir(`/usuarios/${encodeURIComponent(id)}`, FichaDeUsuarioSchema, { signal }),
    [pedir, id],
  )
  const contenido =
    estado.fase === "dentro" && estado.usuario.rol === "entrenador" && typeof id === "string" ? (
      <ContenidoDestino
        key={`${estado.usuario.id}:${id}:${destino}`}
        destino={destino}
        clienteId={id}
        api={api}
        seguimiento={seguimiento}
        valoraciones={valoraciones}
        medios={medios}
        nutricion={nutricion}
        leerFicha={leerFicha}
        abrirVisitas={visitas === "1"}
        correoFallido={correoFallido}
        inicial={valoracionInicial === "1"}
      />
    ) : (
      <Text style={s.texto}>Esta pantalla requiere una cuenta de entrenador.</Text>
    )
  if (
    destino === "progreso" &&
    estado.fase === "dentro" &&
    estado.usuario.rol === "entrenador" &&
    typeof id === "string"
  )
    return contenido
  return destino === "sesiones" ? (
    <SafeAreaView edges={["left", "right"]} style={s.flexible}>
      <View style={s.pantallaLista}>{contenido}</View>
    </SafeAreaView>
  ) : (
    <PantallaDeFormulario sinTarjeta>{contenido}</PantallaDeFormulario>
  )
}

function ContenidoDestino(
  props: FuentesFicha & {
    destino: Destino
    medios: ApiMedios
    correoFallido?: string
    inicial: boolean
    abrirVisitas: boolean
    valoraciones: ReturnType<typeof useValoraciones>
  },
): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { destino, clienteId, api, seguimiento, valoraciones, medios, inicial } = props
  const [vista, cambiarVista] = useState<VistaProgreso>(
    props.abrirVisitas ? "visitas" : "ejercicios",
  )
  const { datos, error, copia, denegada, responder, reintentar, reintentando } = useDatosFicha(
    props,
    destino === "progreso" && vista !== "ejercicios" ? "seguimiento" : destino,
  )
  const [haciendoFotos, hacerFotos] = useState(false)
  const [actualizacion, actualizarSolicitudes] = useState(0)
  const [editando, setEditando] = useState(false)
  const [respondiendo, setRespondiendo] = useState<Molestia | null>(null)
  const { proteger, proteccion } = useSalidaProtegida(editando && !denegada)
  const router = useRouter()
  const abrirDetalle = useAbrirDetalle()
  const volver = (): void =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/entrenador/cliente/[id]", params: { id: clienteId } })
  const nombre = datos ? [datos.ficha.nombre, datos.ficha.apellidos].filter(Boolean).join(" ") : ""
  const abrir = useCallback(
    (id: string, prescrito?: string): void =>
      abrirDetalle({
        pathname: "/entrenamiento/[id]",
        params: { id, nombre, ...(prescrito && { prescrito }) },
      }),
    [abrirDetalle, nombre],
  )
  const abrirEjercicio = useCallback(
    (ejercicioId: string) =>
      abrirDetalle({
        pathname: "/entrenador/cliente/[id]/ejercicio/[ejercicioId]",
        params: { id: clienteId, ejercicioId },
      }),
    [abrirDetalle, clienteId],
  )
  const cabecera = (
    <View style={destino === "fotos" || destino === "progreso" ? s.grupo : s.contenido}>
      {proteccion}
      <View style={s.barra}>
        {!denegada && (
          <BotonAtras
            etiqueta={destino === "fotos" ? "Volver" : "Volver a la ficha"}
            onPress={() => proteger(volver)}
          />
        )}
        {destino === "progreso" ? (
          <View style={s.nombre}>
            <Text accessibilityRole="header" style={s.tituloProgreso}>
              {TITULOS.progreso}
            </Text>
            {nombre !== "" && (
              <Text style={s.tenue} numberOfLines={1}>
                {nombre}
              </Text>
            )}
          </View>
        ) : (
          <Text style={[s.tenue, s.nombre, destino === "fotos" && s.persona]}>{nombre}</Text>
        )}
      </View>
      {destino !== "progreso" &&
        ((destino !== "valoraciones" && destino !== "fotos") || !datos) && (
          <Text style={s.titulo} accessibilityRole="header">
            {TITULOS[destino]}
          </Text>
        )}
      {error !== "" &&
        (datos ? (
          <Aviso
            mensaje={copia ? `Sin conexión · copia de las ${copia}` : error}
            alReintentar={reintentar}
            reintentando={reintentando}
          />
        ) : (
          <View style={s.grupo}>
            <AvisoDeError mensaje={error} />
            {denegada ? (
              <BotonSecundario
                texto="Volver a clientes"
                onPress={() => router.dismissTo("/cartera")}
              />
            ) : (
              <BotonSecundario texto="Reintentar" onPress={reintentar} />
            )}
          </View>
        ))}
    </View>
  )
  if (destino === "progreso") {
    const cuerpo = !datos ? null : vista === "visitas" ? (
      <EvolucionValoraciones
        clienteId={clienteId}
        api={valoraciones}
        modo="entrenador"
        fotos={{ api: medios, puedeBorrar: () => true }}
      />
    ) : (
      <ProgresoCliente
        apartado={vista}
        alEditar={setEditando}
        clienteId={clienteId}
        seguimiento={seguimiento}
        entrenamiento={api}
        modo="entrenador"
        resultados={datos.resultados}
        abrirEjercicio={abrirEjercicio}
      />
    )
    return (
      <View style={s.flexible}>
        <SafeAreaView edges={["left", "right"]}>
          <View style={s.cabeceraProgreso}>
            {cabecera}
            {datos && (
              <Pestanas<VistaProgreso>
                compactas
                variante="pil"
                activa={vista}
                cambiar={(elegida) => {
                  if (elegida !== vista)
                    proteger(() => {
                      setEditando(false)
                      cambiarVista(elegida)
                    })
                }}
                opciones={[
                  { valor: "ejercicios", texto: "Ejercicios" },
                  { valor: "registro", texto: "Seguimiento" },
                  { valor: "visitas", texto: "Visitas y fotos", textoCorto: "Visitas" },
                ]}
              />
            )}
          </View>
        </SafeAreaView>
        {vista === "ejercicios" && datos ? (
          <SafeAreaView edges={["left", "right"]} style={s.flexible}>
            <KeyboardAvoidingView
              style={s.listaProgreso}
              behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
              {cuerpo}
            </KeyboardAvoidingView>
          </SafeAreaView>
        ) : (
          <PantallaDeFormulario sinTarjeta>
            {datos
              ? cuerpo
              : error === "" && (
                  <GrupoEsqueletos>
                    <Esqueleto alto={180} />
                    <Esqueleto alto={100} />
                  </GrupoEsqueletos>
                )}
          </PantallaDeFormulario>
        )}
      </View>
    )
  }
  if (destino === "sesiones" && datos)
    return (
      <SesionesDelCliente
        resultados={datos.resultados}
        molestias={datos.molestias}
        abrir={abrir}
        cabecera={cabecera}
      />
    )
  return (
    <View style={destino === "fotos" ? s.grupo : s.contenido}>
      {cabecera}
      {!datos ? (
        error === "" && (
          <GrupoEsqueletos>
            <Esqueleto alto={180} />
            <Esqueleto alto={100} />
          </GrupoEsqueletos>
        )
      ) : (
        <View style={s.contenido}>
          {destino === "fotos" && (
            <FotosEvolucion
              desdeResumen
              titulo={TITULOS.fotos}
              clienteId={clienteId}
              fotos={{ api: medios, puedeBorrar: () => true }}
              alRetirar={() => actualizarSolicitudes((n) => n + 1)}
            >
              <BotonPrincipal texto="Hacer fotos" sinMargen onPress={() => hacerFotos(true)} />
              {haciendoFotos && (
                <TomaDeProgreso
                  clienteId={clienteId}
                  persona={nombre}
                  api={medios}
                  cerrar={() => hacerFotos(false)}
                />
              )}
              <SolicitudesFotos
                clienteId={clienteId}
                api={medios}
                modo="entrenador"
                titulo="Solicitudes"
                compacta
                nuevoId={randomUUID}
                actualizacion={actualizacion}
              />
              <BotonEnlace
                texto="Abrir valoraciones"
                onPress={() =>
                  abrirDetalle({
                    pathname: "/entrenador/cliente/[id]/valoraciones",
                    params: { id: clienteId },
                  })
                }
              />
            </FotosEvolucion>
          )}
          {destino === "valoraciones" && (
            <ValoracionesProfesional
              clienteId={clienteId}
              api={valoraciones}
              medios={medios}
              nuevoId={randomUUID}
              alEditar={setEditando}
              iniciarInicial={inicial}
              consentimiento={seguimiento.consentimiento}
              correoFallido={props.correoFallido}
              acceso={() =>
                abrirDetalle({
                  pathname: "/cliente/[id]",
                  params: { id: clienteId, correoFallido: props.correoFallido ?? "0" },
                })
              }
              plan={() =>
                abrirDetalle({
                  pathname: "/entrenador/cliente/[id]/plan",
                  params: { id: clienteId },
                })
              }
              otro={() => router.replace("/cliente/nuevo")}
              fechaNacimiento={datos.ficha.fechaNacimiento}
            />
          )}
          {destino === "molestias" &&
            (datos.molestias.length === 0 ? (
              <Text style={s.tenue}>Sin molestias registradas.</Text>
            ) : (
              datos.molestias.map((molestia) => (
                <View
                  key={molestia.id}
                  style={[s.tarjeta, molestia.estado === "atendida" && s.atendida]}
                >
                  <View style={s.nivel}>
                    <View
                      style={[
                        s.intensidad,
                        {
                          width: `${molestia.intensidad * 10}%`,
                          backgroundColor:
                            molestia.intensidad >= 7
                              ? tema.error
                              : molestia.intensidad >= 4
                                ? tema.aviso
                                : tema.exito,
                        },
                      ]}
                    />
                  </View>
                  <Text style={s.texto}>{textoDeMolestia(molestia).titulo}</Text>
                  <Text style={s.tenue}>{textoDeMolestia(molestia).detalle}</Text>
                  <Text style={s.tenue}>
                    {fechaLegible(molestia.creadaEn.slice(0, 10))} ·{" "}
                    {molestia.estado === "abierta" ? "Abierta" : "Atendida"}
                  </Text>
                  {molestia.estado === "abierta" ? (
                    <BotonEnlace
                      texto="Responder"
                      etiquetaAccesible={`Responder: ${textoDeMolestia(molestia).titulo}`}
                      deshabilitado={error !== ""}
                      onPress={() => setRespondiendo(molestia)}
                    />
                  ) : (
                    <Text style={s.texto}>Tu respuesta: {molestia.respuesta}</Text>
                  )}
                  <BotonEnlace texto="Ver sesión" onPress={() => abrir(molestia.sesionId)} />
                </View>
              ))
            ))}
        </View>
      )}
      <DialogoResponder
        molestia={error === "" ? respondiendo : null}
        cerrar={() => setRespondiendo(null)}
        responder={responder}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    flexible: { flex: 1, minHeight: 0 },
    tituloProgreso: { ...tipo.tituloPantalla, fontSize: 26, lineHeight: 31, color: tema.texto },
    cabeceraProgreso: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 8, gap: 12 },
    listaProgreso: { flex: 1, minHeight: 0, paddingHorizontal: 18, paddingTop: 6 },
    pantallaLista: {
      flex: 1,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 24,
      width: "100%",
      maxWidth: 820,
      alignSelf: "center",
    },
    contenido: { gap: 24 },
    grupo: { gap: 12 },
    barra: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
    titulo: { ...tipo.tituloPantalla, color: tema.texto },
    texto: { ...tipo.cuerpo, color: tema.texto },
    tenue: tipo.secundario,
    nombre: { flex: 1 },
    persona: { fontFamily: tema.fuenteSemi, fontSize: 17, color: tema.texto },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: 16,
      gap: 12,
    },
    atendida: { backgroundColor: "transparent", borderWidth: 1, borderColor: tema.borde },
    nivel: { height: 4, backgroundColor: tema.superficieAlta, borderRadius: 2, overflow: "hidden" },
    intensidad: { height: 4 },
  }),
)
