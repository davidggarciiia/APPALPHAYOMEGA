import { useEffect, useMemo, useState } from "react"
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageURISource,
} from "react-native"
import type { EnlaceTemporal, MedioFoto } from "@alpha-omega/shared"

import { fechaCorta } from "../entrenamiento/plan/modelo"
import { Chips, Dialogo } from "../entrenamiento/sesion/controles"
import { crearEstilos, useTema } from "../tema"
import type { ApiMedios } from "./medios-api"
import { agrupar, AVANCE, parejaInicial, VISTAS, VISTAS_ESTANDAR, type Grupo } from "./poses"
import { ParDeFotos } from "./superposicion-fotos"
import { Pulsable } from "../componentes/pulsable"
import { Hoja } from "../componentes/hoja"
import { Icono } from "../componentes/iconos"

type Api = Pick<ApiMedios, "acceso" | "borrar">
type Hueco = "primera" | "segunda"
const HUECOS: Hueco[] = ["primera", "segunda"]
/** Foto elegida a mano, con su nombre por si deja de llegar en la lista. */
type Eleccion = { id: string; etiqueta: string }
/** `fallo` se queda hasta que el servidor confirma la retirada. */
type Retiro = { enCurso: boolean; fallo: boolean }

const NOTA_ALMACEN = "El borrado del almacén aún no ha terminado."
/** «24 sep 2026»: entre fotos pasan meses, así que el año cuenta. */
const fecha = (dia: string): string => `${fechaCorta(dia)} ${dia.slice(0, 4)}`
const retirada = (foto: MedioFoto): boolean =>
  foto.estado === "eliminado" || foto.estado === "eliminando"
/** Con el reloj del móvil, que puede ir adelantado: solo sirve para renovar antes. */
const caducado = (lectura: EnlaceTemporal): boolean => Date.parse(lectura.caducaEn) <= Date.now()

/** «a», «a ni b», «a, b ni c». */
const enumerar = (nombres: string[]): string =>
  nombres.length < 2
    ? nombres.join("")
    : `${nombres.slice(0, -1).join(", ")} ni ${nombres[nombres.length - 1]}`

/** Nombre completo de una foto en todas sus etiquetas: «Frente, 24 sep 2026». */
const etiquetaDe = (grupo: Grupo, foto: MedioFoto): string =>
  `${grupo.nombre}, ${grupo.rotulos.get(foto.id)!.accesible}`

/** Las dos del mismo día: se explica, con quién subió cada una. */
function textoMismoDia(primera: MedioFoto, segunda: MedioFoto): string {
  const dia = `Las dos fotos son del mismo día (${fecha(primera.fechaToma)})`
  return primera.autor.nombre === segunda.autor.nombre
    ? `${dia} y las subió ${primera.autor.nombre}.`
    : `${dia}: una la subió ${primera.autor.nombre} y la otra, ${segunda.autor.nombre}.`
}

function textoPerdidas(etiquetas: string[], hayOtraFecha: boolean): string {
  const lista = etiquetas.join(" y ")
  const frase =
    etiquetas.length === 1
      ? `La foto elegida (${lista}) ha dejado de estar en la lista.`
      : `Las fotos elegidas (${lista}) han dejado de estar en la lista.`
  return hayOtraFecha ? `${frase} Se vuelve a comparar la más antigua con la más reciente.` : frase
}

/**
 * Comparación de fotos de evolución: dos fechas de la misma vista. Nunca rellena
 * un hueco con otra vista ni con otra fecha; lo que falta se dice con texto.
 * Los enlaces de lectura solo viven en memoria mientras se muestra la foto.
 * `api` debe ser estable entre renderizados (como el de `useMedios`).
 */
