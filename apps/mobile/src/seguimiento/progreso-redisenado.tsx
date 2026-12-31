import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { randomUUID } from "expo-crypto"
import { useFocusEffect } from "expo-router"
import { Platform, ScrollView, SectionList, StyleSheet, Text, View } from "react-native"
import { Cascada, Empuje, TandaInicial } from "../componentes/entradas"
import { useMovimientoReducido } from "../componentes/movimiento"
import { Pulsable } from "../componentes/pulsable"
import { useSubirPestana } from "../componentes/subir-pestana"
import { Modal } from "../componentes/modal"
import { SafeAreaView } from "react-native-safe-area-context"
import salida from "../../assets/salida.webp"
import { FotoPortada } from "../componentes/foto-portada"
import { Dialogo } from "../componentes/dialogo"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { crearEstilos } from "../tema"
import { faltaDe } from "../lib/errores"
import { ErrorDelServidor } from "../lib/http"
import { useDatosProgreso, type FuentesDeProgreso } from "./use-datos-progreso"
import {
  fechaLarga,
  filaDeMarca,
  posicionEnTarjeta,
  seccionesProgreso,
  textoObjetivo,
  type Detalle,
  type Fila,
  type RegistroBorrable,
  type Seccion,
} from "./secciones-progreso"
import { MarcasFuerza } from "./marcas-fuerza"
import { miles } from "./modelo"
import { DetalleHistorial } from "./detalle-historial"
import { FechasDeComposicion } from "./fechas-composicion"
import { DetalleSeriePublicada } from "./evolucion-valoraciones"
import { GaleriaFotos } from "./galeria-fotos"
import { CabeceraFotos, usePrivacidadFotos } from "./privacidad-fotos"
import { TomaDeProgreso } from "./toma-de-progreso"
import { FotosProgreso } from "./fotos-progreso"
import { FilaComparativa, TarjetaPeso } from "./tarjetas-progreso"
import { SolicitudesFotos } from "./solicitudes-fotos"
import { AnadirMedida, AnadirPrueba } from "./formularios"
import { ValoracionesCliente } from "./resumen-valoracion"

/** Qué detalle está abierto: una fila (se relee de los datos vivos) o una pantalla propia. */
type Abierto = { clave: string } | { especial: Detalle }

type Propiedades = FuentesDeProgreso & {
  /** Abre directamente las solicitudes de fotos o las valoraciones (enlace de una notificación). */
  abrir?: "fotos" | "valoraciones"
  /** Se avisa al abrir, para que la ruta olvide el parámetro y un enlace igual pueda repetirse. */
  alAbrir?: () => void
}

function Confirmacion({ texto }: { texto: string }): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.confirmacion}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.textoConfirmacion}>
        {texto}
      </Text>
    </View>
  )
}

export function ProgresoRedisenado(props: Propiedades): React.JSX.Element {
  return <ProgresoPorCuenta key={props.clienteId} {...props} />
}

