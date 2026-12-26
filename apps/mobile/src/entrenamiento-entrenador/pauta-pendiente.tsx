import type { Prescripcion } from "@alpha-omega/shared"
import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { TecnicaEnLista } from "../catalogo-ejercicios/tecnica-en-lista"
import { useCatalogo } from "../catalogo-ejercicios/use-catalogo"
import { BotonSecundario } from "../componentes/formulario"
import { Hoja } from "../componentes/hoja"
import { detalleDeEjercicio } from "../entrenamiento/plan/modelo"
import { PautaDelDia } from "../entrenamiento/plan/rutina"
import { valoresDeFila } from "../entrenamiento/resultado"
import { crearEstilos } from "../tema"

/** Solo se monta al pulsar «Ver técnica». Consultar la pauta no lee el catálogo. */
function Tecnica({ id }: { id: string }): React.JSX.Element {
  const { leer } = useCatalogo()
  return <TecnicaEnLista ejercicio={{ id }} leer={leer} />
}

/** Se presenta la prescripción. El borrador pertenece exclusivamente al cliente. */
export function PautaPendiente({
  prescripcion,
}: {
  prescripcion: Prescripcion
}): React.JSX.Element {
  const s = useEstilos()
  const [id, seleccionar] = useState<string | null>(null)
  const [tecnica, mostrar] = useState(false)
  const ejercicio = prescripcion.ejercicios.find((e) => e.id === id)
  const detalle = ejercicio && detalleDeEjercicio(ejercicio)
  const total = prescripcion.ejercicios.reduce((n, e) => n + e.series.length, 0)
  return (
    <>
      <View style={s.resumen}>
        <Text style={s.titulo} accessibilityRole="header">
          Sesión prevista
        </Text>
        <Text style={s.cantidad}>{total === 1 ? "1 serie" : total + " series"}</Text>
      </View>
      <PautaDelDia
        prescripcion={prescripcion}
        accion="Ver series previstas"
        elegir={(fila) => {
          mostrar(false)
          seleccionar(fila.id)
        }}
      />
      {ejercicio && (
        <Hoja visible titulo={ejercicio.nombre} alCerrar={() => seleccionar(null)}>
          <View style={s.pauta}>
            {detalle && <Text style={s.cantidad}>{detalle}</Text>}
            {ejercicio.nota && <Text style={s.texto}>{ejercicio.nota}</Text>}
            {ejercicio.series.map((serie, indice) => (
              <View
                key={serie.id}
                style={s.serie}
                accessible
                accessibilityRole="text"
                accessibilityLabel={`Serie ${indice + 1} prevista, ${valoresDeFila(serie)}`}
              >
                <Text style={s.texto}>Serie {indice + 1}</Text>
                <Text style={s.valor}>{valoresDeFila(serie)}</Text>
              </View>
            ))}
            <BotonSecundario
              texto={tecnica ? "Ocultar técnica" : "Ver técnica"}
              onPress={() => mostrar(!tecnica)}
            />
            {tecnica && <Tecnica id={ejercicio.ejercicioId} />}
          </View>
        </Hoja>
      )}
    </>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    resumen: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 8,
    },
    titulo: { ...tipo.titulo, color: tema.texto },
    cantidad: { ...tipo.secundario, ...tipo.cifras, color: tema.acento },
    pauta: { gap: 12, paddingVertical: 6 },
    serie: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 8,
      paddingVertical: 12,
      borderTopColor: tema.borde,
      borderTopWidth: 1,
    },
    texto: { ...tipo.cuerpo, color: tema.textoSecundario },
    valor: { ...tipo.cuerpo, ...tipo.cifras, color: tema.texto, fontFamily: tema.fuenteBoton },
  }),
)