export function ComparadorFotos({
  fotos,
  api,
  puedeBorrar,
  alConfirmarBorrado,
  desdeResumen = false,
  compacto = false,
}: {
  desdeResumen?: boolean
  compacto?: boolean
  fotos: MedioFoto[]
  api: Api
  puedeBorrar: (foto: MedioFoto) => boolean
  alConfirmarBorrado?: (foto: MedioFoto) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [confirmadas, setConfirmadas] = useState<Record<string, MedioFoto>>({})
  const [retiros, setRetiros] = useState<Record<string, Retiro>>({})
  const [aBorrar, setABorrar] = useState<{ foto: MedioFoto; etiqueta: string } | null>(null)
  /** Elecciones que dejaron de llegar en la lista, para avisar en su vista. */
  const [perdidas, setPerdidas] = useState<{ clave: string; etiquetas: string[] } | null>(null)
  const [comparar, setComparar] = useState(false)
  const [detalles, mostrarDetalles] = useState(false)
  const [errores, setErrores] = useState<ReadonlySet<string>>(new Set())

  const grupos = useMemo(
    () =>
      agrupar(
        fotos.map((f) => {
          const confirmada = confirmadas[f.id]
          return confirmada && AVANCE[confirmada.estado] > AVANCE[f.estado] ? confirmada : f
        }),
      ),
    [fotos, confirmadas],
  )

  // Solo se toma en cuenta al abrir desde la tarjeta. Una foto retirada después conserva su hueco.
  const inicial = useMemo(
    () => (desdeResumen ? parejaInicial(grupos) : null),
    [desdeResumen, grupos],
  )
  const [vista, setVista] = useState<string | null>(inicial?.grupo.clave ?? null)
  const [elegidas, setElegidas] = useState<Record<string, Partial<Record<Hueco, Eleccion>>>>(() => {
    if (!inicial) return {}
    const { grupo, primera, ultima } = inicial
    const elegir = (f: MedioFoto) => ({ id: f.id, etiqueta: etiquetaDe(grupo, f) })
    return {
      [grupo.clave]: { primera: elegir(primera), segunda: ultima ? elegir(ultima) : undefined },
    }
  })
  if (grupos.length === 0) {
    return <Text style={s.explicacion}>Aún no hay fotos para comparar.</Text>
  }

  const claveVista = vista ?? grupos[0]!.clave
  const grupo = grupos.find((g) => g.clave === claveVista)
  const buscar = (medioId: string | undefined): MedioFoto | undefined =>
    medioId === undefined ? undefined : grupo?.fotos.find((f) => f.id === medioId)
  const eleccion = (grupo && elegidas[grupo.clave]) ?? {}
  const desaparecidas = HUECOS.flatMap((hueco) => {
    const elegida = eleccion[hueco]
    return elegida && !buscar(elegida.id) ? [elegida.etiqueta] : []
  })
  if (grupo && desaparecidas.length > 0) {
    // Una foto elegida a mano ya no llega: no se pasa en silencio a otra
    // fecha. Se olvida la elección de la vista y se avisa. Es un ajuste durante
    // el render (patrón de React): se repite el render antes de pintar.
    const clave = grupo.clave
    setElegidas((antes) => {
      const resto = { ...antes }
      delete resto[clave]
      return resto
    })
    setPerdidas({ clave, etiquetas: desaparecidas })
  }
  const vigente = desaparecidas.length > 0 ? {} : eleccion
  const primeraElegida = buscar(vigente.primera?.id)
  const segundaElegida = buscar(vigente.segunda?.id)
  // Por defecto, la más antigua y la más reciente; nunca la que ya ocupa el otro hueco.
  const primera = grupo && (primeraElegida ?? grupo.fotos.find((f) => f !== segundaElegida))
  const segunda =
    grupo && grupo.fotos.length > 1
      ? (segundaElegida ?? [...grupo.fotos].reverse().find((f) => f !== primera))
      : undefined
  const aviso =
    grupo && perdidas?.clave === grupo.clave
      ? textoPerdidas(perdidas.etiquetas, grupo.fotos.length > 1)
      : null
  const sinFotos = VISTAS_ESTANDAR.filter((v) => !grupos.some((g) => g.clave === v)).map((v) =>
    VISTAS[v].toLowerCase(),
  )

  const elegir = (hueco: Hueco, medioId: string): void => {
    const elegida = buscar(medioId)
    if (!grupo || !elegida) return
    const clave = grupo.clave
    const nueva: Eleccion = { id: medioId, etiqueta: etiquetaDe(grupo, elegida) }
    setElegidas((antes) => ({ ...antes, [clave]: { ...antes[clave], [hueco]: nueva } }))
    setPerdidas(null)
  }

  const retirar = (foto: MedioFoto): void => {
    if (retiros[foto.id]?.enCurso) return
    setRetiros((antes) => ({
      ...antes,
      [foto.id]: { enCurso: true, fallo: antes[foto.id]?.fallo ?? false },
    }))
    api.borrar(foto.id).then(
      (medio) => {
        // Solo cambia lo que el servidor confirma, no lo que se pidió.
        setConfirmadas((antes) => ({ ...antes, [medio.id]: medio }))
        alConfirmarBorrado?.(medio)
        setRetiros((antes) => {
          const resto = { ...antes }
          delete resto[foto.id]
          return resto
        })
      },
      () => setRetiros((antes) => ({ ...antes, [foto.id]: { enCurso: false, fallo: true } })),
    )
  }

  const disponible = (f: MedioFoto | undefined) =>
    f?.estado === "disponible" && !retiros[f.id] && !errores.has(f.id)
  const sePuedeComparar = disponible(primera) && disponible(segunda)
  // Los atajos escogen días distintos, aunque haya varios intentos en la misma fecha.
  const validas = grupo?.fotos.filter(disponible) ?? []
  const ultima = validas.at(-1)
  const anterior = ultima && [...validas].reverse().find((f) => f.fechaToma < ultima.fechaToma)
  const dias =
    primera && segunda
      ? Math.abs(Date.parse(segunda.fechaToma) - Date.parse(primera.fechaToma)) / 86400000
      : 0
  const compararConUltima = (foto: MedioFoto) => {
    if (!grupo || !ultima || foto.fechaToma === ultima.fechaToma) return
    const opcion = (f: MedioFoto) => ({ id: f.id, etiqueta: etiquetaDe(grupo, f) })
    setElegidas((antes) => ({
      ...antes,
      [grupo.clave]: { primera: opcion(foto), segunda: opcion(ultima) },
    }))
    setPerdidas(null)
  }
  const superponer = comparar && sePuedeComparar
  const panel = (hueco: Hueco, g: Grupo, foto: MedioFoto, otra?: MedioFoto): React.JSX.Element => (
    <PanelFoto
      key={hueco}
      hueco={hueco}
      grupo={g}
      foto={foto}
      otra={desdeResumen && g.fotos.length === 2 ? undefined : otra}
      superponer={superponer}
      compacto={compacto}
      alCambiarError={(fallo) => {
        if (fallo) setComparar(false)
        setErrores((antes) => {
          if (antes.has(foto.id) === fallo) return antes
          const siguiente = new Set(antes)
          if (fallo) siguiente.add(foto.id)
          else siguiente.delete(foto.id)
          return siguiente
        })
      }}
      elegir={(medioId) => elegir(hueco, medioId)}
      api={api}
      borrable={puedeBorrar(foto)}
      retiro={retiros[foto.id] ?? null}
      pedirBorrado={(etiqueta) => setABorrar({ foto, etiqueta })}
      reintentarBorrado={() => retirar(foto)}
    />
  )

  return (
    <View style={s.comparador}>
      <Chips
        etiqueta="Vista"
        opciones={grupos.map((g) => ({ valor: g.clave, texto: g.nombre }))}
        elegidas={grupo ? [grupo.clave] : []}
        cambiar={([clave]) => {
          if (!clave) return
          setVista(clave)
          mostrarDetalles(false)
          setComparar(false)
          setPerdidas(null)
        }}
      />

      {aviso && (
        <Text style={s.aviso} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {aviso}
        </Text>
      )}

      {!grupo && (
        <Text style={s.explicacion} accessibilityLiveRegion="polite">
          Ya no hay fotos de esa vista. Elige otra de la lista.
        </Text>
      )}

      {grupo && primera && !segunda && (
        <Text style={s.explicacion} accessibilityLiveRegion="polite">
          {`Solo hay una foto de ${grupo.enFrase} (${fecha(primera.fechaToma)}). Para comparar hace falta otra de la misma vista con otra fecha.`}
        </Text>
      )}

      {primera && segunda && primera.fechaToma === segunda.fechaToma && (
        <Text style={s.explicacion} accessibilityLiveRegion="polite">
          {textoMismoDia(primera, segunda)}
        </Text>
      )}

      {sePuedeComparar && (
        <View style={s.modos}>
          {(["En paralelo", "Superponer"] as const).map((titulo, i) => {
            const seleccionado = superponer === (i === 1)
            return (
              <Pulsable
                key={titulo}
                accessibilityState={{ selected: seleccionado }}
                onPress={() => setComparar(i === 1)}
                style={[s.modo, seleccionado && s.activo]}
              >
                <Text style={[s.textoModo, seleccionado && s.marcado]}>{titulo}</Text>
              </Pulsable>
            )
          })}
        </View>
      )}
      {grupo && primera && (
        <ParDeFotos
          superponer={superponer}
          fechas={[
            grupo.rotulos.get(primera.id)!.texto,
            segunda ? grupo.rotulos.get(segunda.id)!.texto : "",
          ]}
          primera={panel("primera", grupo, primera, segunda)}
          segunda={segunda && panel("segunda", grupo, segunda, primera)}
        />
      )}

      {sePuedeComparar && dias > 0 && (
        <Text style={s.intervalo} accessibilityLiveRegion="polite">
          {dias === 1 ? "1 día entre fotos" : `${dias} días entre fotos`}
        </Text>
      )}
      {anterior && ultima && anterior.id !== validas[0]?.id && (
        <View style={s.atajos}>
          {[
            { texto: "Desde el inicio", foto: validas[0]! },
            { texto: "Dos últimas fechas", foto: anterior },
          ].map(({ texto, foto }) => {
            const seleccionada = foto.id === primera?.id && ultima.id === segunda?.id
            return (
              <Pulsable
                key={texto}
                onPress={() => compararConUltima(foto)}
                accessibilityState={{ selected: seleccionada }}
                style={[s.atajo, seleccionada && s.atajoActivo]}
              >
                <Text style={s.textoAtajo}>{texto}</Text>
              </Pulsable>
            )
          })}
        </View>
      )}
      {sinFotos.length > 0 && (
        <Text style={s.explicacion}>{`Sin fotos de ${enumerar(sinFotos)}.`}</Text>
      )}

      {compacto && primera && grupo && (
        <View style={s.detalles}>
          <Pulsable
            style={s.verDetalles}
            onPress={() => mostrarDetalles(!detalles)}
            accessibilityState={{ expanded: detalles }}
          >
            <Text style={s.textoDetalle}>
              {detalles ? "Ocultar detalles" : "Detalles de las fotos"}
            </Text>
            <View style={detalles ? s.plegar : s.desplegar}>
              <Icono nombre="adelante" color={s.textoDetalle.color} tamano={16} />
            </View>
          </Pulsable>
          {detalles &&
            [primera, segunda].map((foto) => {
              if (!foto) return null
              const etiqueta = etiquetaDe(grupo, foto)
              const retiro = retiros[foto.id]
              return (
                <View style={s.infoFoto} key={foto.id}>
                  <View style={s.dato}>
                    <Text style={s.rotulo}>
                      {grupo.nombre} · {grupo.rotulos.get(foto.id)!.texto}
                    </Text>
                    <Text style={s.autor}>Subida por {foto.autor.nombre}</Text>
                  </View>
                  {puedeBorrar(foto) && foto.estado === "disponible" && !retiro?.fallo && (
                    <RetirarFoto
                      enCurso={!!retiro?.enCurso}
                      etiqueta={etiqueta}
                      pedirBorrado={() => setABorrar({ foto, etiqueta })}
                    />
                  )}
                </View>
              )
            })}
        </View>
      )}
      <Dialogo
        visible={aBorrar !== null}
        titulo="¿Eliminar esta foto?"
        texto={`${aBorrar?.etiqueta ?? ""}. Se borrará la imagen y en el historial constará como foto retirada. No se puede deshacer.`}
        confirmar="Eliminar"
        cancelar="Cancelar"
        peligro
        alCancelar={() => setABorrar(null)}
        alConfirmar={() => {
          if (!aBorrar) return
          setABorrar(null)
          retirar(aBorrar.foto)
        }}
      />
    </View>
  )
}

function PanelFoto({
  hueco,
  grupo,
  foto,
  otra,
  compacto,
  superponer,
  alCambiarError,
  elegir,
  api,
  borrable,
  retiro,
  pedirBorrado,
  reintentarBorrado,
}: {
  hueco: Hueco
  grupo: Grupo
  foto: MedioFoto
  otra: MedioFoto | undefined
  compacto: boolean
  superponer: boolean
  alCambiarError: (fallo: boolean) => void
  elegir: (medioId: string) => void
  api: Api
  borrable: boolean
  retiro: Retiro | null
  pedirBorrado: (etiqueta: string) => void
  reintentarBorrado: () => void
}): React.JSX.Element {
  const { degradadoOro, tema } = useTema()
  const [mostrarFechas, mostrar] = useState(false)
  const fechaElegida = grupo.rotulos.get(foto.id)!
  const tituloSelector = `Fecha de la ${hueco} foto`
  const s = useEstilos()
  const etiqueta = etiquetaDe(grupo, foto)
  // Un fallo al retirar solo cuenta mientras la foto sigue disponible: si la
  // lista llega con la foto ya retirada, manda la lista.
  const fallo = foto.estado === "disponible" && retiro?.fallo === true
  const enCurso = foto.estado !== "eliminado" && retiro?.enCurso === true
  return (
    <View style={s.panel}>
      {otra && !superponer && (
        <>
          <Pulsable
            style={s.cambiarFecha}
            accessibilityLabel={
              Platform.OS === "web" ? `${tituloSelector}, ${fechaElegida.texto}` : tituloSelector
            }
            accessibilityValue={{ text: fechaElegida.accesible }}
            accessibilityState={{ expanded: mostrarFechas }}
            onPress={() => mostrar(true)}
          >
            <Text style={s.elegida}>{fechaElegida.texto}</Text>
            <View style={s.desplegar}>
              <Icono nombre="adelante" color={tema.acento} tamano={16} />
            </View>
          </Pulsable>
          {mostrarFechas && (
            <Hoja visible titulo={tituloSelector} alCerrar={() => mostrar(false)}>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={`Opciones de la ${hueco} foto`}
                style={s.fechas}
              >
                {[...grupo.fotos].reverse().map((f) => {
                  const opcion = grupo.rotulos.get(f.id)!
                  const marcada = f.id === foto.id
                  // La fecha que ya ocupa la otra foto no se compara consigo misma.
                  const ocupada = f.id === otra.id
                  return (
                    <Pressable
                      key={f.id}
                      accessibilityRole="radio"
                      aria-checked={marcada}
                      accessibilityLabel={
                        retirada(f) ? `${opcion.accesible}, foto retirada` : opcion.accesible
                      }
                      accessibilityState={{ checked: marcada, disabled: ocupada }}
                      disabled={ocupada}
                      onPress={() => {
                        mostrar(false)
                        elegir(f.id)
                      }}
                      style={[
                        s.fecha,
                        marcada && [s.fechaElegida, degradadoOro],
                        ocupada && s.fechaOcupada,
                      ]}
                    >
                      <Text style={[s.textoFecha, marcada && s.textoFechaElegida]}>
                        {opcion.texto}
                      </Text>
                      {ocupada && <Text style={s.autor}>Ya elegida en la otra foto</Text>}
                      {retirada(f) && (
                        <Text style={[s.autor, marcada && s.textoFechaElegida]}>Foto retirada</Text>
                      )}
                    </Pressable>
                  )
                })}
              </View>
            </Hoja>
          )}
        </>
      )}

      {/* El lector lee la vista y la fecha en la propia imagen o en su hueco. */}
      {!superponer && !otra && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={s.rotulo}>
            {compacto ? fechaElegida.titulo : `${grupo.nombre}, ${fechaElegida.titulo}`}
          </Text>
        </View>
      )}
      {!superponer && (
        <Text style={s.autor}>
          {compacto
            ? foto.origen === "profesional"
              ? "Entrenador"
              : "Cliente"
            : "Subida por " + foto.autor.nombre}
        </Text>
      )}

      {retirada(foto) ? (
        <View
          style={[s.marco, s.hueco]}
          accessible
          accessibilityLabel={
            foto.estado === "eliminando"
              ? `${etiqueta}: foto retirada. ${NOTA_ALMACEN}`
              : `${etiqueta}: foto retirada`
          }
        >
          <Text style={s.textoRetirada}>Foto retirada</Text>
          {foto.estado === "eliminando" && <Text style={s.nota}>{NOTA_ALMACEN}</Text>}
        </View>
      ) : fallo ? (
        // Se pidió retirarla: no se vuelve a mostrar ni se pide su enlace.
        <View
          style={[s.marco, s.hueco]}
          accessible
          accessibilityLabel={`${etiqueta}: pendiente de retirar`}
        >
          <Text style={s.textoRetirada}>Pendiente de retirar</Text>
        </View>
      ) : (
        <ImagenPrivada
          key={foto.id}
          medioId={foto.id}
          etiqueta={etiqueta}
          acceso={api.acceso}
          alCambiarError={alCambiarError}
        />
      )}

      {fallo && !enCurso && (
        <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          No se ha podido retirar la foto: sigue pendiente de retirar.
        </Text>
      )}
      {!compacto && !superponer && borrable && foto.estado === "disponible" && !fallo && (
        <RetirarFoto
          enCurso={enCurso}
          etiqueta={etiqueta}
          pedirBorrado={() => pedirBorrado(etiqueta)}
        />
      )}
      {borrable && (fallo || foto.estado === "eliminando") && (
        <Accion
          texto="Reintentar la retirada"
          etiqueta={`Reintentar la retirada de ${etiqueta}`}
          ocupado={enCurso}
          peligro
          onPress={reintentarBorrado}
        />
      )}
    </View>
  )
}