function ProgresoPorCuenta({
  clienteId,
  seguimiento,
  valoraciones,
  medios,
  abrir,
  alAbrir,
}: Propiedades): React.JSX.Element {
  const s = useEstilos()
  const [capturando, capturar] = useState(false)
  const privacidad = usePrivacidadFotos(!!medios)
  const { ocultar } = privacidad
  // Una visita a otra pantalla también debe cubrir las fotos al volver a esta ruta.
  useFocusEffect(useCallback(() => ocultar, [ocultar]))
  const [anterior, compararAnterior] = useState(false)
  const [abierto, setAbierto] = useState<Abierto | null>(null)
  const [todas, verTodas] = useState(false)
  const abrirMarca = useCallback((clave: string) => setAbierto({ clave }), [])
  const [aBorrar, setABorrar] = useState<RegistroBorrable | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [errorBorrado, setErrorBorrado] = useState("")
  const [confirmacion, setConfirmacion] = useState<{ texto: string; id: number } | null>(null)
  const confirmar = (texto: string): void =>
    setConfirmacion((anterior) => ({ texto, id: (anterior?.id ?? 0) + 1 }))
  const consumido = useRef<string | undefined>(undefined)
  const lista = useRef<SectionList<Fila, Seccion>>(null)
  const reducido = useMovimientoReducido()
  useSubirPestana(() =>
    lista.current?.getScrollResponder()?.scrollTo({ y: 0, animated: !reducido }),
  )
  const [solicitudesMontadas, setSolicitudesMontadas] = useState(false)
  // Tras la primera carga, volver a la pantalla recarga en silencio: sin vaciar nada.
  const borrandoAhora = useRef(false)
  const atrasValoraciones = useRef<(() => boolean) | null>(null)
  const registrarAtras = useCallback((atras: (() => boolean) | null) => {
    atrasValoraciones.current = atras
  }, [])
  const alAbrirActual = useRef(alAbrir)
  alAbrirActual.current = alAbrir
  const cierreProtegido = useRef<((salir: () => void) => void) | null>(null)
  const registrarCierre = useCallback((proteger: ((salir: () => void) => void) | null) => {
    cierreProtegido.current = proteger
  }, [])
  const [formulario, setFormulario] = useState<"medida" | "prueba" | null>(null)
  const cerrarPrivados = useCallback(() => {
    setAbierto(null)
    verTodas(false)
    setSolicitudesMontadas(false)
    capturar(false)
    ocultar()
    setFormulario(null)
    setABorrar(null)
    setErrorBorrado("")
    setConfirmacion(null)
    compararAnterior(false)
  }, [ocultar])
  const {
    datos,
    setDatos,
    proxima,
    evolucion,
    fotos,
    setFotos,
    solicitudes,
    error,
    reintentable,
    erroresAdicionales,
    cargasAdicionales,
    recargar,
    lunes,
    escribir,
  } = useDatosProgreso({ clienteId, seguimiento, medios, valoraciones }, cerrarPrivados)

  const hayFotos = !!medios && fotos.some((f) => f.estado !== "pendiente")
  const secciones = useMemo(
    () => seccionesProgreso({ datos, clienteId, evolucion, lunes, anterior, hayFotos }),
    [datos, clienteId, evolucion, lunes, anterior, hayFotos],
  )

  const marcas = secciones.find((seccion) => seccion.marcas)?.marcas
  const viendoMarcas = todas && !!marcas
  const pendientes = solicitudes.filter(
    (solicitud) =>
      solicitud.estado !== "revisada" &&
      solicitud.vistas.some(
        (vista) =>
          !solicitud.medios.some((foto) => foto.vista === vista && foto.estado === "disponible"),
      ),
  )
  const fotosQueFaltan = pendientes.reduce(
    (total, solicitud) =>
      total +
      solicitud.vistas.filter(
        (vista) =>
          !solicitud.medios.some((foto) => foto.vista === vista && foto.estado === "disponible"),
      ).length,
    0,
  )
  const fechaLimite = pendientes
    .flatMap((solicitud) => (solicitud.fechaLimite === null ? [] : [solicitud.fechaLimite]))
    .sort()[0]
  const textoPendientes =
    fotosQueFaltan > 0
      ? `${fotosQueFaltan} ${fotosQueFaltan === 1 ? "foto" : "fotos"}${fechaLimite ? ` · antes del ${fechaLarga(fechaLimite)}` : ""}`
      : ""
  // El detalle se relee de los datos vivos: si se renuevan o se borra su último registro, se actualiza.
  const detalle = useMemo(() => {
    if (!abierto) return null
    if ("especial" in abierto) return abierto.especial
    for (const seccion of secciones) {
      const fila = seccion.data.find((f) => f.clave === abierto.clave)
      if (fila) return fila.detalle?.() ?? null
      const marca = seccion.marcas?.find((e) => `fuerza-${e.ejercicioId}` === abierto.clave)
      if (marca) return filaDeMarca(marca).detalle?.() ?? null
    }
    return null
  }, [abierto, secciones])
  useEffect(() => {
    if (todas && !marcas) verTodas(false)
    if (abierto && "clave" in abierto && !detalle) setAbierto(null)
  }, [abierto, detalle, marcas, todas])
  const objetivo = datos?.configuracion.indicadores.includes("peso")
    ? datos.configuracion.objetivoPeso
    : null
  const pautaProxima = proxima && !proxima.cumplidaPorId ? proxima.pauta : null
  const cuandoProxima = pautaProxima
    ? pautaProxima.fecha
      ? fechaLarga(pautaProxima.fecha)
      : `Cada ${pautaProxima.intervaloSemanas === 1 ? "semana" : `${pautaProxima.intervaloSemanas} semanas`}`
    : ""
  const abrirValoraciones = (): void =>
    setAbierto({ especial: { titulo: "Valoraciones", valoraciones: true } })
  const cerrarSolicitudes = (): void => {
    cierreProtegido.current?.(() => {
      setSolicitudesMontadas(false)
      recargar()
    })
  }
  // El botón atrás de Android sube un nivel: dentro de una valoración vuelve a su lista.
  const atras = (): void => {
    if (atrasValoraciones.current?.()) return
    setAbierto(null)
  }
  const quitarRegistro = (registro: RegistroBorrable): void =>
    setDatos((actual) =>
      actual === null
        ? actual
        : registro.tipo === "medida"
          ? {
              ...actual,
              medidas: {
                ...actual.medidas,
                medidas: actual.medidas.medidas.filter((m) => m.id !== registro.id),
              },
            }
          : { ...actual, pruebas: actual.pruebas.filter((prueba) => prueba.id !== registro.id) },
    )
  const iniciarBorrado = useCallback((registro: RegistroBorrable) => {
    setErrorBorrado("")
    setABorrar(registro)
  }, [])
  const borrarRegistro = async (): Promise<void> => {
    const registro = aBorrar
    if (!registro || borrandoAhora.current) return
    borrandoAhora.current = true
    setBorrando(true)
    setErrorBorrado("")
    try {
      await escribir(
        async () => {
          try {
            if (registro.tipo === "medida") await seguimiento.borrarMedida(clienteId, registro.id)
            else await seguimiento.borrarPrueba(clienteId, registro.id)
          } catch (causa) {
            // 404: ya no existe (otro dispositivo o una respuesta perdida). El resultado es el buscado.
            if (!(causa instanceof ErrorDelServidor && causa.codigo === 404)) throw causa
          }
        },
        () => {
          quitarRegistro(registro)
          setABorrar(null)
          confirmar("Registro eliminado.")
          recargar()
        },
      )
    } catch (causa) {
      setErrorBorrado(faltaDe(causa, "No se pudo eliminar el registro.").texto)
    } finally {
      borrandoAhora.current = false
      setBorrando(false)
    }
  }

  useEffect(() => {
    if (!abrir) {
      consumido.current = undefined
      return
    }
    if (!reintentable || consumido.current === abrir) return
    if (abrir === "fotos" && medios) setSolicitudesMontadas(true)
    else if (abrir === "valoraciones" && valoraciones)
      setAbierto({ especial: { titulo: "Valoraciones", valoraciones: true } })
    else return
    consumido.current = abrir
    alAbrirActual.current?.()
  }, [abrir, medios, valoraciones, reintentable])
  useEffect(() => {
    if (confirmacion === null) return
    const plazo = setTimeout(() => setConfirmacion(null), 5000)
    return () => clearTimeout(plazo)
  }, [confirmacion])

  const primeraFoto = !!medios && !fotos.some((f) => f.estado !== "pendiente")
  const botonDeFoto = (
    <BotonSecundario
      texto="Añadir fotos"
      etiquetaAccesible="Añadir fotos de progreso"
      sinMargen
      onPress={() => capturar(true)}
    />
  )
  const hayCabecera =
    primeraFoto ||
    Boolean(objetivo) ||
    pautaProxima !== null ||
    pendientes.length > 0 ||
    solicitudesMontadas
  const ventanaDetalle = detalle && (
    <Modal
      visible
      animationType="none"
      onRequestClose={atras}
      {...(Platform.OS === "web" ? { "aria-label": detalle.titulo } : {})}
    >
      <SafeAreaView style={s.pantalla}>
        <Empuje style={s.flexible}>
          {detalle.fotos && medios ? (
            <GaleriaFotos
              fotos={fotos}
              clienteId={clienteId}
              api={medios}
              volver={() => setAbierto(null)}
              retirada={(foto) =>
                setFotos((anteriores) =>
                  anteriores.map((anterior) => (anterior.id === foto.id ? foto : anterior)),
                )
              }
              {...privacidad}
            />
          ) : detalle.historial ? (
            <DetalleHistorial
              key={abierto && "clave" in abierto ? abierto.clave : detalle.titulo}
              detalle={detalle}
              historial={detalle.historial}
              desdeMarcas={viendoMarcas}
              registrarAtras={registrarAtras}
              volver={() => setAbierto(null)}
              borrar={iniciarBorrado}
              confirmacion={confirmacion && <Confirmacion texto={confirmacion.texto} />}
            />
          ) : (
            <ScrollView contentContainerStyle={s.lista}>
              <Pulsable
                accessibilityLabel="Volver a progreso"
                onPress={() => setAbierto(null)}
                style={s.fila}
              >
                <Text style={s.nombre}>Volver</Text>
              </Pulsable>
              {confirmacion && <Confirmacion texto={confirmacion.texto} />}
              <Text accessibilityRole="header" style={s.titulo}>
                {detalle.titulo}
              </Text>
              {detalle.serie && evolucion && (
                <DetalleSeriePublicada
                  key={detalle.serie.clave}
                  serie={detalle.serie}
                  series={evolucion.series}
                />
              )}
              {detalle.valoraciones && valoraciones && (
                <ValoracionesCliente
                  clienteId={clienteId}
                  api={valoraciones}
                  registrarAtras={registrarAtras}
                />
              )}
            </ScrollView>
          )}
        </Empuje>
        <Dialogo
          visible={aBorrar !== null}
          titulo="¿Eliminar este registro?"
          texto={`${aBorrar?.resumen ?? ""}. Dejará de verlo también tu equipo. Si solo te equivocaste, elimínalo y añade el correcto. No se puede deshacer.`}
          confirmar={borrando ? "Eliminando…" : "Eliminar"}
          cancelar="Cancelar"
          peligro
          ocupado={borrando}
          alCancelar={() => setABorrar(null)}
          alConfirmar={() => void borrarRegistro()}
        >
          {errorBorrado !== "" && <AvisoDeError mensaje={errorBorrado} />}
        </Dialogo>
      </SafeAreaView>
    </Modal>
  )
  return (
    <View style={s.pantalla}>
      {(error !== "" || erroresAdicionales.length > 0) && (
        <View style={s.aviso}>
          {!!error && <AvisoDeError mensaje={error} />}
          {erroresAdicionales.map((e) => (
            <AvisoDeError key={e} mensaje={e} />
          ))}
          {reintentable && <BotonSecundario texto="Reintentar" onPress={recargar} />}
        </View>
      )}
      {!detalle && confirmacion && <Confirmacion texto={confirmacion.texto} />}
      {!datos && !error && (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Cargando progreso"
          accessibilityState={{ busy: true }}
          style={s.esqueleto}
        >
          <GrupoEsqueletos>
            <Esqueleto alto={168} radio={20} />
            <Esqueleto ancho={120} alto={20} estilo={s.esqueletoTitulo} />
            <Esqueleto alto={76} radio={20} />
            <Esqueleto alto={76} radio={20} />
            <Esqueleto alto={76} radio={20} />
          </GrupoEsqueletos>
        </View>
      )}
      {datos && (
        <TandaInicial>
          <SectionList
            ref={lista}
            sections={secciones}
            initialNumToRender={30}
            keyExtractor={(fila) => fila.clave}
            contentContainerStyle={s.listaPrincipal}
            ListHeaderComponent={
              hayCabecera ? (
                <View>
                  {objetivo && (
                    <View
                      accessible
                      accessibilityLabel={`Objetivo de peso: ${textoObjetivo(objetivo)}`}
                      style={s.fila}
                    >
                      <Text style={s.etiquetaDato}>Objetivo de peso</Text>
                      <Text style={s.nombre}>{textoObjetivo(objetivo)}</Text>
                    </View>
                  )}
                  {pautaProxima &&
                    (valoraciones ? (
                      <Pulsable
                        accessibilityLabel={`Próxima revisión: ${cuandoProxima}. Ver valoraciones`}
                        onPress={abrirValoraciones}
                        style={s.fila}
                      >
                        <Text style={s.etiquetaDato}>Próxima revisión</Text>
                        <Text style={s.nombre}>{cuandoProxima}</Text>
                      </Pulsable>
                    ) : (
                      <View
                        accessible
                        accessibilityLabel={`Próxima revisión: ${cuandoProxima}`}
                        style={s.fila}
                      >
                        <Text style={s.etiquetaDato}>Próxima revisión</Text>
                        <Text style={s.nombre}>{cuandoProxima}</Text>
                      </View>
                    ))}
                  {(pendientes.length > 0 || solicitudesMontadas) && (
                    <Pulsable
                      accessibilityLabel={
                        Platform.OS === "web"
                          ? undefined
                          : textoPendientes
                            ? `Fotos pendientes: ${textoPendientes.replace(" · ", ", ")}`
                            : "Fotos pendientes"
                      }
                      onPress={() => {
                        setSolicitudesMontadas(true)
                      }}
                      style={s.fila}
                    >
                      <Text style={s.nombre}>Fotos pendientes</Text>
                      {textoPendientes !== "" && <Text style={s.texto}>{textoPendientes}</Text>}
                    </Pulsable>
                  )}
                  {primeraFoto && botonDeFoto}
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              erroresAdicionales.length === 0 &&
              cargasAdicionales === 0 &&
              pendientes.length === 0 ? (
                <View style={s.inicio}>
                  <FotoPortada fuente={salida} />
                  <View style={s.mensajeInicial}>
                    <Text style={s.primera} accessibilityRole="header">
                      Tu punto de partida
                    </Text>
                    <Text style={s.instruccion}>
                      Tu entrenador registrará tu punto de partida en la primera valoración
                    </Text>
                  </View>
                </View>
              ) : undefined
            }
            ListFooterComponent={
              <View style={s.aviso}>
                {!secciones.some((seccion) => seccion.titulo === "Medidas") &&
                  (datos.configuracion.indicadores.includes("peso") ||
                    datos.configuracion.indicadores.includes("cintura")) && (
                    <BotonSecundario
                      texto="Añadir medida"
                      onPress={() => setFormulario("medida")}
                    />
                  )}
                {datos.configuracion.indicadores.includes("pruebas") &&
                  datos.configuracion.pruebasPrescritas.length > 0 && (
                    <BotonSecundario
                      texto="Añadir prueba"
                      onPress={() => setFormulario("prueba")}
                    />
                  )}
                {valoraciones && (
                  <BotonSecundario texto="Ver valoraciones" onPress={abrirValoraciones} />
                )}
              </View>
            }
            renderSectionHeader={({ section }) =>
              section.fechas ? (
                <FechasDeComposicion
                  fechas={section.fechas}
                  anterior={anterior}
                  cambiar={compararAnterior}
                />
              ) : section.titulo ? (
                <View style={s.encabezadoSeccion}>
                  <Text accessibilityRole="header" style={s.titulo}>
                    {section.titulo}
                  </Text>
                  {section.marcas && section.marcas.length > section.data.length && (
                    <Pulsable
                      style={s.anadir}
                      onPress={() => verTodas(true)}
                      accessibilityLabel={`Ver todos (${miles(section.marcas.length)}) · Ejercicios de fuerza`}
                    >
                      <Text style={s.textoAnadir}>Ver todos ({miles(section.marcas.length)})</Text>
                    </Pulsable>
                  )}
                  {section.marcas && <Text style={s.leyenda}>Primera marca → Mejor marca</Text>}
                  {section.titulo === "Medidas" &&
                    (datos.configuracion.indicadores.includes("peso") ||
                      datos.configuracion.indicadores.includes("cintura")) && (
                      <Pulsable
                        accessibilityLabel="Añadir medida"
                        onPress={() => setFormulario("medida")}
                        style={s.anadir}
                      >
                        <Text style={s.textoAnadir}>Añadir</Text>
                      </Pulsable>
                    )}
                </View>
              ) : null
            }
            renderItem={({ item, index, section }) => (
              <Cascada orden={2 * secciones.indexOf(section) + index}>
                {item.fotosCompactas && medios ? (
                  <View style={s.espacioIntro}>
                    <CabeceraFotos titulo="Tus fotos" {...privacidad} />
                    {privacidad.ocultas ? (
                      botonDeFoto
                    ) : fotos.some((foto) => foto.estado === "disponible") ? (
                      <FotosProgreso
                        fotos={fotos}
                        acceso={medios.acceso}
                        enPausa={viendoMarcas || !!detalle || capturando || solicitudesMontadas}
                        anadir={() => capturar(true)}
                        abrirGaleria={() =>
                          setAbierto({ especial: { titulo: "Fotos", fotos: true } })
                        }
                      />
                    ) : (
                      <>
                        {botonDeFoto}
                        <BotonSecundario
                          texto="Ver galería"
                          etiquetaAccesible="Ver galería de fotos"
                          onPress={() => setAbierto({ especial: { titulo: "Fotos", fotos: true } })}
                        />
                      </>
                    )}
                  </View>
                ) : item.pesoDestacado && item.comparativa ? (
                  <View style={s.espacioIntro}>
                    <TarjetaPeso
                      etiqueta={item.comparativa.nombre}
                      inicial={item.comparativa.inicial}
                      actual={item.comparativa.actual}
                      unidad={item.comparativa.unidad}
                      sentido={item.comparativa.sentido}
                      descripcion={item.comparativa.descripcion}
                      alPulsar={item.detalle ? () => setAbierto({ clave: item.clave }) : undefined}
                    />
                  </View>
                ) : item.comparativa ? (
                  <FilaComparativa
                    fila={{
                      ...item.comparativa,
                      alPulsar: item.detalle ? () => setAbierto({ clave: item.clave }) : undefined,
                    }}
                    posicion={posicionEnTarjeta(section.data, index)}
                  />
                ) : item.detalle ? (
                  <Pulsable
                    accessibilityLabel={`${item.nombre}, ${item.texto}`}
                    onPress={() => setAbierto({ clave: item.clave })}
                    style={s.fila}
                  >
                    <Text style={s.nombre}>{item.nombre}</Text>
                    <Text style={s.texto}>{item.texto}</Text>
                  </Pulsable>
                ) : (
                  <View style={s.fila}>
                    <Text style={s.nombre}>{item.nombre}</Text>
                    <Text style={s.texto}>{item.texto}</Text>
                  </View>
                )}
              </Cascada>
            )}
          />
        </TandaInicial>
      )}
      {viendoMarcas ? (
        <MarcasFuerza marcas={marcas} abrir={abrirMarca} volver={() => verTodas(false)}>
          {ventanaDetalle}
        </MarcasFuerza>
      ) : (
        ventanaDetalle
      )}
      {capturando && medios && (
        <TomaDeProgreso
          clienteId={clienteId}
          api={medios}
          alGuardar={(foto) =>
            setFotos((antes) => [...antes.filter((f) => f.id !== foto.id), foto])
          }
          releer={recargar}
          cerrar={() => capturar(false)}
        />
      )}
      {solicitudesMontadas && medios && (
        <Modal
          visible
          animationType="none"
          onRequestClose={cerrarSolicitudes}
          {...(Platform.OS === "web" ? { "aria-label": "Solicitudes de fotos" } : {})}
        >
          <SafeAreaView style={s.pantalla}>
            <Empuje style={s.flexible}>
              <ScrollView contentContainerStyle={s.lista}>
                <Pulsable
                  accessibilityLabel="Volver a progreso"
                  onPress={cerrarSolicitudes}
                  style={s.fila}
                >
                  <Text style={s.nombre}>Volver</Text>
                </Pulsable>
                <SolicitudesFotos
                  clienteId={clienteId}
                  api={medios}
                  modo="cliente"
                  nuevoId={randomUUID}
                  registrarCierre={registrarCierre}
                />
              </ScrollView>
            </Empuje>
          </SafeAreaView>
        </Modal>
      )}
      {datos && (
        <>
          <AnadirMedida
            visible={formulario === "medida"}
            indicadores={datos?.configuracion.indicadores}
            cerrar={() => setFormulario(null)}
            registrar={(medida) =>
              escribir(
                () => seguimiento.registrarMedida(clienteId, medida),
                (nueva) => {
                  if (nueva)
                    setDatos((actual) =>
                      actual === null
                        ? actual
                        : {
                            ...actual,
                            medidas: {
                              ...actual.medidas,
                              medidas: [
                                ...actual.medidas.medidas.filter((m) => m.id !== nueva.id),
                                nueva,
                              ],
                            },
                          },
                    )
                  confirmar("Medida guardada.")
                  recargar()
                },
              )
            }
          />
          <AnadirPrueba
            visible={formulario === "prueba"}
            cerrar={() => setFormulario(null)}
            pruebas={datos?.configuracion.pruebasPrescritas ?? []}
            registrar={(prueba) =>
              escribir(
                () => seguimiento.registrarPrueba(clienteId, prueba),
                (nueva) => {
                  if (nueva)
                    setDatos((actual) =>
                      actual === null
                        ? actual
                        : {
                            ...actual,
                            pruebas: [...actual.pruebas.filter((p) => p.id !== nueva.id), nueva],
                          },
                    )
                  confirmar("Prueba guardada.")
                  recargar()
                },
              )
            }
          />
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: tema.fondo },
    flexible: { flex: 1 },
    lista: { width: "100%", maxWidth: 680, alignSelf: "center", gap: 12, padding: 20 },
    listaPrincipal: { width: "100%", maxWidth: 700, alignSelf: "center", padding: 20 },
    espacioIntro: { marginBottom: 24 },
    leyenda: { ...tipo.secundario, color: tema.textoTenue, width: "100%", marginTop: 3 },
    encabezadoSeccion: {
      flexWrap: "wrap",
      columnGap: 8,
      marginTop: 24,
      marginBottom: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    anadir: { minHeight: 44, justifyContent: "center" },
    textoAnadir: { ...tipo.secundario, color: tema.acento, fontFamily: tema.fuenteBoton },
    inicio: {
      minHeight: 255,
      justifyContent: "flex-end",
      borderRadius: 20,
      overflow: "hidden",
      backgroundColor: "#101113",
      marginTop: 16,
    },
    mensajeInicial: { padding: 20, gap: 8, backgroundColor: "rgba(0,0,0,0.42)" },
    primera: { ...tipo.tituloPantalla, color: "#fff" },
    instruccion: { ...tipo.cuerpo, color: "#fff" },
    aviso: { gap: 8, paddingVertical: 20 },
    esqueleto: { gap: 12, padding: 20 },
    esqueletoTitulo: { marginTop: 12 },
    confirmacion: {
      marginHorizontal: 20,
      marginTop: 8,
      padding: 12,
      borderRadius: 14,
      backgroundColor: tema.exitoFila,
      borderWidth: 1,
      borderColor: tema.exitoBorde,
    },
    textoConfirmacion: { ...tipo.cuerpo, color: tema.exito },
    etiquetaDato: { ...tipo.micro, color: tema.textoTenue },
    titulo: { ...tipo.titulo, color: tema.texto },
    fila: {
      minHeight: 52,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: tema.borde,
    },
    nombre: { ...tipo.fila, color: tema.texto },
    texto: { ...tipo.cuerpo, color: tema.textoSecundario },
  }),
)
