import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { DefinicionCorporalSchema, type DefinicionCorporal } from "@alpha-omega/shared"
import { AvisoDeError, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { useSalidaProtegida } from "../componentes/salida-protegida"
import { Chips } from "../entrenamiento/sesion/controles"
import { crearEstilos } from "../tema"

export type Lado = "ninguna" | "izquierda" | "derecha"
export const LADOS: ReadonlyArray<{ valor: Lado; texto: string }> = [
  { valor: "ninguna", texto: "Ninguna" },
  { valor: "izquierda", texto: "Izquierda" },
  { valor: "derecha", texto: "Derecha" },
]

const normalizar = (valor: string | null) => (valor ?? "").trim().toLowerCase().replace(/\s+/g, " ")

function revisar(
  nombres: string[],
  corporales: DefinicionCorporal[],
  base: Omit<DefinicionCorporal, "nombre" | "id">,
): string {
  const quedan = 60 - corporales.length
  if (nombres.length > quedan)
    return quedan === 1 ? "Queda un campo disponible." : `Quedan ${quedan} campos disponibles.`
  if (/[<>]/.test([base.instrumento, base.protocolo, ...nombres].join("")))
    return "Escribe los textos sin los signos < y >."
  const vistos = new Set<string>()
  for (const nombre of nombres) {
    if (nombre.length > 60) return "Cada nombre puede tener hasta 60 caracteres."
    const clave = normalizar(nombre)
    if (vistos.has(clave)) return `Nombre repetido «${nombre}». Escribe cada punto una sola vez.`
    vistos.add(clave)
    const existe = corporales.find(
      (d) =>
        d.magnitud === base.magnitud &&
        normalizar(d.nombre) === clave &&
        d.lateralidad === base.lateralidad &&
        normalizar(d.instrumento) === normalizar(base.instrumento) &&
        normalizar(d.protocolo) === normalizar(base.protocolo),
    )
    if (existe)
      return existe.activa
        ? `«${nombre}» ya está en la plantilla. Puedes editarlo por separado.`
        : `«${nombre}» está inactivo. Reactívalo en la plantilla para conservar su historia.`
  }
  return ""
}

export function LoteCorporal({
  bloque,
  corporales,
  sinGuardar,
  nuevoId,
  aplicar,
  cancelar,
}: {
  bloque: "medidas" | "pliegues"
  corporales: DefinicionCorporal[]
  sinGuardar: boolean
  nuevoId: () => string
  aplicar: (puntos: DefinicionCorporal[]) => void
  cancelar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const pliegues = bloque === "pliegues"
  const tipo = pliegues ? "pliegue" : "perímetro"
  const inicial = pliegues ? "Plicómetro" : ""
  const [texto, setTexto] = useState("")
  const [lado, setLado] = useState<Lado>("ninguna")
  const [instrumento, setInstrumento] = useState(inicial)
  const [protocolo, setProtocolo] = useState("")
  const [error, setError] = useState("")
  const cambiado = texto !== "" || lado !== "ninguna" || instrumento !== inicial || protocolo !== ""
  const { proteger, proteccion } = useSalidaProtegida(cambiado || sinGuardar)
  const nombres = texto
    .split(/[,;\r\n]/)
    .map((n) => n.trim())
    .filter(Boolean)
  const base: Omit<DefinicionCorporal, "nombre" | "id"> = {
    bloque,
    magnitud: pliegues ? "pliegue" : "perimetro",
    unidad: pliegues ? "mm" : "cm",
    version: 1,
    activa: true,
    zona: null,
    lateralidad: lado === "ninguna" ? null : lado,
    instrumento: instrumento.trim() || null,
    protocolo: protocolo.trim() || null,
  }
  const aviso = revisar(nombres, corporales, base)
  const enviar = () => {
    if (!nombres.length || aviso) return
    const puntos = nombres.map((nombre) => ({ ...base, nombre, id: nuevoId() }))
    if (puntos.some((d) => !DefinicionCorporalSchema.safeParse(d).success))
      return setError("Revisa los nombres y los datos comunes antes de añadirlos.")
    aplicar(puntos)
  }
  return (
    <View style={s.grupo}>
      {proteccion}
      <View style={s.titular}>
        <Text style={s.ceja}>Plantilla de valoración</Text>
        <Text accessibilityRole="header" style={s.titulo}>
          {pliegues ? "Pliegues" : "Perímetros"}
        </Text>
        <Text style={s.nota}>
          Escribe o pega un nombre por línea, o sepáralos con comas. Mantendremos el orden de la
          toma.
        </Text>
      </View>
      <View>
        <Campo
          etiqueta={`Nombres de los ${tipo}s`}
          value={texto}
          onChangeText={(t) => {
            setTexto(t)
            setError("")
          }}
          multiline
          autoCorrect={false}
          style={s.lista}
        />
        {aviso !== "" ? (
          <AvisoDeError mensaje={aviso} />
        ) : (
          <Text
            style={s.cuenta}
            accessibilityLiveRegion="polite"
          >{`${nombres.length} ${tipo}${nombres.length === 1 ? "" : "s"} · ${base.unidad}`}</Text>
        )}
      </View>
      <View style={s.comunes}>
        <Text style={s.label}>Lateralidad</Text>
        <Chips
          etiqueta="Lateralidad"
          opciones={LADOS}
          elegidas={[lado]}
          cambiar={([valor]) => valor && setLado(valor)}
        />
        <Campo
          etiqueta="Instrumento (opcional)"
          value={instrumento}
          onChangeText={setInstrumento}
          maxLength={80}
        />
        <Campo
          etiqueta="Protocolo (opcional)"
          value={protocolo}
          onChangeText={setProtocolo}
          maxLength={300}
          multiline
        />
        <Text style={s.nota}>
          Estos datos se aplican a todo el grupo. Podrás ajustar cada punto antes de guardar.
        </Text>
      </View>
      {error !== "" && <AvisoDeError mensaje={error} />}
      <View>
        <BotonPrincipal
          texto="Añadir a la plantilla"
          deshabilitado={!!aviso || !nombres.length}
          onPress={enviar}
        />
        <BotonSecundario
          texto="Cancelar"
          onPress={() => (cambiado ? proteger(cancelar) : cancelar())}
        />
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: 18 },
    titular: { gap: 6 },
    ceja: { ...tipo.micro, color: tema.acento },
    titulo: { ...tipo.tituloPantalla, color: tema.texto },
    nota: { ...tipo.secundario },
    lista: { minHeight: 108, textAlignVertical: "top" },
    cuenta: { ...tipo.fila, color: tema.acento, marginTop: 8 },
    comunes: { padding: 14, backgroundColor: tema.suave, borderRadius: 16, gap: 6 },
    label: { ...tipo.fila, color: tema.texto },
  }),
)