type Carga =
  | { fase: "pidiendo" }
  | { fase: "lista"; fuente: ImageURISource; renovada: boolean }
  | { fase: "fallo" }

/**
 * Sin caché corporal persistente. En Android, Fresco guarda en disco toda
 * imagen de red aunque se pida `reload`, con la URL firmada (distinta en cada
 * acceso) como clave: cada vista dejaría otra copia que sobrevive a cerrar
 * sesión. Allí la foto se descarga a memoria y se pinta como `data:`, que
 * Fresco no escribe en disco. En iOS `reload` salta la caché del cargador y el
 * servidor responde `no-store`; la web tampoco guarda lo que el servidor veta.
 */
const enMemoria = (): boolean => Platform.OS === "android"

/** La foto como `data:`, sin escribirla en ningún sitio; `null` si no llega. */
async function descargarEnMemoria(
  lectura: EnlaceTemporal,
  senal: AbortSignal,
): Promise<string | null> {
  let blob: Blob
  try {
    const respuesta = await fetch(lectura.url, {
      // `no-store` también en la petición: la caché HTTP de la app no la guarda
      // aunque un almacén olvide su cabecera.
      headers: { ...lectura.cabeceras, "Cache-Control": "no-store" },
      signal: senal,
    })
    if (!respuesta.ok) return null
    blob = await respuesta.blob()
  } catch {
    return null
  }
  try {
    return senal.aborted ? null : await comoDatos(blob)
  } catch {
    return null
  } finally {
    // En React Native el blob ocupa memoria nativa hasta que se cierra.
    ;(blob as Blob & { close?: () => void }).close?.()
  }
}

