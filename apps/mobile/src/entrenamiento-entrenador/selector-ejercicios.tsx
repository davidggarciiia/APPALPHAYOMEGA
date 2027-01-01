import { useCallback, useEffect, useRef, useState } from "react"
import { FlatList, Keyboard, ScrollView, StyleSheet, Text, View } from "react-native"
import {
  paginaDelCatalogo,
  type ApiDeCatalogo,
  type EntradaCatalogo,
} from "../catalogo-ejercicios/api"
import { FiltroDeGrupo, type FiltroMuscular } from "../catalogo-ejercicios/filtro-de-grupo"
import { useFilaTecnica } from "../catalogo-ejercicios/tecnica-en-lista"
import { MapaMuscular } from "../catalogo-ejercicios/mapa-muscular"
import { ETIQUETA_DE_GRUPO } from "../catalogo-ejercicios/grupos"
import { useBusqueda } from "../catalogo-ejercicios/use-busqueda"
import { Aparicion } from "../componentes/aparicion"
import { Buscador } from "../componentes/buscador"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { normalizar } from "../lib/busqueda"
import { crearEstilos, radio } from "../tema"
import { cierreAlDesplazar } from "../componentes/cierre-teclado"
import { FilaSelector } from "./selector-ejercicios-fila"
import { OrdenAnadidos, type EdicionSeleccion } from "./selector-ejercicios-orden"

/** Cuántos ejercicios se piden de una vez: el catálogo tiene más de mil. */
const POR_PAGINA = 30

type Lista = { clave: string; ejercicios: EntradaCatalogo[]; total: number }

const claveDe = (buscar: string, grupo: FiltroMuscular): string => JSON.stringify([buscar, grupo])

/**
 * Busca en el catálogo publicado por nombre y por grupo muscular, y va sumando
 * páginas con «Cargar más ejercicios».
 *
 * Sin `alTerminar`, cada pulsación avisa con `elegir` y el contenedor decide. Con
 * `alTerminar` se puede añadir uno tras otro sin cerrar: cada fila marca cuántas
 * veces se ha añadido y «Hecho» cierra.
 */
