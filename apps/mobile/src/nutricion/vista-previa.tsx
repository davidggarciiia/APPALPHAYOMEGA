import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { HojaNutricion } from "./hoja-nutricion"
import type { DocumentoDieta } from "@alpha-omega/shared"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, espacio } from "../tema"
import { DocumentoVisible } from "./vista-dieta"

export function ContenidoConsulta({ documento }: { documento: DocumentoDieta }): React.JSX.Element {
  const s = useEstilos()
  return (
    <>
      {documento.registroComidas === false && (
        <Text style={s.detalle}>Comidas solo para consulta</Text>
      )}
      {documento.nota && <Text style={s.texto}>{documento.nota}</Text>}
      <DocumentoVisible documento={documento} />
      {!!documento.suplementos?.length && (
        <View style={s.grupo}>
          <Text style={s.seccion} accessibilityRole="header">
            Suplementos
          </Text>
          {documento.suplementos.map(({ nombre, dosis }, i) => (
            <Text style={s.texto} key={i}>
              {[nombre, dosis].filter(Boolean).join(" · ")}
            </Text>
          ))}
        </View>
      )}
    </>
  )
}

/** Solo lectura. La vista del cliente no recibe controles de registro ni el cálculo interno. */
export function VistaPrevia({
  preparar,
}: {
  preparar: () => DocumentoDieta | null
}): React.JSX.Element {
  const s = useEstilos()
  const [documento, setDocumento] = useState<DocumentoDieta | null>(null)
  const cerrar = () => setDocumento(null)
  return (
    <>
      <Pulsable style={s.abrir} onPress={() => setDocumento(preparar())}>
        <Text style={s.enlace}>Vista previa</Text>
      </Pulsable>
      {documento && (
        <HojaNutricion
          titulo="Vista del cliente"
          cerrar={cerrar}
          etiquetaCierre="Cerrar vista previa"
        >
          <Text accessibilityRole="header" aria-level={1} style={s.titulo}>
            {documento.nombre}
          </Text>
          <Text style={s.detalle}>Este borrador aún no está publicado.</Text>
          <ContenidoConsulta documento={documento} />
        </HojaNutricion>
      )}
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    abrir: { alignItems: "center", justifyContent: "center" },
    enlace: { ...tipo.fila, color: tema.acento },
    titulo: {
      ...tipo.tituloPantalla,
      fontFamily: tema.fuentePortada,
      lineHeight: 46,
      color: tema.texto,
    },
    seccion: { ...tipo.seccion, color: tema.texto },
    detalle: tipo.secundario,
    texto: { ...tipo.cuerpo, color: tema.texto },
    grupo: { gap: espacio[8] },
  }),
)
