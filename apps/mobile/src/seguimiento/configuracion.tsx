import { useEffect, useRef, useState, type ReactNode } from "react"
import { randomUUID } from "expo-crypto"
import { Pressable, StyleSheet, Text, View } from "react-native"
import {
  GuardarConfiguracionSeguimientoSchema,
  type ConfiguracionSeguimiento,
} from "@alpha-omega/shared"

import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { ErrorDePeticion } from "../lib/http"
import { faltaDe } from "../lib/errores"
import { crearEstilos } from "../tema"
import { leerDecimal } from "./modelo"

type Apartado = "Indicadores" | "Registros solicitados" | "Objetivo de peso" | "Pruebas prescritas"
type Indicador = ConfiguracionSeguimiento["indicadores"][number]
type Registro = ConfiguracionSeguimiento["registrosSolicitados"][number]
type Frecuencia = Registro["frecuencia"] | "ninguna"
const NOMBRES: Record<Indicador, string> = {
  peso: "Peso",
  pasos: "Pasos",
  sueno: "Sueño",
  cintura: "Cintura",
  fuerza: "Fuerza",
  pruebas: "Pruebas físicas",
}
const INDICADORES: Indicador[] = ["peso", "pasos", "sueno", "cintura", "fuerza", "pruebas"]
const REGISTRABLES = ["peso", "pasos", "sueno", "cintura"] as const
const DIAS = ["L", "M", "X", "J", "V", "S", "D"]

function Opcion({
  texto,
  elegida,
  pulsar,
  etiqueta = texto,
  deshabilitada = false,
}: {
  texto: string
  elegida?: boolean
  pulsar: () => void
  etiqueta?: string
  deshabilitada?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: elegida, disabled: deshabilitada }}
      disabled={deshabilitada}
      onPress={pulsar}
      style={[s.opcion, elegida && s.opcionElegida, deshabilitada && s.deshabilitada]}
    >
      <Text style={s.texto}>{texto}</Text>
    </Pressable>
  )
}

