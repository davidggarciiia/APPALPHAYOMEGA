import { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import type { DefinicionPrueba, MetricaDePrueba } from "@alpha-omega/shared"

import { Campo } from "../componentes/formulario"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { Fila, Tarjeta, Titulo } from "../entrenamiento/plan/piezas"
import { Opciones } from "../entrenamiento/sesion/controles"
import { alto, crearEstilos, radio } from "../tema"
import {
  CAMPO_PRUEBA_VACIO,
  cooperConRitmo,
  marcaDePrueba,
  resultadoPrueba,
  unidadDeFicha,
  type CampoPrueba,
} from "./valoracion-modelo"

/** Un resultado de una visita anterior para la misma definición. Solo se muestra. */
export type ReferenciaPrueba = {
  definicionId: string
  fecha: string
  valores: Record<string, number>
}

const ESTADOS = [
  { valor: "pendiente", texto: "Pendiente" },
  { valor: "registrado", texto: "Registrar resultado" },
  { valor: "noRealizado", texto: "No realizada" },
] as const

/** «Dominadas · Agarre prono»: dos variantes con el mismo nombre no se confunden. */
const tituloDe = (d: DefinicionPrueba): string => [d.nombre, d.variante].filter(Boolean).join(" · ")

/** La principal primero; el resto en el orden de la definición. */
const ordenadas = (metricas: MetricaDePrueba[]): MetricaDePrueba[] => [
  ...metricas.filter((m) => m.principal),
  ...metricas.filter((m) => !m.principal),
]

const EJEMPLOS: Record<string, string> = { "min:seg": "12:00", "min:seg/km": "5:08", km: "2,475" }

function resumenDe(d: DefinicionPrueba, campo: CampoPrueba): string {
  const resultado = resultadoPrueba(d, campo)
  if ("error" in resultado) return "Por completar"
  if (resultado.estado === "pendiente") return "Pendiente"
  if (resultado.estado === "noRealizado") return "No realizada"
  const principal = d.metricas.find((m) => m.principal)
  const marca = principal
    ? marcaDePrueba(d, principal, resultado.valores[principal.clave]!)
    : "Observada"
  return resultado.protocoloCompleto ? marca : `${marca} · Parcial`
}

/** «Anterior · 12 mar 2026: 31 reps», de la visita más reciente que tenga la principal. */
function referenciaDe(d: DefinicionPrueba, referencias: ReferenciaPrueba[]): string | null {
  const principal = d.metricas.find((m) => m.principal)
  if (!principal) return null
  let ultima: ReferenciaPrueba | null = null
  for (const r of referencias) {
    if (r.definicionId !== d.id || typeof r.valores[principal.clave] !== "number") continue
    if (ultima === null || r.fecha > ultima.fecha) ultima = r
  }
  if (ultima === null) return null
  const fecha = `${fechaCorta(ultima.fecha)} ${ultima.fecha.slice(0, 4)}`
  return `Anterior · ${fecha}: ${marcaDePrueba(d, principal, ultima.valores[principal.clave]!)}`
}

type Edicion = {
  titulo: string
  campo: CampoPrueba
  poner: (cambio: Partial<CampoPrueba>) => void
  bloqueado: boolean
}

// La ficha inicial recoge estado y protocolo en una sola elección explícita.
const OPCIONES_FICHA = [
  { texto: "Completa", estado: "registrado", protocoloCompleto: true },
  { texto: "Parcial", estado: "registrado", protocoloCompleto: false },
  { texto: "No realizada", estado: "noRealizado" },
  { texto: "Pendiente", estado: "pendiente" },
] as const

function EstadoFicha({ titulo, campo, poner, bloqueado }: Edicion): React.JSX.Element {
  const s = useEstilos()
  return (
    <View
      style={s.opciones}
      accessibilityRole="radiogroup"
      accessibilityLabel={`Estado de ${titulo}`}
    >
      {OPCIONES_FICHA.map(({ texto, ...opcion }) => {
        const activa =
          campo.estado === opcion.estado &&
          (opcion.estado !== "registrado" || campo.protocoloCompleto === opcion.protocoloCompleto)
        return (
          <Pressable
            key={texto}
            accessibilityRole="radio"
            accessibilityLabel={`${texto} — ${titulo}`}
            accessibilityState={{ checked: activa, disabled: bloqueado }}
            aria-checked={activa}
            style={[s.opcion, activa && s.activa]}
            disabled={bloqueado}
            onPress={() => poner(opcion)}
          >
            <Text style={[s.textoOpcion, activa && s.seleccion]}>{texto}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Un campo por métrica, protocolo completo, fecha si fue otro día y notas. */
function Resultado({
  definicion,
  ficha,
  titulo,
  campo,
  poner,
  bloqueado,
}: Edicion & { definicion: DefinicionPrueba; ficha: boolean }): React.JSX.Element {
  const s = useEstilos()
  const metricas = ordenadas(definicion.metricas)
  if (cooperConRitmo(definicion))
    metricas.sort((a, b) => Number(b.clave === "duracion") - Number(a.clave === "duracion"))
  return (
    <>
      {metricas.length > 0 && (
        <View style={ficha && s.metricas}>
          {metricas.map((m) => {
            const unidad = unidadDeFicha(definicion, m)
            const tiempo = unidad.startsWith("min:seg")
            const etiqueta =
              unidad === "palier"
                ? m.nombre
                : `${unidad === "min:seg/km" ? "Ritmo medio" : m.nombre} (${unidad})`
            return (
              <View key={m.clave} style={ficha && s.metrica}>
                <Campo
                  etiqueta={m.opcional ? `${etiqueta} · opcional` : etiqueta}
                  accessibilityLabel={`${titulo}: ${etiqueta}${m.opcional ? ", opcional" : ""}`}
                  value={campo.valores[m.clave] ?? ""}
                  placeholder={EJEMPLOS[unidad] ?? "Sin dato"}
                  editable={!bloqueado}
                  keyboardType={tiempo ? "numbers-and-punctuation" : "decimal-pad"}
                  maxLength={tiempo ? 9 : 8}
                  onChangeText={(texto) =>
                    poner({ valores: { ...campo.valores, [m.clave]: texto } })
                  }
                />
              </View>
            )
          })}
        </View>
      )}
      {!ficha && (
        <>
          <Text style={s.etiqueta}>Protocolo completo</Text>
          <Opciones
            etiqueta={`Protocolo completo de ${titulo}`}
            opciones={[
              { valor: "si", texto: "Sí", accesible: `Protocolo completo: sí — ${titulo}` },
              { valor: "no", texto: "No", accesible: `Protocolo completo: no — ${titulo}` },
            ]}
            valor={campo.protocoloCompleto === null ? null : campo.protocoloCompleto ? "si" : "no"}
            cambiar={(valor) => poner({ protocoloCompleto: valor === "si" })}
            deshabilitado={bloqueado}
          />
        </>
      )}
      <Campo
        etiqueta="Fecha si se hizo otro día (AAAA-MM-DD)"
        accessibilityLabel={`${titulo}: fecha si se hizo otro día (AAAA-MM-DD)`}
        value={campo.fecha}
        placeholder="Día de la visita"
        editable={!bloqueado}
        maxLength={10}
        onChangeText={(fecha) => poner({ fecha })}
      />
      <Campo
        etiqueta={definicion.observacional ? "Observaciones" : "Notas"}
        accessibilityLabel={`${titulo}: ${definicion.observacional ? "observaciones" : "notas"}`}
        placeholder={definicion.observacional ? "Describe el movimiento observado" : "Notas"}
        accessibilityHint="El cliente verá estas notas al publicar."
        value={campo.notas}
        editable={!bloqueado}
        multiline
        maxLength={500}
        onChangeText={(notas) => poner({ notas })}
      />
      <Text style={s.tenue}>El cliente verá estas notas al publicar.</Text>
    </>
  )
}

function NoRealizada({ titulo, campo, poner, bloqueado }: Edicion): React.JSX.Element {
  const s = useEstilos()
  return (
    <>
      <Campo
        etiqueta="Motivo (opcional)"
        accessibilityLabel={`${titulo}: motivo (opcional)`}
        accessibilityHint="El cliente verá el motivo al publicar."
        value={campo.motivo}
        editable={!bloqueado}
        maxLength={200}
        onChangeText={(motivo) => poner({ motivo })}
      />
      <Text style={s.tenue}>El cliente verá el motivo al publicar.</Text>
    </>
  )
}

function Prueba({
  definicion: d,
  ficha,
  campo,
  referencia,
  cambiar,
  bloqueado,
}: {
  definicion: DefinicionPrueba
  ficha: boolean
  campo: CampoPrueba
  referencia: string | null
  cambiar: (campo: CampoPrueba) => void
  bloqueado: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const [abierta, abrir] = useState(false)
  const titulo = tituloDe(d)
  const detalles = [
    d.duracionPrescritaS === null ? null : `${d.duracionPrescritaS} s`,
    d.instrumento,
  ]
    .filter(Boolean)
    .join(" · ")
  // Cambiar de estado conserva lo escrito: lo que no corresponde no se guarda.
  const poner = (cambio: Partial<CampoPrueba>): void => cambiar({ ...campo, ...cambio })
  const edicion: Edicion = { titulo, campo, poner, bloqueado }
  const resumen = ficha ? resumenDe(d, campo) : ""
  return (
    <View style={s.prueba}>
      {ficha ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={titulo}
          accessibilityValue={{ text: resumen }}
          accessibilityState={{ expanded: abierta, disabled: bloqueado }}
          disabled={bloqueado}
          onPress={() => abrir(!abierta)}
          style={({ pressed }) => [s.cabecera, pressed && s.pulsada]}
        >
          <Text style={[s.nombre, s.flex]}>{titulo}</Text>
          <Text style={[s.tenue, s.marca, campo.estado === "registrado" && s.seleccion]}>
            {resumen}
          </Text>
          <Text style={s.signo}>{abierta ? "−" : "+"}</Text>
        </Pressable>
      ) : (
        <Text style={s.nombre} accessibilityRole="header">
          {titulo}
        </Text>
      )}
      {(!ficha || abierta) && (
        <>
          {detalles !== "" && <Text style={s.tenue}>{detalles}</Text>}
          {d.protocolo ? <Text style={s.tenue}>{`Protocolo: ${d.protocolo}`}</Text> : null}
          {referencia ? <Text style={s.referencia}>{referencia}</Text> : null}
          <View style={s.estado}>
            {ficha ? (
              <EstadoFicha {...edicion} />
            ) : (
              <Opciones
                etiqueta={`Estado de ${titulo}`}
                opciones={ESTADOS.map((e) => ({ ...e, accesible: `${e.texto} — ${titulo}` }))}
                valor={campo.estado}
                cambiar={(estado) => poner({ estado })}
                deshabilitado={bloqueado}
              />
            )}
          </View>
          {campo.estado === "registrado" && <Resultado definicion={d} ficha={ficha} {...edicion} />}
          {campo.estado === "noRealizado" && <NoRealizada {...edicion} />}
        </>
      )}
    </View>
  )
}

function grupoDe(d: DefinicionPrueba): string {
  if (d.observacional) return "Movilidad"
  if (d.tipo === "cooper" || d.nombre === "Course navette") return "Resistencia"
  if (d.tipo !== "personalizada" || d.nombre === "Plancha") return "Fuerza"
  return "Otras pruebas"
}

/**
 * Pruebas físicas de la visita. Controlado: cada cambio devuelve el campo
 * completo. «Pendiente» no escribe nada; la referencia anterior solo se lee.
 */
export function BloquePruebas({
  definiciones,
  campos,
  referencias,
  cambiar,
  bloqueado,
}: {
  definiciones: DefinicionPrueba[]
  campos: Record<string, CampoPrueba>
  referencias: ReferenciaPrueba[]
  cambiar: (id: string, campo: CampoPrueba) => void
  bloqueado: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const ficha = definiciones.some((d) => d.observacional || cooperConRitmo(d))
  const grupos = ficha ? ["Fuerza", "Movilidad", "Resistencia", "Otras pruebas"] : ["Pruebas"]
  return (
    <View style={s.grupo}>
      {ficha && (
        <Text style={s.tenue}>
          Abre las pruebas de hoy. Puedes guardar el borrador y retomar las pendientes otro día.
        </Text>
      )}
      {grupos.map((nombre) => {
        const pruebas = ficha ? definiciones.filter((d) => grupoDe(d) === nombre) : definiciones
        if (ficha && !pruebas.length) return null
        const hechas = pruebas.filter((d) => {
          const campo = campos[d.id]
          return campo?.estado === "registrado" && !("error" in resultadoPrueba(d, campo))
        }).length
        return (
          <View style={s.seccion} key={nombre}>
            <Titulo grande={ficha} derecha={ficha ? `${hechas} de ${pruebas.length}` : null}>
              {nombre}
            </Titulo>
            {pruebas.length === 0 ? (
              <Text style={s.tenue}>Esta visita no tiene pruebas en su plantilla.</Text>
            ) : (
              <Tarjeta>
                {pruebas.map((d, n) => (
                  <Fila key={d.id} primera={n === 0}>
                    <Prueba
                      definicion={d}
                      ficha={ficha}
                      campo={campos[d.id] ?? CAMPO_PRUEBA_VACIO}
                      referencia={referenciaDe(d, referencias)}
                      cambiar={(campo) => cambiar(d.id, campo)}
                      bloqueado={bloqueado}
                    />
                  </Fila>
                ))}
              </Tarjeta>
            )}
          </View>
        )
      })}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 20 },
    seccion: { gap: 12 },
    flex: { flex: 1 },
    cabecera: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: alto.tactil },
    pulsada: { opacity: 0.7 },
    marca: { maxWidth: "42%", textAlign: "right", fontVariant: ["tabular-nums"] },
    signo: { fontFamily: tema.fuenteSemi, color: tema.acento, fontSize: 22 },
    opciones: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    opcion: {
      flexBasis: "45%",
      flexGrow: 1,
      minHeight: alto.tactil,
      borderRadius: radio.campo,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      justifyContent: "center",
      alignItems: "center",
      padding: 4,
    },
    activa: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoOpcion: {
      color: tema.texto,
      fontSize: 14,
      fontFamily: tema.fuenteSemi,
      textAlign: "center",
    },
    seleccion: { color: tema.acento, fontFamily: tema.fuenteBoton },
    metricas: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, alignItems: "flex-end" },
    metrica: { flexBasis: 140, flexGrow: 1, minWidth: 0 },
    prueba: { flex: 1, minWidth: 0, gap: 4 },
    nombre: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 16 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    referencia: { color: tema.textoSecundario, fontFamily: tema.fuenteSemi, fontSize: 14 },
    estado: { marginTop: 8 },
    etiqueta: {
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 15,
      marginTop: 16,
      marginBottom: 8,
    },
  }),
)
