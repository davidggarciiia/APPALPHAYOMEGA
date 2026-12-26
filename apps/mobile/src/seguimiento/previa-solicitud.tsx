import { useState } from "react"
import { Image, StyleSheet, Text, View } from "react-native"
import { FechaAgendaSchema } from "@alpha-omega/shared"
import { BotonEnlace, BotonPrincipal, BotonSecundario, Campo } from "../componentes/formulario"
import { hoyAgenda } from "../entrenamiento/fechas"
import { crearEstilos, espacio, radio } from "../tema"
import { fechaLocalFoto, normalizarFechaFoto } from "./estado-fotos"
import type { FotoPreparada } from "./preparar-foto"
import { usePrivacidadFotos } from "./privacidad-fotos"

export function PreviaSolicitud({
  foto,
  nombre,
  compartir,
  galeria,
  ocupado,
  enviar,
  repetir,
  descartar,
}: {
  foto: FotoPreparada
  nombre: string
  compartir?: string
  galeria: boolean
  ocupado: boolean
  enviar: (fecha: string) => void
  repetir: () => void
  descartar: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const [fecha, cambiar] = useState(() => fechaLocalFoto(hoyAgenda()))
  const [error, avisar] = useState("")
  const { ocultas, alternar } = usePrivacidadFotos(true)
  function confirmar() {
    const toma = normalizarFechaFoto(fecha)
    if (!FechaAgendaSchema.safeParse(toma).success || toma > hoyAgenda()) {
      avisar("Indica una fecha real de hoy o anterior, en formato DD/MM/AAAA.")
      return
    }
    enviar(toma)
  }
  return (
    <View style={s.grupo}>
      {ocultas ? (
        <BotonSecundario texto="Mostrar vista previa" onPress={alternar} />
      ) : (
        <>
          <Image
            accessible
            accessibilityRole="image"
            accessibilityLabel={`Vista previa de la foto de ${nombre}`}
            source={{ uri: foto.uri }}
            resizeMode="contain"
            style={[s.previa, { aspectRatio: foto.alto > 0 ? foto.ancho / foto.alto : 0.75 }]}
          />
          {galeria && (
            <>
              <Campo
                etiqueta="Fecha de la foto"
                placeholder="DD/MM/AAAA"
                value={fecha}
                maxLength={10}
                editable={!ocupado}
                error={error || undefined}
                onChangeText={(t) => {
                  avisar("")
                  cambiar(t)
                }}
              />
              <Text style={s.tenue}>
                Si la hiciste otro día, indica cuándo para compararla en el orden correcto.
              </Text>
            </>
          )}
          {compartir && <Text style={s.tenue}>{compartir}</Text>}
          <BotonPrincipal
            texto={compartir ? "Guardar y compartir" : "Usar esta"}
            etiquetaAccesible={
              compartir
                ? `Guardar y compartir foto de ${nombre}`
                : `Usar esta foto de ${nombre} y enviarla`
            }
            ocupado={ocupado}
            onPress={confirmar}
            sinMargen
          />
          <BotonSecundario
            texto="Repetir"
            etiquetaAccesible={`Repetir la foto de ${nombre}`}
            deshabilitado={ocupado}
            onPress={repetir}
            sinMargen
          />
        </>
      )}
      <BotonEnlace
        texto="Descartar vista previa"
        etiquetaAccesible={`Descartar vista previa de ${nombre}`}
        deshabilitado={ocupado}
        onPress={descartar}
      />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: espacio[8] },
    tenue: tipo.secundario,
    previa: {
      width: "100%",
      maxHeight: 360,
      borderRadius: radio.campo,
      backgroundColor: tema.hundido,
    },
  }),
)
