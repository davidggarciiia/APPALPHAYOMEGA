import { useMemo } from "react"
import { StyleSheet, Text, View } from "react-native"
import type { MedioFoto } from "@alpha-omega/shared"

import { Pulsable } from "../componentes/pulsable"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { espacio, crearEstilos } from "../tema"
import { ImagenPrivada } from "./comparador-fotos"
import type { ApiMedios } from "./medios-api"

import { agrupar, nombreDePose, parejaInicial } from "./poses"

function fecha(foto: MedioFoto): string {
  return `${fechaCorta(foto.fechaToma)} ${foto.fechaToma.slice(0, 4)}`
}

export function FotosProgreso({
  fotos,
  acceso,
  abrirGaleria,
  anadir,
  enPausa = false,
}: {
  enPausa?: boolean
  fotos: MedioFoto[]
  acceso: ApiMedios["acceso"]
  abrirGaleria: () => void
  anadir?: () => void
}): React.JSX.Element | null {
  const s = useEstilos()
  const pareja = useMemo(() => parejaInicial(agrupar(fotos)), [fotos])
  if (!pareja) return null
  const { primera, ultima } = pareja
  const pose = nombreDePose(primera)
  return (
    <View style={s.contenido}>
      <View style={s.par}>
        <View style={s.panel}>
          {enPausa ? (
            <View style={s.reserva} />
          ) : (
            <ImagenPrivada
              key={primera.id}
              medioId={primera.id}
              etiqueta={`Antes: ${pose}, ${fecha(primera)}`}
              acceso={acceso}
            />
          )}
          <View style={s.rotulo}>
            <Text style={s.etiqueta}>Antes</Text>
            <Text style={s.fecha}>{fecha(primera)}</Text>
          </View>
        </View>
        {ultima && (
          <View style={s.panel}>
            {enPausa ? (
              <View style={s.reserva} />
            ) : (
              <ImagenPrivada
                key={ultima.id}
                medioId={ultima.id}
                etiqueta={`Ahora: ${pose}, ${fecha(ultima)}`}
                acceso={acceso}
              />
            )}
            <View style={s.rotulo}>
              <Text style={[s.etiqueta, s.ahora]}>Ahora</Text>
              <Text style={s.fecha}>{fecha(ultima)}</Text>
            </View>
          </View>
        )}
      </View>
      {!ultima && <Text style={s.aviso}>Falta otra foto de la misma pose para comparar.</Text>}
      {ultima && primera.fechaToma === ultima.fechaToma && (
        <Text style={s.aviso}>Las dos fotos son del mismo día.</Text>
      )}
      <View style={s.acciones}>
        {anadir && (
          <Pulsable
            accessibilityRole="button"
            accessibilityLabel="Añadir fotos de progreso"
            onPress={anadir}
            style={[s.abrir, s.anadir]}
          >
            <Text style={s.textoAnadir}>Añadir fotos</Text>
          </Pulsable>
        )}
        <Pulsable
          accessibilityRole="button"
          accessibilityLabel="Ver galería de fotos"
          accessibilityHint={
            ultima
              ? `${pose}: antes ${fecha(primera)}, ahora ${fecha(ultima)}.${primera.fechaToma === ultima.fechaToma ? " Las dos fotos son del mismo día." : ""}`
              : `${pose}: una foto del ${fecha(primera)}; falta otra para comparar.`
          }
          onPress={abrirGaleria}
          style={s.abrir}
        >
          <Text style={s.textoAbrir}>Ver galería</Text>
        </Pulsable>
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { gap: espacio[8] },
    reserva: { width: "100%", aspectRatio: 3 / 4, backgroundColor: tema.hundido, borderRadius: 12 },
    par: { flexDirection: "row", gap: espacio[8] },
    panel: { flex: 1, minWidth: 0, gap: espacio[8] },
    rotulo: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: espacio[8],
      rowGap: 4,
    },
    etiqueta: { ...tipo.micro, color: tema.textoTenue },
    ahora: { color: tema.acento },
    fecha: { ...tipo.secundario },
    aviso: { ...tipo.secundario },
    acciones: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    anadir: { backgroundColor: tema.acentoSuave },
    textoAnadir: {
      ...tipo.secundario,
      fontFamily: tema.fuenteBoton,
      color: tema.acento,
      textAlign: "center",
    },
    abrir: {
      flexGrow: 1,
      flexBasis: 120,
      paddingHorizontal: 8,
      paddingVertical: 6,
      minHeight: 46,
      justifyContent: "center",
      alignItems: "center",
      marginTop: 6,
      backgroundColor: tema.superficieAlta,
      borderRadius: 24,
    },
    textoAbrir: { ...tipo.secundario, fontFamily: tema.fuenteBoton, color: tema.texto },
  }),
)
