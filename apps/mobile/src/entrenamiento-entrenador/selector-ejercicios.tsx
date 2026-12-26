import { useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import type { Ejercicio } from "@alpha-omega/shared"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { FiltroDeGrupo, type FiltroMuscular } from "../catalogo-ejercicios/filtro-de-grupo"
import { MapaMuscular } from "../catalogo-ejercicios/mapa-muscular"
import { ETIQUETA_DE_GRUPO } from "../catalogo-ejercicios/grupos"
import { AvisoDeError, BotonSecundario, Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio, useTema } from "../tema"
import { FilaSelector } from "./selector-ejercicios-fila"
import { OrdenAnadidos, type EdicionSeleccion } from "./selector-ejercicios-orden"

/** Cuántos ejercicios se piden de una vez: el catálogo tiene más de mil. */
const POR_PAGINA = 30

type Lista = { clave: string; ejercicios: Ejercicio[]; total: number }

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
  elegir: (ejercicio: Ejercicio) => void
  alTerminar?: () => void
  /** En el constructor la lista se desplaza independientemente de las acciones. */
  edicion?: EdicionSeleccion
  /** En las plantillas, el editor de sesión controla altas, bajas y cambios de día. */
  prescritos?: readonly { ejercicioId: string }[]
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [altura, setAltura] = useState(0)
  const [abierta, abrir] = useState<string | null>(null)
  const [revisar, verOrden] = useState(false)
  const [iniciales] = useState(() => new Set(edicion?.ejercicios.map((e) => e.id)))
  const [buscar, setBuscar] = useState("")
  const [filtro, setFiltro] = useState<FiltroMuscular>(null)
  const grupo = filtro?.grupoPrincipal ?? filtro?.grupo ?? null
  const [lista, setLista] = useState<Lista | null>(null)
  const [cargando, setCargando] = useState(true)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [error, setError] = useState(false)
  const [errorMas, setErrorMas] = useState(false)
  const [intento, setIntento] = useState(0)
  const [anadidos, setAnadidos] = useState<Record<string, number>>({})
  const [accion, setAccion] = useState("")
  const peticion = useRef(0)
  const claveActual = useRef(claveDe(buscar, filtro))
  claveActual.current = claveDe(buscar, filtro)

  useEffect(() => {
    let vigente = true
    peticion.current++
    abrir(null)
    setCargandoMas(false)
    const clave = claveDe(buscar, filtro)
    setCargando(true)
    setError(false)
    setErrorMas(false)
    const temporizador = setTimeout(() => {
      void api
        .buscar({
          buscar,
          ...filtro,
          estado: "publicado",
          limite: POR_PAGINA,
          desplazamiento: 0,
        })
        .then((datos) => {
          if (!vigente) return
          setLista({ clave, ejercicios: datos.ejercicios, total: datos.total })
          setCargandoMas(false)
        })
        .catch(() => {
          if (vigente) setError(true)
        })
        .finally(() => {
          if (vigente) setCargando(false)
        })
    }, 250)
    return () => {
      vigente = false
      clearTimeout(temporizador)
    }
  }, [api, buscar, filtro, intento])

  const cargarMas = (): void => {
    if (lista === null || cargandoMas || cargando) return
    const { clave } = lista
    const pagina = peticion.current
    setCargandoMas(true)
    setErrorMas(false)
    void api
      .buscar({
        buscar,
        ...filtro,
        estado: "publicado",
        limite: POR_PAGINA,
        desplazamiento: lista.ejercicios.length,
      })
      .then((datos) => {
        // Tampoco se mezcla si se vuelve a escribir la búsqueda anterior.
        if (pagina !== peticion.current) return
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
        if (pagina === peticion.current && claveActual.current === clave) setErrorMas(true)
      })
      .finally(() => {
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
  const anadir = (e: Ejercicio): void => {
    if (completa) return
    elegir(e)
    if (!reales) setAnadidos((a) => ({ ...a, [e.id]: (a[e.id] ?? 0) + 1 }))
    setAccion(`«${e.nombre}» añadido.`)
  }
  const fila = (e: Ejercicio): React.JSX.Element => (
    <FilaSelector
      key={e.id}
      ejercicio={e}
      veces={cantidades[e.id] ?? 0}
      existente={existentes.has(e.id)}
      completa={completa}
      abierta={abierta === e.id}
      alternar={() => abrir((actual) => (actual === e.id ? null : e.id))}
      anadir={() => anadir(e)}
    />
  )
  const vacio = error ? (
    <>
      <AvisoDeError mensaje="No se pudieron cargar los ejercicios." />
      <BotonSecundario texto="Reintentar" onPress={() => setIntento((n) => n + 1)} />
    </>
  ) : cargando ? (
    <Text style={s.tenue}>Buscando ejercicios…</Text>
  ) : (
    <Text style={s.tenue}>
      {grupo === null
        ? "No hay ejercicios publicados con esa búsqueda."
        : `No hay ejercicios publicados de ${ETIQUETA_DE_GRUPO[grupo].toLowerCase()} con esa búsqueda.`}
    </Text>
  )
  const mas =
    lista && !error && lista.ejercicios.length < lista.total ? (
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
            setFiltro({ grupoPrincipal: elegido })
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
        cambiar={setFiltro}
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
  const filas = error ? [] : (lista?.ejercicios ?? [])
  return (
    <View
      style={edicion ? s.contenedor : undefined}
      onLayout={edicion ? (e) => setAltura(e.nativeEvent.layout.height) : undefined}
    >
      {ordenando && edicion && seleccion ? (
        <OrdenAnadidos
          seleccion={seleccion}
          quitar={(id) => {
            edicion.quitar(id)
            setAccion("Ejercicio quitado.")
            if (total === 1) verOrden(false)
          }}
          mover={(id, direccion) => {
            edicion.mover(id, direccion)
            setAccion("Orden actualizado.")
          }}
        />
      ) : (
        <>
          <View style={s.buscador}>
            <View style={s.entrada}>
              <Campo
                etiqueta="Buscar ejercicio para añadir"
                value={buscar}
                maxLength={120}
                onChangeText={(texto) => setBuscar(texto.slice(0, 120))}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                soloPlaceholder
                style={{ marginTop: 0 }}
                placeholder="Buscar ejercicio o material"
              />
            </View>
            {cargando && lista && (
              <ActivityIndicator color={tema.acento} accessibilityLabel="Actualizando resultados" />
            )}
            {(buscar !== "" || filtro !== null) && (
              <Pulsable
                style={s.limpiar}
                onPress={() => {
                  setBuscar("")
                  setFiltro(null)
                }}
              >
                <Text style={s.enlace}>Limpiar</Text>
              </Pulsable>
            )}
          </View>
          {!corta && filtros}
          {edicion ? (
            <FlatList
              style={s.contenedor}
              key={lista?.clave ?? "inicial"}
              data={filas}
              keyExtractor={(e) => e.id}
              renderItem={({ item }) => fila(item)}
              initialNumToRender={10}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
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
        <View style={s.resumen}>
          {!corta && (
            <Text numberOfLines={2} style={s.confirmacion} accessibilityLiveRegion="polite">
              {`${accion} ${total === 1 ? "1 ejercicio añadido" : `${total} ejercicios añadidos`}.`}
            </Text>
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
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    contenedor: { flex: 1, minHeight: 0 },
    entrada: { flex: 1, minWidth: 0 },
    buscador: { flexDirection: "row", alignItems: "center", gap: 6 },
    limpiar: { justifyContent: "center", alignItems: "center" },
    enlace: { fontFamily: tema.fuenteSemi, color: tema.acento, fontSize: 14, textAlign: "center" },
    contexto: { ...tipo.secundario, marginVertical: 6 },
    aviso: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.aviso, marginVertical: 8 },
    tenue: { ...tipo.secundario, paddingVertical: 14 },
    pie: { paddingBottom: 10 },
    resumen: { borderTopWidth: 1, borderColor: tema.borde, paddingTop: 10, gap: 6 },
    confirmacion: { fontFamily: tema.fuenteSemi, fontSize: 13, color: tema.textoSecundario },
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
