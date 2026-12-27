import { useMemo, useState } from "react"
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import type { MedioFoto } from "@alpha-omega/shared"
import { Buscador } from "../componentes/buscador"
import { Hoja } from "../componentes/hoja"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, useTema } from "../tema"
import type { Grupo } from "./poses"

const LOTE = 12
const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
]
const normal = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()

function buscar(fotos: MedioFoto[], texto: string): MedioFoto[] {
  const q = normal(texto)
  if (!q) return fotos
  const partes = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/.exec(q)
  if (partes) {
    const [, d, m, a] = partes
    return fotos.filter(
      ({ fechaToma }) =>
        Number(fechaToma.slice(8)) === Number(d) &&
        Number(fechaToma.slice(5, 7)) === Number(m) &&
        (!a || fechaToma.slice(0, 4).endsWith(a)),
    )
  }
  if (/^\d{4}-/.test(q)) return fotos.filter((f) => f.fechaToma.startsWith(q))
  const palabras = q.split(/\s+/)
  return fotos.filter((foto) => {
    const [ano, mes, dia] = foto.fechaToma.split("-")
    const nombreMes = MESES[Number(mes) - 1]!
    const autor = normal(foto.autor.nombre)
    return palabras.every((p) =>
      /^\d+$/.test(p)
        ? Number(dia) === Number(p) || (p.length >= 3 && ano!.startsWith(p))
        : nombreMes.startsWith(p) || autor.includes(p),
    )
  })
}

export function SelectorFechaFoto({
  grupo,
  hueco,
  elegida,
  ocupada,
  cerrar,
  elegir,
}: {
  grupo: Grupo
  hueco: "primera" | "segunda"
  elegida: string
  ocupada: string
  cerrar: () => void
  elegir: (id: string) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { degradadoOro, tema } = useTema()
  const [texto, escribir] = useState("")
  const [pagina, ir] = useState(0)
  const fotos = useMemo(() => [...grupo.fotos].reverse(), [grupo])
  const filtradas = useMemo(() => buscar(fotos, texto), [fotos, texto])
  const larga = fotos.length > LOTE
  const ultimo = Math.max(0, Math.ceil(filtradas.length / LOTE) - 1)
  const actual = Math.min(pagina, ultimo)
  const inicio = actual * LOTE
  const opciones = (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={`Opciones de la ${hueco} foto`}
      {...(Platform.OS === "web" ? { dataSet: { confirmacion: "manual" } } : {})}
      style={s.fechas}
    >
      {filtradas.slice(inicio, inicio + LOTE).map((f) => {
        const opcion = grupo.rotulos.get(f.id)!
        const marcada = f.id === elegida
        const enUso = f.id === ocupada
        const retirada = f.estado === "eliminado" || f.estado === "eliminando"
        return (
          <Pressable
            key={f.id}
            accessibilityRole="radio"
            aria-checked={marcada}
            accessibilityLabel={retirada ? `${opcion.accesible}, foto retirada` : opcion.accesible}
            accessibilityState={{ checked: marcada, disabled: enUso }}
            disabled={enUso}
            onPress={() => {
              cerrar()
              elegir(f.id)
            }}
            style={[s.fecha, marcada && [s.fechaElegida, degradadoOro], enUso && s.fechaOcupada]}
          >
            <Text style={[s.textoFecha, marcada && s.textoFechaElegida]}>{opcion.texto}</Text>
            {enUso && <Text style={s.autor}>Ya elegida en la otra foto</Text>}
            {retirada && (
              <Text style={[s.autor, marcada && s.textoFechaElegida]}>Foto retirada</Text>
            )}
          </Pressable>
        )
      })}
    </View>
  )
  return (
    <Hoja
      visible
      titulo={`Fecha de la ${hueco} foto`}
      alCerrar={cerrar}
      anchoMaximo={500}
      listaPropia={larga}
    >
      {larga ? (
        <View style={s.menu}>
          <Buscador
            texto={texto}
            cambiar={(t) => {
              ir(0)
              escribir(t)
            }}
            etiqueta="Buscar por fecha o autor"
            placeholder="Día, mes o autor"
            maximo={80}
          />
          {filtradas.length === 0 ? (
            <Text style={s.vacio} accessibilityLiveRegion="polite">
              No hay fotos que coincidan.
            </Text>
          ) : (
            <>
              <View style={s.navegacion}>
                <Pulsable
                  accessibilityLabel="Fechas más recientes"
                  style={s.boton}
                  disabled={actual === 0}
                  onPress={() => ir(actual - 1)}
                >
                  <Icono
                    nombre="atras"
                    color={actual === 0 ? tema.textoTenue : tema.acento}
                    tamano={20}
                  />
                </Pulsable>
                <Text style={s.cuenta} accessibilityLiveRegion="polite">
                  {filtradas.length === 1
                    ? "1 foto"
                    : `${inicio + 1}–${Math.min(inicio + LOTE, filtradas.length)} de ${filtradas.length}`}
                </Text>
                <Pulsable
                  accessibilityLabel="Fechas anteriores"
                  style={s.boton}
                  disabled={actual === ultimo}
                  onPress={() => ir(actual + 1)}
                >
                  <Icono
                    nombre="adelante"
                    color={actual === ultimo ? tema.textoTenue : tema.acento}
                    tamano={20}
                  />
                </Pulsable>
              </View>
              <ScrollView key={actual} keyboardShouldPersistTaps="handled" style={s.lista}>
                {opciones}
              </ScrollView>
            </>
          )}
        </View>
      ) : (
        opciones
      )}
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    menu: { flex: 1, minHeight: 0 },
    lista: { flex: 1 },
    navegacion: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      marginVertical: 6,
    },
    cuenta: {
      flexShrink: 1,
      fontSize: 14,
      fontFamily: tema.fuenteSemi,
      color: tema.textoSecundario,
      textAlign: "center",
      fontVariant: ["tabular-nums"],
    },
    boton: { borderRadius: 22, alignItems: "center", justifyContent: "center" },
    vacio: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 16,
      paddingVertical: 20,
    },
    autor: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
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
  }),
)