/** Editor del entrenador con la misma revisión que devolvió GET. */
export function EditorConfiguracionSeguimiento({
  valor,
  guardar,
  recargar,
  alEditar,
  plegable = false,
}: {
  plegable?: boolean
  valor: ConfiguracionSeguimiento
  guardar: (datos: ConfiguracionSeguimiento) => Promise<ConfiguracionSeguimiento>
  recargar: () => void
  alEditar?: (cambios: boolean) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [abierto, mostrar] = useState(!plegable)
  const [apartado, elegir] = useState<Apartado | null>("Indicadores")
  const [borrador, setBorrador] = useState(valor)
  const [minimo, setMinimo] = useState(valor.objetivoPeso?.rangoKg?.minimo.toString() ?? "")
  const [maximo, setMaximo] = useState(valor.objetivoPeso?.rangoKg?.maximo.toString() ?? "")
  const [estado, setEstado] = useState<"cambios" | "guardando" | "guardado" | "conflicto">(
    "guardado",
  )
  const [error, setError] = useState("")
  const envioEnCurso = useRef(false)
  const bloqueado = estado === "guardando"

  const modificado = estado !== "guardado"
  useEffect(() => {
    alEditar?.(modificado)
  }, [alEditar, modificado])
  useEffect(
    () => () => {
      alEditar?.(false)
    },
    [alEditar],
  )
  const recargaSolicitada = useRef(false)
  const ultimoValor = useRef(valor)
  useEffect(() => {
    // Una vuelta a la ficha puede traer una nueva instancia de la misma revisión.
    if (valor === ultimoValor.current) return
    ultimoValor.current = valor
    if (modificado && !recargaSolicitada.current) return
    recargaSolicitada.current = false
    setError("")
    setBorrador(valor)
    setMinimo(valor.objetivoPeso?.rangoKg?.minimo.toString() ?? "")
    setMaximo(valor.objetivoPeso?.rangoKg?.maximo.toString() ?? "")
    setEstado("guardado")
  }, [valor, modificado])

  const cambiar = (nuevo: ConfiguracionSeguimiento): void => {
    if (envioEnCurso.current) return
    setBorrador(nuevo)
    setEstado("cambios")
    setError("")
  }
  const mover = (indicador: Indicador, delta: number): void => {
    const lista = [...borrador.indicadores]
    const origen = lista.indexOf(indicador)
    const destino = origen + delta
    if (origen < 0 || destino < 0 || destino >= lista.length) return
    ;[lista[origen], lista[destino]] = [lista[destino]!, lista[origen]!]
    cambiar({ ...borrador, indicadores: lista })
  }
  const frecuencia = (indicador: Registro["indicador"], nueva: Frecuencia): void => {
    const registrosSolicitados = borrador.registrosSolicitados.filter(
      (r) => r.indicador !== indicador,
    )
    if (nueva !== "ninguna") {
      const previo = borrador.registrosSolicitados.find((r) => r.indicador === indicador)
      registrosSolicitados.push({
        indicador,
        frecuencia: nueva,
        diaSemana: nueva === "semanal" ? (previo?.diaSemana ?? 1) : null,
      })
    }
    cambiar({ ...borrador, registrosSolicitados })
  }
  const guardarAhora = async (): Promise<void> => {
    if (envioEnCurso.current) return
    let objetivoPeso = borrador.objetivoPeso
    if (objetivoPeso) {
      if ((minimo.trim() === "") !== (maximo.trim() === "")) {
        elegir("Objetivo de peso")
        setError("Completa los dos extremos del rango de peso o deja ambos vacíos.")
        return
      }
      const min = leerDecimal(minimo)
      const max = leerDecimal(maximo)
      objetivoPeso = {
        ...objetivoPeso,
        rangoKg: min === null && max === null ? null : { minimo: min!, maximo: max! },
      }
    }
    const datos = GuardarConfiguracionSeguimientoSchema.safeParse({ ...borrador, objetivoPeso })
    if (!datos.success) {
      const campo = datos.error.issues[0]?.path[0]
      elegir(
        campo === "pruebasPrescritas"
          ? "Pruebas prescritas"
          : campo === "objetivoPeso"
            ? "Objetivo de peso"
            : campo === "registrosSolicitados"
              ? "Registros solicitados"
              : "Indicadores",
      )
      setError(datos.error.issues[0]?.message ?? "Revisa la configuración.")
      return
    }
    envioEnCurso.current = true
    setEstado("guardando")
    setError("")
    try {
      const guardada = await guardar(datos.data)
      setBorrador(guardada)
      setEstado("guardado")
    } catch (fallo) {
      if (fallo instanceof ErrorDePeticion && fallo.detalle.codigo === "revision_obsoleta") {
        setEstado("conflicto")
        setError("La configuración cambió. Tu edición sigue aquí; recarga antes de guardar.")
      } else {
        setEstado("cambios")
        setError(faltaDe(fallo, "No se pudo guardar el seguimiento.").texto)
      }
    } finally {
      envioEnCurso.current = false
    }
  }

  const desplegable = plegable && (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: abierto, disabled: bloqueado }}
      disabled={bloqueado}
      onPress={() => mostrar(!abierto)}
      style={s.desplegar}
    >
      <View style={s.etiquetaPanel}>
        <Text style={s.accion}>Configurar seguimiento</Text>
        {!abierto && modificado && (
          <Text style={s.pendiente} accessibilityLiveRegion="polite">
            {estado === "conflicto" ? "Revisión obsoleta" : "Cambios sin guardar"}
          </Text>
        )}
      </View>
      <View style={abierto ? s.cerrar : s.abrir}>
        <Icono nombre="adelante" color={s.accion.color} tamano={18} />
      </View>
    </Pressable>
  )
  if (!abierto) return <View style={s.plegado}>{desplegable}</View>

  const panel = (nombre: Apartado, contenido: ReactNode): React.JSX.Element => {
    if (!plegable)
      return (
        <>
          {nombre !== "Indicadores" && <Text style={s.subtitulo}>{nombre}</Text>}
          {contenido}
        </>
      )
    const visible = apartado === nombre
    return (
      <View style={s.division}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: visible }}
          onPress={() => elegir(visible ? null : nombre)}
          style={s.desplegar}
        >
          <Text style={s.nombrePanel}>{nombre}</Text>
          <View style={visible ? s.cerrar : s.abrir}>
            <Icono nombre="adelante" color={s.nombrePanel.color} tamano={16} />
          </View>
        </Pressable>
        {visible && <View style={s.panel}>{contenido}</View>}
      </View>
    )
  }
  // La fila que se mueve debe cambiar de sitio también en el editor.
  const orden = [
    ...borrador.indicadores,
    ...INDICADORES.filter((i) => !borrador.indicadores.includes(i)),
  ]
  return (
    <View style={s.contenido}>
      {desplegable || (
        <Text style={s.titulo} accessibilityRole="header">
          Configurar seguimiento
        </Text>
      )}
      {panel(
        "Indicadores",
        <>
          <Text style={s.tenue}>El cliente verá los indicadores en este orden.</Text>
          {orden.map((indicador, posicion) => {
            const visible = borrador.indicadores.includes(indicador)
            return (
              <View key={indicador} style={s.fila}>
                <Opcion
                  deshabilitada={bloqueado}
                  texto={NOMBRES[indicador]}
                  etiqueta={`${visible ? "Ocultar" : "Mostrar"} ${NOMBRES[indicador]}`}
                  elegida={visible}
                  pulsar={() =>
                    cambiar({
                      ...borrador,
                      indicadores: visible
                        ? borrador.indicadores.filter((i) => i !== indicador)
                        : [...borrador.indicadores, indicador],
                    })
                  }
                />
                {visible && (
                  <>
                    <Opcion
                      deshabilitada={bloqueado || posicion === 0}
                      texto="↑"
                      etiqueta={`Subir ${NOMBRES[indicador]}`}
                      pulsar={() => mover(indicador, -1)}
                    />
                    <Opcion
                      deshabilitada={bloqueado || posicion === borrador.indicadores.length - 1}
                      texto="↓"
                      etiqueta={`Bajar ${NOMBRES[indicador]}`}
                      pulsar={() => mover(indicador, 1)}
                    />
                  </>
                )}
              </View>
            )
          })}
          <View style={s.previa}>
            <Text style={s.subtitulo}>Vista previa del cliente</Text>
            <Text style={s.texto}>
              {borrador.indicadores.map((i) => NOMBRES[i]).join(" · ") ||
                "Sin indicadores visibles"}
            </Text>
          </View>
        </>,
      )}
      {panel(
        "Registros solicitados",
        <>
          {REGISTRABLES.map((indicador) => {
            const actual = borrador.registrosSolicitados.find((r) => r.indicador === indicador)
            return (
              <View key={indicador} style={s.bloque}>
                <Text style={s.texto}>{NOMBRES[indicador]}</Text>
                <View style={s.fila}>
                  {(["ninguna", "diaria", "semanal"] as const).map((opcion) => (
                    <Opcion
                      deshabilitada={bloqueado}
                      key={opcion}
                      texto={
                        opcion === "ninguna"
                          ? "No pedir"
                          : opcion === "diaria"
                            ? "Diario"
                            : "Semanal"
                      }
                      etiqueta={`${NOMBRES[indicador]}: ${opcion === "ninguna" ? "No pedir" : opcion === "diaria" ? "Diario" : opcion}`}
                      elegida={(actual?.frecuencia ?? "ninguna") === opcion}
                      pulsar={() => frecuencia(indicador, opcion)}
                    />
                  ))}
                </View>
                {actual?.frecuencia === "semanal" && (
                  <View style={s.fila}>
                    {DIAS.map((dia, n) => (
                      <Opcion
                        deshabilitada={bloqueado}
                        key={n}
                        texto={dia}
                        etiqueta={`${NOMBRES[indicador]}: día ${n + 1}`}
                        elegida={actual.diaSemana === n + 1}
                        pulsar={() =>
                          cambiar({
                            ...borrador,
                            registrosSolicitados: borrador.registrosSolicitados.map((r) =>
                              r.indicador === indicador ? { ...r, diaSemana: n + 1 } : r,
                            ),
                          })
                        }
                      />
                    ))}
                  </View>
                )}
              </View>
            )
          })}
        </>,
      )}
      {panel(
        "Objetivo de peso",
        <>
          <View style={s.fila}>
            {([null, "bajar", "mantener", "subir"] as const).map((direccion) => (
              <Opcion
                deshabilitada={bloqueado}
                key={direccion ?? "ninguno"}
                texto={direccion ?? "Sin objetivo"}
                elegida={
                  borrador.objetivoPeso?.direccion === direccion ||
                  (direccion === null && borrador.objetivoPeso === null)
                }
                pulsar={() =>
                  cambiar({
                    ...borrador,
                    objetivoPeso:
                      direccion === null
                        ? null
                        : { direccion, rangoKg: borrador.objetivoPeso?.rangoKg ?? null },
                  })
                }
              />
            ))}
          </View>
          {borrador.objetivoPeso && (
            <View style={s.fila}>
              <View style={s.mitad}>
                <Campo
                  editable={!bloqueado}
                  etiqueta="Rango mínimo (kg)"
                  value={minimo}
                  onChangeText={(t) => {
                    if (envioEnCurso.current) return
                    setMinimo(t)
                    setEstado("cambios")
                  }}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={s.mitad}>
                <Campo
                  editable={!bloqueado}
                  etiqueta="Rango máximo (kg)"
                  value={maximo}
                  onChangeText={(t) => {
                    if (envioEnCurso.current) return
                    setMaximo(t)
                    setEstado("cambios")
                  }}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          )}
        </>,
      )}
      {panel(
        "Pruebas prescritas",
        <>
          {borrador.pruebasPrescritas.map((prueba, indice) => (
            <View key={prueba.id} style={s.bloque}>
              <Campo
                editable={!bloqueado}
                etiqueta={`Nombre de prueba ${indice + 1}`}
                value={prueba.nombre}
                maxLength={60}
                onChangeText={(nombre) =>
                  cambiar({
                    ...borrador,
                    pruebasPrescritas: borrador.pruebasPrescritas.map((p) =>
                      p.id === prueba.id ? { ...p, nombre } : p,
                    ),
                  })
                }
              />
              <Campo
                editable={!bloqueado}
                etiqueta={`Unidad de prueba ${indice + 1}`}
                value={prueba.unidad}
                maxLength={12}
                onChangeText={(unidad) =>
                  cambiar({
                    ...borrador,
                    pruebasPrescritas: borrador.pruebasPrescritas.map((p) =>
                      p.id === prueba.id ? { ...p, unidad } : p,
                    ),
                  })
                }
              />
              <BotonSecundario
                deshabilitado={bloqueado}
                texto={`Quitar ${prueba.nombre || "prueba"}`}
                onPress={() =>
                  cambiar({
                    ...borrador,
                    pruebasPrescritas: borrador.pruebasPrescritas.filter((p) => p.id !== prueba.id),
                  })
                }
              />
            </View>
          ))}
          {borrador.pruebasPrescritas.length < 20 && (
            <BotonSecundario
              deshabilitado={bloqueado}
              texto="Añadir prueba pautada"
              onPress={() =>
                cambiar({
                  ...borrador,
                  pruebasPrescritas: [
                    ...borrador.pruebasPrescritas,
                    { id: randomUUID(), nombre: "", unidad: "" },
                  ],
                })
              }
            />
          )}
        </>,
      )}
      <Text style={s.tenue} accessibilityLiveRegion="polite">
        {estado === "guardando"
          ? "Guardando…"
          : estado === "cambios"
            ? "Cambios sin guardar"
            : estado === "conflicto"
              ? "Revisión obsoleta"
              : `Guardado · revisión ${borrador.revision}`}
      </Text>
      {error !== "" && <AvisoDeError mensaje={error} />}
      {estado === "conflicto" && (
        <BotonSecundario
          texto="Cargar versión guardada"
          onPress={() => {
            recargaSolicitada.current = true
            recargar()
          }}
        />
      )}
      <BotonPrincipal
        texto="Guardar seguimiento"
        ocupado={estado === "guardando" || estado === "conflicto"}
        onPress={() => void guardarAhora()}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenido: { gap: 12, padding: 16, backgroundColor: tema.superficie, borderRadius: 20 },
    desplegar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      minHeight: 44,
    },
    etiquetaPanel: { flex: 1, gap: 4 },
    abrir: { transform: [{ rotate: "90deg" }] },
    cerrar: { transform: [{ rotate: "-90deg" }] },
    plegado: {
      paddingHorizontal: 16,
      paddingVertical: 4,
      backgroundColor: tema.superficie,
      borderRadius: 14,
    },
    panel: { gap: 10, paddingBottom: 6 },
    division: { borderTopWidth: 1, borderTopColor: tema.borde, paddingTop: 6 },
    accion: { color: tema.acento, fontSize: 15, fontFamily: tema.fuenteSemi },
    pendiente: { color: tema.aviso, fontSize: 13, fontFamily: tema.fuenteSemi },
    nombrePanel: { color: tema.texto, fontSize: 16, fontFamily: tema.fuenteSemi, flexShrink: 1 },
    titulo: { color: tema.texto, fontFamily: tema.fuenteTitulo, fontSize: 24 },
    subtitulo: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 18 },
    texto: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 14 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    fila: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
    bloque: { gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: tema.borde },
    opcion: {
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      minHeight: 44,
      minWidth: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    opcionElegida: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    deshabilitada: { opacity: 0.6 },
    previa: { gap: 6, padding: 12, backgroundColor: tema.superficieAlta, borderRadius: 12 },
    mitad: { flex: 1, minWidth: 120 },
  }),
)