function comoDatos(blob: Blob): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader()
    lector.onload = () => {
      if (typeof lector.result === "string") resolver(lector.result)
      else rechazar(new Error("La foto no se ha podido leer"))
    }
    lector.onerror = () => rechazar(lector.error ?? new Error("La foto no se ha podido leer"))
    lector.readAsDataURL(blob)
  })
}

/**
 * Pide el enlace al mostrarse. Si la imagen no carga o el enlace parece
 * caducado, pide uno nuevo una sola vez; si vuelve a fallar, error con
 * «Reintentar». `caducaEn` es solo una pista (el reloj del móvil puede ir
 * adelantado): la renovación se intenta cargar siempre y decide la carga.
 * Ni el enlace ni la foto se guardan en ningún almacenamiento.
 */
export function ImagenPrivada({
  medioId,
  etiqueta,
  acceso,
  alCambiarError,
  alVer,
}: {
  alVer?: (visible: boolean) => void
  alCambiarError?: (fallo: boolean) => void
  medioId: string
  etiqueta: string
  acceso: Api["acceso"]
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  // Cada objeto nuevo es una petición; `renovacion` indica si ya es la renovación.
  const [peticion, setPeticion] = useState({ renovacion: false })
  const [carga, setCarga] = useState<Carga>({ fase: "pidiendo" })
  useEffect(() => {
    if (carga.fase !== "pidiendo") alCambiarError?.(carga.fase === "fallo")
  }, [alCambiarError, carga.fase])

  useEffect(() => {
    const controlador = new AbortController()
    const senal = controlador.signal
    const cargar = async (renovacion: boolean): Promise<void> => {
      let lectura: EnlaceTemporal
      try {
        lectura = (await acceso(medioId)).lectura
      } catch {
        if (!senal.aborted) setCarga({ fase: "fallo" })
        return
      }
      if (senal.aborted) return
      if (!renovacion && caducado(lectura)) return cargar(true)
      if (!enMemoria()) {
        const fuente = { uri: lectura.url, headers: lectura.cabeceras, cache: "reload" } as const
        setCarga({ fase: "lista", fuente, renovada: renovacion })
        return
      }
      const datos = await descargarEnMemoria(lectura, senal)
      if (senal.aborted) return
      if (datos !== null) setCarga({ fase: "lista", fuente: { uri: datos }, renovada: renovacion })
      else if (!renovacion) return cargar(true)
      else setCarga({ fase: "fallo" })
    }
    void cargar(peticion.renovacion)
    return () => controlador.abort()
  }, [acceso, medioId, peticion])

  const volverAPedir = (renovacion: boolean): void => {
    setCarga({ fase: "pidiendo" })
    setPeticion({ renovacion })
  }

  if (carga.fase === "lista") {
    return (
      <Image
        source={carga.fuente}
        style={s.marco}
        resizeMode="contain"
        accessible
        // En web, Image ya crea un <img> con texto alternativo dentro del contenedor.
        accessibilityRole={Platform.OS === "web" ? undefined : "image"}
        accessibilityLabel={etiqueta}
        onLoad={() => {
          alVer?.(true)
          // Si carga, el enlace servía: si más tarde caduca y la imagen vuelve a
          // pedirse (al girar o cambiar de tamaño), se puede renovar otra vez.
          setCarga((antes) =>
            antes.fase === "lista" && antes.renovada ? { ...antes, renovada: false } : antes,
          )
        }}
        onError={() => {
          alVer?.(false)
          if (!carga.renovada) volverAPedir(true)
          else setCarga({ fase: "fallo" })
        }}
      />
    )
  }
  if (carga.fase === "fallo") {
    return (
      <View style={[s.marco, s.hueco]}>
        <Text
          style={s.error}
          accessibilityRole="alert"
          accessibilityLabel={`No se ha podido cargar la foto de ${etiqueta}.`}
        >
          No se ha podido cargar la foto.
        </Text>
        <Accion
          texto="Reintentar"
          etiqueta={`Reintentar la foto de ${etiqueta}`}
          onPress={() => volverAPedir(false)}
        />
      </View>
    )
  }
  return (
    <View
      style={[s.marco, s.hueco]}
      accessible
      accessibilityLabel={`${etiqueta}: cargando foto`}
      accessibilityState={{ busy: true }}
    >
      <ActivityIndicator color={tema.acento} />
    </View>
  )
}

function RetirarFoto({
  enCurso,
  etiqueta,
  pedirBorrado,
}: {
  enCurso: boolean
  etiqueta: string
  pedirBorrado: () => void
}): React.JSX.Element {
  return (
    <Accion
      texto={enCurso ? "Retirando…" : "Eliminar la foto"}
      etiqueta={enCurso ? `Retirando la foto de ${etiqueta}` : `Eliminar la foto de ${etiqueta}`}
      ocupado={enCurso}
      peligro
      onPress={pedirBorrado}
    />
  )
}

function Accion({
  texto,
  etiqueta,
  onPress,
  ocupado = false,
  peligro = false,
}: {
  texto: string
  etiqueta: string
  onPress: () => void
  ocupado?: boolean
  peligro?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Pressable
      onPress={onPress}
      disabled={ocupado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: ocupado, busy: ocupado }}
      style={({ pressed }) => [
        s.accion,
        peligro && s.accionPeligro,
        (pressed || ocupado) && s.pulsada,
      ]}
    >
      <Text style={[s.textoAccion, peligro && s.textoPeligro]}>{texto}</Text>
    </Pressable>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    comparador: { gap: 14 },
    detalles: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tema.borde,
      paddingTop: 4,
      gap: 10,
    },
    verDetalles: {
      flexDirection: "row",
      gap: 6,
      alignItems: "center",
      justifyContent: "space-between",
    },
    textoDetalle: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      flexShrink: 1,
    },
    infoFoto: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
    dato: { flexBasis: 164, flexGrow: 1, gap: 3 },
    plegar: { transform: [{ rotate: "-90deg" }] },
    explicacion: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      lineHeight: 21,
    },
    aviso: { color: tema.aviso, fontFamily: tema.fuenteSemi, fontSize: 15, lineHeight: 21 },
    atajos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    atajo: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 6,
      borderBottomWidth: 2,
      borderColor: "transparent",
    },
    atajoActivo: { borderColor: tema.acento },
    textoAtajo: { fontSize: 14, fontFamily: tema.fuenteSemi, color: tema.acento },
    intervalo: {
      fontSize: 14,
      fontFamily: tema.fuenteSemi,
      color: tema.textoSecundario,
      textAlign: "center",
    },
    modos: {
      flexDirection: "row",
      flexWrap: "wrap",
      padding: 3,
      borderRadius: 25,
      backgroundColor: tema.superficieAlta,
    },
    modo: {
      flexGrow: 1,
      flexBasis: 120,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 24,
    },
    activo: { backgroundColor: tema.texto },
    textoModo: {
      fontFamily: tema.fuenteSemi,
      color: tema.textoSecundario,
      fontSize: 14,
      textAlign: "center",
    },
    marcado: { color: tema.fondo },
    panel: { gap: 8, maxWidth: 480 },

    cambiarFecha: {
      minHeight: 44,
      borderRadius: 12,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 4,
    },
    desplegar: { transform: [{ rotate: "90deg" }] },
    elegida: { color: tema.acento, fontFamily: tema.fuenteSemi, fontSize: 14, flexShrink: 1 },
    fechas: { gap: 8 },
    fecha: {
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 4,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      justifyContent: "center",
    },
    fechaElegida: { borderColor: "transparent" },
    fechaOcupada: { backgroundColor: tema.superficieAlta, borderColor: tema.borde },
    textoFecha: { color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 14 },
    textoFechaElegida: { color: tema.sobreAcento, fontFamily: tema.fuenteBoton },
    rotulo: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 16 },
    autor: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    marco: {
      width: "100%",
      aspectRatio: 3 / 4,
      borderRadius: 12,
      backgroundColor: tema.hundido,
      overflow: "hidden",
    },
    hueco: { alignItems: "center", justifyContent: "center", gap: 10, padding: 12 },
    textoRetirada: {
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 15,
      textAlign: "center",
    },
    nota: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      textAlign: "center",
    },
    error: { color: tema.error, fontFamily: tema.fuenteSemi, fontSize: 14, textAlign: "center" },
    accion: {
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    accionPeligro: { borderColor: tema.error },
    pulsada: { opacity: 0.7 },
    textoAccion: { color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 15 },
    textoPeligro: { color: tema.error },
  }),
)
