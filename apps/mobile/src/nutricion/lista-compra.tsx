import { useMemo, useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import Svg, { Path } from "react-native-svg"
import type { DocumentoDieta } from "@alpha-omega/shared"
import { Avance } from "../componentes/avance"
import { Campo } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, espacio, radio, useTema, oscuro } from "../tema"
import { diasDeCompra, prepararCompra, type SeleccionCompra } from "./compra-modelo"
import { ElegirCompra } from "./elegir-compra"
import { HojaNutricion } from "./hoja-nutricion"

const POR_PAGINA = 30
const buscar = (texto: string) =>
  texto
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()

/** Estado efímero por publicación. No se registra, comparte ni persiste la cesta. */
export function ListaCompra({
  documento,
  dia,
}: {
  documento: DocumentoDieta
  dia: number
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const [mostrar, setMostrar] = useState(false)
  const [limite, setLimite] = useState(POR_PAGINA)
  const [busqueda, setBusqueda] = useState("")
  const [lista, setLista] = useState(false)
  const [indices, setIndices] = useState<number[] | null>(null)
  const [seleccion, elegir] = useState<SeleccionCompra>(new Map())
  const [marcados, setMarcados] = useState<string[]>([])
  const [soloPendientes, setSoloPendientes] = useState(false)
  const dias = useMemo(() => (mostrar ? diasDeCompra(documento) : []), [documento, mostrar])
  const inicial = dias.find((d) => d.indice === dia)?.indice ?? dias[0]?.indice ?? 0
  const seleccionados = useMemo(
    () => dias.filter((d) => (indices ?? [inicial]).includes(d.indice)),
    [dias, indices, inicial],
  )
  const { pendientes, productos } = useMemo(
    () => prepararCompra(seleccionados, seleccion),
    [seleccionados, seleccion],
  )
  const marcadosActivos = new Set(marcados)
  const recogidos = productos.filter((p) => marcadosActivos.has(p.clave)).length
  const consulta = buscar(busqueda)
  const filtrados = productos.filter(
    (p) =>
      (!soloPendientes || !marcadosActivos.has(p.clave)) &&
      (!consulta || buscar(p.nombre).includes(consulta)),
  )
  const filtrar = (texto: string) => {
    setBusqueda(texto)
    setLimite(POR_PAGINA)
  }
  if (
    !documento.tiposDeDia.some((tipo) => tipo.comidas.length && documento.semana.includes(tipo.id))
  )
    return null
  const verLista = () => {
    if (!productos.length) return
    if (!indices) setIndices([inicial])
    setMarcados(productos.filter((p) => marcadosActivos.has(p.clave)).map((p) => p.clave))
    setSoloPendientes(false)
    filtrar("")
    setLista(true)
  }
  return (
    <>
      <Pulsable
        accessibilityLabel="Lista de la compra"
        accessibilityHint={lista ? "Continuar con tu lista" : "Organizar los ingredientes por día"}
        style={s.entrada}
        onPress={() => setMostrar(true)}
      >
        <View aria-hidden>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path
              d="M4.6 8.5h14.8l1 12H3.6l1-12ZM8 10V7a4 4 0 0 1 8 0v3"
              fill="none"
              stroke={oscuro.tema.texto}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <Text style={s.tituloEntrada}>Compra</Text>
      </Pulsable>
      {mostrar && (
        <HojaNutricion
          titulo="Lista de la compra"
          etiquetaCierre="Cerrar lista de la compra"
          cerrar={() => setMostrar(false)}
          seccion={lista ? "lista" : "elegir"}
          pie={
            lista ? (
              <Pulsable style={s.volver} onPress={() => setLista(false)}>
                <Text style={s.accionSecundaria}>Editar días y platos</Text>
              </Pulsable>
            ) : (
              <View style={s.pie}>
                {pendientes > 0 && (
                  <Text style={s.detalle} accessibilityLiveRegion="polite">
                    {pendientes === 1 ? "Falta elegir una opción" : `Faltan ${pendientes} opciones`}
                  </Text>
                )}
                <Pulsable
                  disabled={!productos.length}
                  style={[s.accion, !productos.length && s.bloqueada]}
                  onPress={verLista}
                >
                  <Text style={productos.length ? s.accionPrincipal : s.accionSecundaria}>
                    Ver lista
                  </Text>
                </Pulsable>
              </View>
            )
          }
        >
          {lista ? (
            <>
              <View style={s.cabecera}>
                <Text style={s.titulo} accessibilityRole="header" aria-level={1}>
                  Ingredientes
                </Text>
                <Text style={s.cuenta} accessibilityLiveRegion="polite">
                  {recogidos} de {productos.length}
                </Text>
              </View>
              <View
                style={s.pista}
                accessibilityRole="progressbar"
                accessibilityLabel="Ingredientes en la cesta"
                accessibilityValue={{ min: 0, max: productos.length, now: recogidos }}
              >
                <Avance actual={recogidos} total={productos.length} />
              </View>
              <View style={s.cabecera}>
                <Text style={s.detalle}>
                  {seleccionados.length === 1 ? "1 día" : seleccionados.length + " días"} de menú
                </Text>
                <Pulsable
                  style={[s.filtro, soloPendientes && s.filtroActivo]}
                  accessibilityState={{ selected: soloPendientes }}
                  onPress={() => setSoloPendientes(!soloPendientes)}
                >
                  <Text style={s.textoFiltro}>Solo pendientes</Text>
                </Pulsable>
              </View>
              {recogidos === productos.length && (
                <Text style={s.listo} accessibilityLiveRegion="polite">
                  Todo en la cesta
                </Text>
              )}
              {productos.length > 12 && (
                <View style={s.buscador}>
                  <Campo
                    etiqueta="Buscar ingrediente"
                    placeholder="Buscar ingrediente"
                    soloPlaceholder
                    value={busqueda}
                    onChangeText={filtrar}
                    autoCorrect={false}
                    returnKeyType="search"
                    maxLength={80}
                  />
                  {busqueda !== "" && (
                    <Pulsable onPress={() => filtrar("")} style={s.borrar}>
                      <Text style={s.textoFiltro}>Borrar búsqueda</Text>
                    </Pulsable>
                  )}
                </View>
              )}
              {consulta && filtrados.length === 0 && (
                <Text style={s.detalle} accessibilityLiveRegion="polite">
                  {soloPendientes
                    ? "No hay ingredientes pendientes que coincidan."
                    : "No hay ingredientes que coincidan."}
                </Text>
              )}
              <View>
                {filtrados.slice(0, limite).map((p) => {
                  const marcado = marcadosActivos.has(p.clave)
                  const cantidad =
                    (p.cantidad || "Sin cantidad indicada") + (p.veces > 1 ? ` × ${p.veces}` : "")
                  return (
                    <Pressable
                      key={p.clave}
                      style={s.fila}
                      accessibilityRole="checkbox"
                      aria-checked={marcado}
                      accessibilityState={{ checked: marcado }}
                      accessibilityLabel={`${p.nombre} · ${cantidad}`}
                      onPress={() =>
                        setMarcados((actual) =>
                          actual.includes(p.clave)
                            ? actual.filter((c) => c !== p.clave)
                            : [...actual, p.clave],
                        )
                      }
                    >
                      <View style={[s.casilla, marcado && s.marcada]}>
                        {marcado && <Icono nombre="hecho" color={tema.sobreAcento} tamano={18} />}
                      </View>
                      <View style={s.textos}>
                        <Text style={[s.nombre, marcado && s.tachado]}>{p.nombre}</Text>
                        <Text style={s.cantidad}>{cantidad}</Text>
                      </View>
                    </Pressable>
                  )
                })}
              </View>
              {limite < filtrados.length && (
                <Pulsable style={s.volver} onPress={() => setLimite((n) => n + POR_PAGINA)}>
                  <Text style={s.accionSecundaria}>Mostrar más ingredientes</Text>
                </Pulsable>
              )}
            </>
          ) : (
            <ElegirCompra
              dias={dias}
              seleccionados={seleccionados}
              inicial={inicial}
              seleccion={seleccion}
              cambiarDias={setIndices}
              elegir={elegir}
            />
          )}
        </HojaNutricion>
      )}
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    entrada: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: espacio[12],
      gap: espacio[8],
      backgroundColor: oscuro.tema.scrim,
      borderColor: oscuro.tema.bordeFuerte,
      borderWidth: 1,
      borderRadius: radio.pastilla,
    },
    textos: { flex: 1, gap: espacio[4] },
    tituloEntrada: { fontFamily: tema.fuenteSemi, fontSize: 14, color: oscuro.tema.texto },
    detalle: tipo.secundario,
    pie: { gap: espacio[8], alignItems: "center" },
    accion: {
      width: "100%",
      backgroundColor: tema.boton,
      borderRadius: radio.pastilla,
      alignItems: "center",
      justifyContent: "center",
      minHeight: alto.botonPrincipal,
    },
    bloqueada: { backgroundColor: tema.superficieAlta },
    accionPrincipal: { ...tipo.fila, color: tema.sobreAcento },
    accionSecundaria: { ...tipo.fila, color: tema.textoSecundario },
    volver: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.pastilla,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      minHeight: alto.botonSecundario,
    },
    cabecera: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: espacio[8],
      flexWrap: "wrap",
    },
    titulo: {
      ...tipo.tituloPantalla,
      fontFamily: tema.fuentePortada,
      lineHeight: 46,
      color: tema.texto,
    },
    cuenta: { ...tipo.fila, ...tipo.cifras, color: tema.acento },
    pista: {
      height: 6,
      backgroundColor: tema.superficieAlta,
      borderRadius: radio.pastilla,
      overflow: "hidden",
    },
    buscador: { gap: espacio[4] },
    borrar: { alignSelf: "flex-end", justifyContent: "center" },
    filtro: {
      justifyContent: "center",
      paddingHorizontal: espacio[12],
      borderRadius: radio.pastilla,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
    },
    filtroActivo: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoFiltro: { ...tipo.secundario, fontFamily: tema.fuenteBoton, color: tema.texto },
    listo: { ...tipo.seccion, color: tema.exito },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[16],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
      paddingVertical: espacio[12],
    },
    casilla: {
      alignItems: "center",
      justifyContent: "center",
      width: 24,
      height: 24,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      borderRadius: 8,
    },
    marcada: { backgroundColor: tema.boton, borderColor: "transparent" },
    nombre: { ...tipo.fila, color: tema.texto },
    tachado: { textDecorationLine: "line-through", color: tema.textoTenue },
    cantidad: { ...tipo.cuerpo, color: tema.textoSecundario },
  }),
)
