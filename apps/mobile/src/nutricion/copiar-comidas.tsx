import { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, espacio, radio, useTema } from "../tema"
import type { TipoEditable } from "./editor-modelo"

export function CopiarComidas({
  tipos,
  destino,
  alCopiar,
}: {
  tipos: TipoEditable[]
  destino: TipoEditable
  alCopiar: (seleccion: string[]) => void
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const [mostrar, setMostrar] = useState(false)
  const [elegidas, setElegidas] = useState<string[]>([])
  const disponibles = tipos.filter((t) => t.id !== destino.id && t.comidas.length > 0)
  const huecos = 10 - destino.comidas.length
  if (disponibles.length === 0 || huecos === 0) return null
  const seleccion = disponibles
    .flatMap((t) => t.comidas.map((c) => c.id))
    .filter((id) => elegidas.includes(id))
  const bloqueado = seleccion.length === 0 || seleccion.length > huecos
  const cerrar = () => {
    setMostrar(false)
    setElegidas([])
  }
  return (
    <View style={s.grupo}>
      <Pulsable
        accessibilityLabel={`Copiar comidas a ${destino.nombre || "este día"}`}
        accessibilityState={{ expanded: mostrar }}
        style={s.enlace}
        onPress={() => (mostrar ? cerrar() : setMostrar(true))}
      >
        <Text style={s.acento}>{mostrar ? "Cancelar copia" : "Copiar comidas de otro día"}</Text>
      </Pulsable>
      {mostrar && (
        <View style={s.panel}>
          <Text style={s.detalle}>
            Se añadirán al final. Podrás editarlas por separado y conservarás el objetivo de este
            día.
          </Text>
          {disponibles.map((tipo) => (
            <View key={tipo.id}>
              <Text style={s.titulo}>{tipo.nombre || "Sin nombre"}</Text>
              {tipo.comidas.map((comida) => {
                const marcada = seleccion.includes(comida.id)
                const nombre = comida.nombre || "Sin nombre"
                return (
                  <Pressable
                    key={comida.id}
                    accessibilityRole="checkbox"
                    aria-checked={marcada}
                    accessibilityState={{ checked: marcada }}
                    accessibilityLabel={`${nombre} de ${tipo.nombre}`}
                    style={s.fila}
                    onPress={() =>
                      setElegidas(
                        marcada
                          ? seleccion.filter((id) => id !== comida.id)
                          : [...seleccion, comida.id],
                      )
                    }
                  >
                    <View style={[s.casilla, marcada && s.activa]}>
                      {marcada && <Icono nombre="hecho" color={tema.sobreAcento} tamano={16} />}
                    </View>
                    <Text style={s.comida}>
                      {nombre}
                      {comida.hora && " · " + comida.hora}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          ))}
          <Text
            accessibilityLiveRegion="polite"
            style={seleccion.length > huecos ? s.alerta : s.detalle}
          >
            {seleccion.length > huecos
              ? `Selecciona como máximo ${huecos}. Caben diez comidas al día.`
              : `${seleccion.length} seleccionadas · ${huecos} huecos libres`}
          </Text>
          <Pulsable
            disabled={bloqueado}
            style={[s.copiar, bloqueado && s.inactiva]}
            onPress={() => {
              alCopiar(seleccion)
              cerrar()
            }}
          >
            <Text style={s.accion}>Copiar selección</Text>
          </Pulsable>
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: espacio[4] },
    enlace: { justifyContent: "center" },
    acento: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.acento },
    panel: {
      gap: espacio[12],
      borderRadius: radio.tarjetaInterna,
      backgroundColor: tema.hundido,
      padding: espacio[12],
    },
    detalle: tipo.secundario,
    alerta: { ...tipo.secundario, color: tema.aviso },
    titulo: { ...tipo.fila, color: tema.texto },
    fila: { flexDirection: "row", alignItems: "center", minHeight: alto.tactil, gap: espacio[12] },
    casilla: {
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      width: 20,
      height: 20,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
    },
    activa: { backgroundColor: tema.boton, borderColor: "transparent" },
    comida: { ...tipo.cuerpo, color: tema.texto, flex: 1 },
    copiar: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.boton,
      borderRadius: radio.pastilla,
    },
    accion: { fontFamily: tema.fuenteBoton, fontSize: 14, color: tema.sobreAcento },
    inactiva: { opacity: 0.5 },
  }),
)
