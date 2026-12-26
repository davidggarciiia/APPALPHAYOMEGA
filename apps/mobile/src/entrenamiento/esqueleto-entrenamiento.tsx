import { View } from "react-native"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"

export function EsqueletoEntrenamiento({ hoy = false }: { hoy?: boolean }): React.JSX.Element {
  return (
    <GrupoEsqueletos>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={hoy ? "Cargando entrenamientos de hoy" : "Cargando entrenamientos"}
        style={{ gap: 24 }}
      >
        {hoy ? (
          <>
            <View style={{ gap: 12 }}>
              <View style={{ marginHorizontal: -20 }}>
                <Esqueleto alto={330} radio={0} />
              </View>
              <Esqueleto alto={36} ancho="42%" />
            </View>
            <View style={{ flexDirection: "row", gap: 4 }}>
              {Array.from({ length: 7 }, (_, i) => (
                <Esqueleto key={i} alto={68} estilo={{ flex: 1 }} />
              ))}
            </View>
          </>
        ) : (
          Array.from({ length: 5 }, (_, i) => <Esqueleto key={i} alto={72} radio={14} />)
        )}
      </View>
    </GrupoEsqueletos>
  )
}