export function SelectorEjercicios({
  api,
  elegir,
  alTerminar,
  edicion,
  prescritos,
}: {
  api: ApiDeCatalogo
  elegir: (ejercicio: EntradaCatalogo) => void
  alTerminar?: () => void
  /** En el constructor la lista se desplaza independientemente de las acciones. */
  edicion?: EdicionSeleccion
  /** En las plantillas, el editor de sesión controla altas, bajas y cambios de día. */
  prescritos?: readonly { ejercicioId: string }[]
}): React.JSX.Element {
  const s = useEstilos()
  const [altura, setAltura] = useState(0)
  const { abierta, alternar, cerrarTecnica, alMedir, listaTecnica } = useFilaTecnica()
  const [revisar, verOrden] = useState(false)
  const [iniciales] = useState(() => new Set(edicion?.ejercicios.map((e) => e.id)))
  const [origen, setFiltro] = useState<FiltroMuscular | "frecuentes">(null)
  const [disponible, setDisponible] = useState(true)
  const frecuentes = origen === "frecuentes"
  const filtro = frecuentes ? null : origen
  // La lista personal ya está acotada. Escribir en ella no genera más solicitudes.
  const {
    texto: buscar,
    consulta: termino,
    esperando,
    cambiar,
    confirmar,
  } = useBusqueda(frecuentes)
  const consulta = frecuentes ? "" : termino
  const filtrar = useCallback(
    (nuevo: FiltroMuscular | "frecuentes") => {
      confirmar()
      setFiltro(nuevo)
    },
    [confirmar],
  )
  const clave = frecuentes ? "frecuentes" : claveDe(consulta, filtro)
  const grupo = filtro?.grupoPrincipal ?? filtro?.grupo ?? null
  const [lista, setLista] = useState<Lista | null>(null)
  const [cargando, setCargando] = useState(true)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [error, setError] = useState(false)
  const [errorMas, setErrorMas] = useState(false)
  const [intento, setIntento] = useState(0)
  const [anadidos, setAnadidos] = useState<Record<string, number>>({})
  const [accion, setAccion] = useState("")
  const [alta, registrarAlta] = useState<string | null>(null)
  const peticion = useRef(0)
  const pendiente = useRef<AbortController | null>(null)
  const claveActual = useRef(clave)
  claveActual.current = esperando ? "escribiendo" : clave

  useEffect(() => {
    let vigente = true
    peticion.current++
    cerrarTecnica()
    setCargandoMas(false)
    setCargando(true)
    setError(false)
    setErrorMas(false)
    if (esperando) return
    const control = new AbortController()
    const peticionInicial =
      frecuentes && api.frecuentes
        ? api.frecuentes(control.signal)
        : paginaDelCatalogo(
            api,
            {
              buscar: consulta,
              ...filtro,
              estado: "publicado",
              limite: POR_PAGINA,
              desplazamiento: 0,
            },
            control.signal,
          )
    void peticionInicial
      .then((datos) => {
        if (!vigente) return
        if (!datos) {
          setDisponible(false)
          setFiltro(null)
          return
        }
        setLista({ clave, ejercicios: datos.ejercicios, total: datos.total })
        setCargandoMas(false)
      })
      .catch(() => {
        if (vigente) setError(true)
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
      control.abort()
      pendiente.current?.abort()
      pendiente.current = null
    }
  }, [api, consulta, filtro, frecuentes, clave, intento, cerrarTecnica, esperando])

  const cargarMas = (): void => {
    if (
      frecuentes ||
      pendiente.current ||
      lista === null ||
      cargandoMas ||
      cargando ||
      lista.clave !== claveActual.current ||
      lista.ejercicios.length >= lista.total
    )
      return
    const control = new AbortController()
    pendiente.current = control
    const { clave } = lista
    const pagina = peticion.current
    setCargandoMas(true)
    setErrorMas(false)
    void paginaDelCatalogo(
      api,
      {
        buscar: consulta,
        ...filtro,
        estado: "publicado",
        limite: POR_PAGINA,
        desplazamiento: lista.ejercicios.length,
      },
      control.signal,
    )
      .then((datos) => {
        // Tampoco se mezcla si se vuelve a escribir la búsqueda anterior.
        if (pagina !== peticion.current || control.signal.aborted) return
        setLista((actual) => {
          if (actual === null || actual.clave !== clave) return actual
          const vistos = new Set(actual.ejercicios.map((e) => e.id))
          const nuevos = datos.ejercicios.filter((e) => !vistos.has(e.id))
          return {
            clave,
            ejercicios: [...actual.ejercicios, ...nuevos],
            // Sin ejercicios nuevos no se vuelve a pedir: evita un bucle si el total miente.
            total: nuevos.length === 0 ? actual.ejercicios.length : datos.total,
          }
        })
      })
      .catch(() => {
        if (!control.signal.aborted && pagina === peticion.current && claveActual.current === clave)
          setErrorMas(true)
      })
      .finally(() => {
        if (control.signal.aborted) return
        if (pendiente.current === control) pendiente.current = null
        if (pagina === peticion.current && claveActual.current === clave) setCargandoMas(false)
      })
  }

  const seleccion = edicion?.ejercicios.filter((e) => !iniciales.has(e.id))
  const existentes = new Set(
    edicion?.ejercicios.filter((e) => iniciales.has(e.id)).map((e) => e.ejercicioId),
  )
  const reales = seleccion ?? prescritos
  const cantidades: Record<string, number> = reales ? {} : anadidos
  for (const e of reales ?? []) cantidades[e.ejercicioId] = (cantidades[e.ejercicioId] ?? 0) + 1
  const total = Object.values(cantidades).reduce((a, b) => a + b, 0)
  const completa = (edicion?.ejercicios.length ?? 0) >= 40
  const corta = altura > 0 && altura < 400
  const ordenando = !!edicion && revisar && total > 0
  // Solo es reversible la última alta, hasta ordenar o quitar una fila. Se quita
  // por id de prescripción para no borrar otra copia ni una serie preexistente.
  const ultima = seleccion?.at(-1)
  const reversible = edicion && ultima?.ejercicioId === alta && !ordenando ? ultima : null
  const cantidad = total === 1 ? "1 ejercicio nuevo" : `${total} ejercicios nuevos`
  const mensaje = reversible
    ? `${total} · ${reversible.nombre}`
    : !edicion
      ? `${accion} ${total === 1 ? "1 ejercicio añadido" : `${total} ejercicios añadidos`}.`
      : alta
        ? cantidad
        : accion
  const quitar = (id: string): void => {
    if (!edicion || !seleccion?.some((ejercicio) => ejercicio.id === id)) return
    registrarAlta(null)
    edicion.quitar(id)
    setAccion(total === 2 ? "Queda un ejercicio nuevo." : `Quedan ${total - 1} ejercicios nuevos.`)
    if (total === 1) verOrden(false)
  }
  const controlada = !!reales
  const anadir = useCallback(
    (e: EntradaCatalogo): void => {
      if (completa || lista?.clave !== claveActual.current) return
      elegir(e)
      registrarAlta(e.id)
      if (!controlada) setAnadidos((a) => ({ ...a, [e.id]: (a[e.id] ?? 0) + 1 }))
      setAccion(`«${e.nombre}» añadido.`)
    },
    [completa, lista?.clave, elegir, controlada],
  )
  const fila = (e: EntradaCatalogo, indice: number): React.JSX.Element => (
    <FilaSelector
      key={e.id}
      ejercicio={e}
      leer={api.leer}
      veces={cantidades[e.id] ?? 0}
      existente={existentes.has(e.id)}
      completa={completa}
      pendiente={lista?.clave !== claveActual.current}
      abierta={abierta === e.id}
      indice={indice}
      alternar={alternar}
      alMedir={alMedir}
      anadir={anadir}
    />
  )
  const vacio = error ? (
    <>
      <AvisoDeError mensaje="No se pudieron cargar los ejercicios." />
      <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
    </>
  ) : cargando ? (
    <Text style={s.tenue}>Buscando ejercicios…</Text>
  ) : frecuentes ? (
    <>
      <Text style={s.tenue}>
        {lista?.ejercicios.length
          ? "Ninguno de tus frecuentes coincide con la búsqueda."
          : "Aquí aparecerán los ejercicios que más uses al crear planes o guardar rutinas."}
      </Text>
      <BotonSecundario
        texto={buscar.trim() ? "Buscar en todo el catálogo" : "Ver todos los ejercicios"}
        onPress={() => filtrar(null)}
      />
    </>
  ) : (
    <>
      <Text style={s.tenue} accessibilityLiveRegion="polite">
        {grupo === null
          ? "No hay ejercicios publicados con esa búsqueda."
          : `No hay ejercicios publicados de ${ETIQUETA_DE_GRUPO[grupo].toLowerCase()} con esa búsqueda.`}
      </Text>
      <Text style={s.tenue}>
        Las variantes menos habituales están en Ejercicios → Retirados y se pueden reponer.
      </Text>
      {grupo && (
        <BotonSecundario texto="Buscar en todos los grupos" onPress={() => filtrar(null)} />
      )}
    </>
  )
  const mas =
    !frecuentes &&
    lista &&
    lista.clave === claveActual.current &&
    !error &&
    lista.ejercicios.length < lista.total ? (
      <View style={s.pie}>
        <Text style={s.tenue}>{`Mostrando ${lista.ejercicios.length} de ${lista.total}.`}</Text>
        {errorMas && <AvisoDeError mensaje="No se pudieron cargar más ejercicios." />}
        <BotonSecundario
          texto={errorMas ? "Reintentar cargar más" : "Cargar más ejercicios"}
          deshabilitado={cargando || cargandoMas}
          onPress={cargarMas}
        />
      </View>
    ) : null
  const mapa = edicion?.mapa
  if (mapa?.visible) {
    return (
      <ScrollView style={s.contenedor} keyboardShouldPersistTaps="handled">
        <MapaMuscular
          inicial={grupo}
          aplicar={(elegido) => {
            filtrar({ grupoPrincipal: elegido })
            mapa.mostrar(false)
          }}
        />
      </ScrollView>
    )
  }
  const filtros = (
    <>
      <FiltroDeGrupo
        filtro={filtro}
        cambiar={filtrar}
        frecuentes={
          api.frecuentes && disponible
            ? { activo: frecuentes, mostrar: () => filtrar("frecuentes") }
            : undefined
        }
        {...(mapa && { abrirMapa: () => mapa.mostrar(true) })}
      />
      {completa && (
        <Text style={s.aviso} accessibilityLiveRegion="polite">
          Sesión completa · 40 ejercicios
        </Text>
      )}
      {edicion?.destino && !completa && (
        <Text style={s.contexto} numberOfLines={2}>
          {edicion.destino}
        </Text>
      )}
    </>
  )
  const candidatas =
    error || (frecuentes && lista?.clave !== clave) ? [] : (lista?.ejercicios ?? [])
  const terminos = frecuentes ? normalizar(buscar).split(/\s+/).filter(Boolean) : []
  const filas = terminos.length
    ? candidatas.filter((ejercicio) => {
        const texto = normalizar(
          ejercicio.nombre + " " + ETIQUETA_DE_GRUPO[ejercicio.grupoPrincipal],
        )
        return terminos.every((termino) => texto.includes(termino))
      })
    : candidatas
  return (
    <View
      style={edicion ? s.contenedor : undefined}
      onLayout={edicion ? (e) => setAltura(e.nativeEvent.layout.height) : undefined}
    >
      {ordenando && edicion && seleccion ? (
        <OrdenAnadidos
          seleccion={seleccion}
          destino={edicion.destino}
          quitar={quitar}
          mover={(id, direccion) => {
            const posicion = seleccion.findIndex((e) => e.id === id)
            const elegida = seleccion[posicion]
            if (!elegida || !seleccion[posicion + direccion]) return
            registrarAlta(null)
            edicion.mover(id, direccion)
            setAccion(`${elegida.nombre} · posición ${posicion + direccion + 1} de ${total}`)
          }}
        />
      ) : (
        <>
          <Buscador
            etiqueta="Buscar ejercicio para añadir"
            texto={buscar}
            maximo={120}
            confirmar={confirmar}
            cambiar={(texto) => {
              if (frecuentes) {
                cerrarTecnica()
                listaTecnica.ref.current?.scrollToOffset({ offset: 0, animated: false })
              }
              cambiar(texto)
            }}
            actualizando={cargando && !!lista && !esperando}
            placeholder={frecuentes ? "Buscar en frecuentes" : "Buscar ejercicio o material"}
          />
          {!corta && filtros}
          {edicion ? (
            <FlatList
              {...listaTecnica}
              style={s.contenedor}
              key={lista?.clave ?? "inicial"}
              data={filas}
              keyExtractor={(e) => e.id}
              renderItem={({ item, index }) => fila(item, index)}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={7}
              onEndReached={errorMas ? undefined : cargarMas}
              onEndReachedThreshold={0.45}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={cierreAlDesplazar}
              ListHeaderComponent={corta ? filtros : undefined}
              ListEmptyComponent={vacio}
              ListFooterComponent={mas ?? undefined}
            />
          ) : (
            <View>
              {filas.length ? filas.map(fila) : vacio}
              {mas}
            </View>
          )}
        </>
      )}
      {alTerminar && total > 0 && (
        <Aparicion style={s.resumen}>
          {!corta && (
            <View style={[s.ultima, edicion && s.conAccion]}>
              <Text numberOfLines={2} style={s.confirmacion} accessibilityLiveRegion="polite">
                {mensaje}
              </Text>
              {reversible && edicion && (
                <Pulsable
                  style={s.deshacer}
                  accessibilityLabel={`Deshacer última incorporación de ${reversible.nombre}`}
                  onPress={() => quitar(reversible.id)}
                >
                  <Text style={s.enlace}>Deshacer</Text>
                </Pulsable>
              )}
            </View>
          )}
          <View style={s.acciones}>
            {edicion && (
              <Pulsable
                style={s.revisar}
                onPress={() => {
                  Keyboard.dismiss()
                  verOrden(!revisar)
                }}
              >
                <Text style={s.enlace}>{ordenando ? "Seguir añadiendo" : "Revisar orden"}</Text>
              </Pulsable>
            )}
            <Pulsable style={s.hecho} accessibilityLabel="Hecho" onPress={alTerminar}>
              <Text style={s.textoHecho}>Hecho</Text>
            </Pulsable>
          </View>
        </Aparicion>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenedor: { flex: 1, minHeight: 0 },
    enlace: { fontFamily: tema.fuenteSemi, color: tema.acento, fontSize: 14, textAlign: "center" },
    contexto: { ...tipo.secundario, marginVertical: 6 },
    aviso: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.aviso, marginVertical: 8 },
    tenue: { ...tipo.secundario, paddingVertical: 14 },
    pie: { paddingBottom: 10 },
    resumen: { borderTopWidth: 1, borderColor: tema.borde, paddingTop: 10, gap: 6 },
    ultima: { flexDirection: "row", alignItems: "center", gap: 12 },
    conAccion: { minHeight: 44 },
    deshacer: { justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
    confirmacion: {
      flex: 1,
      minWidth: 0,
      fontFamily: tema.fuenteSemi,
      fontSize: 13,
      color: tema.textoSecundario,
    },
    acciones: { flexDirection: "row", alignItems: "center", gap: 12 },
    revisar: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center" },
    hecho: {
      flex: 1,
      minHeight: 48,
      minWidth: 0,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.boton,
      borderRadius: radio.pastilla,
      paddingVertical: 6,
      paddingHorizontal: 12,
    },
    textoHecho: { fontFamily: tema.fuenteBoton, fontSize: 15, color: tema.sobreAcento },
  }),
)
