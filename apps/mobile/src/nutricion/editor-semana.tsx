import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, espacio, radio, useTema } from "../tema"
import { DIAS_SEMANA, type DietaEditable, type GeneradorDeIds } from "./editor-modelo"
import {
  diasDelTipo,
  DISTRIBUCIONES,
  distribuirSemana,
  semanaVacia,
  type Distribucion,
} from "./semana-editor"

function InicioSemana({ crear }: { crear: (dist: Distribucion) => void }): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [mostrar, setMostrar] = useState(false)
  const [seleccion, setSeleccion] = useState<Distribucion>("laborables")
  const propuesta = DISTRIBUCIONES[seleccion]
  return (
    <View style={s.grupo}>
      <View style={s.atajos}>
        {!mostrar && (
          <Pulsable style={s.atajo} onPress={() => crear("entreno")}>
            <Icono nombre="entreno" color={tema.acento} />
            <View style={s.textos}>
              <Text style={s.enlace}>Separar entreno y descanso</Text>
              <Text style={s.detalle}>Entreno los lunes, miércoles y viernes</Text>
            </View>
            <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
          </Pulsable>
        )}
        <Pulsable
          style={[s.atajo, !mostrar && s.separador]}
          accessibilityLabel={
            Platform.OS === "web" ? undefined : mostrar ? "Cerrar opciones" : "Más distribuciones"
          }
          accessibilityState={{ expanded: mostrar }}
          onPress={() => setMostrar(!mostrar)}
        >
          <Icono nombre="plan" color={tema.acento} />
          <View style={s.textos}>
            <Text style={s.enlace}>{mostrar ? "Cerrar opciones" : "Más distribuciones"}</Text>
            {!mostrar && <Text style={s.detalle}>Laborables, turnos o un menú por día</Text>}
          </View>
          <View style={{ transform: [{ rotate: mostrar ? "-90deg" : "90deg" }] }}>
            <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
          </View>
        </Pulsable>
      </View>
      {mostrar && (
        <View style={s.panel}>
          <Text style={s.titulo}>Organiza tu semana</Text>
          <View
            style={s.grupo}
            accessibilityRole="radiogroup"
            accessibilityLabel="Distribución de la semana"
          >
            {(Object.keys(DISTRIBUCIONES) as Distribucion[]).map((clave) => {
              const elegida = seleccion === clave
              return (
                <Pulsable
                  key={clave}
                  accessibilityRole="radio"
                  aria-checked={elegida}
                  accessibilityState={{ checked: elegida }}
                  style={[s.elegir, elegida && s.elegida]}
                  onPress={() => setSeleccion(clave)}
                >
                  <View style={[s.radio, elegida && s.radioActivo]} />
                  <Text style={s.nombre}>{DISTRIBUCIONES[clave].nombre}</Text>
                </Pulsable>
              )
            })}
          </View>
          <View style={s.grupo} accessibilityLiveRegion="polite">
            {seleccion === "diario" ? (
              <Text style={s.detalle}>
                Un día independiente de lunes a domingo. Podrás copiar comidas entre días.
              </Text>
            ) : (
              propuesta.tipos.map((tipo, n) => (
                <Text key={tipo} style={s.detalle}>
                  {tipo} · {diasDelTipo(propuesta.semana, n)}
                </Text>
              ))
            )}
          </View>
          <Pulsable style={s.crear} onPress={() => crear(seleccion)}>
            <Text style={s.activo}>Crear {propuesta.tipos.length} tipos de día</Text>
          </Pulsable>
        </View>
      )}
    </View>
  )
}

/** Con tres o más tipos, solo se despliegan los controles del día que se está editando. */
export function EditorSemana({
  dieta,
  ids,
  nueva,
  cambiar,
}: {
  dieta: DietaEditable
  ids: GeneradorDeIds
  nueva: boolean
  cambiar: (d: DietaEditable) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [abierto, setAbierto] = useState<number | null>(null)
  const unico = dieta.tipos.length === 1 ? dieta.tipos[0] : undefined
  if (unico && dieta.semana.every((id) => id === unico.id))
    return (
      <View style={s.grupo}>
        <Text style={s.detalle}>
          {unico.nombre === "Todos los días"
            ? "Una misma pauta de lunes a domingo."
            : "De lunes a domingo · " + (unico.nombre || "Sin nombre")}
        </Text>
        {nueva && semanaVacia(dieta) && (
          <InicioSemana crear={(dist) => cambiar(distribuirSemana(dieta, dist, ids))} />
        )}
      </View>
    )

  const compacta = dieta.tipos.length > 2
  const pendientes = dieta.semana.filter((id) => !id).length
  const sinUsar = dieta.tipos.filter((tipo) => !dieta.semana.includes(tipo.id))
  return (
    <View style={s.grupo}>
      {DIAS_SEMANA.map((dia, n) => {
        const actual = dieta.tipos.find((t) => t.id === dieta.semana[n])
        const nombre = actual ? actual.nombre || "Sin nombre" : "Sin asignar"
        return (
          <View key={dia} style={s.fila}>
            {compacta ? (
              <Pressable
                style={s.resumen}
                accessibilityRole="button"
                accessibilityLabel={Platform.OS === "web" ? undefined : `${dia} · ${nombre}`}
                accessibilityState={{ expanded: abierto === n }}
                onPress={() => setAbierto(abierto === n ? null : n)}
              >
                <Text style={s.dia}>{dia}</Text>
                <Text style={[s.nombre, !actual && s.alerta]}>{nombre}</Text>
                <View style={{ transform: [{ rotate: abierto === n ? "-90deg" : "90deg" }] }}>
                  <Icono nombre="adelante" color={tema.acento} tamano={18} />
                </View>
              </Pressable>
            ) : (
              <Text style={s.dia}>{dia}</Text>
            )}
            {(!compacta || abierto === n) && (
              <View style={s.opciones} accessibilityRole="radiogroup" accessibilityLabel={dia}>
                {dieta.tipos.map((tipo) => {
                  const elegido = tipo.id === dieta.semana[n]
                  return (
                    <Pressable
                      key={tipo.id}
                      accessibilityRole="radio"
                      aria-checked={elegido}
                      accessibilityState={{ checked: elegido }}
                      accessibilityLabel={`${dia}: ${tipo.nombre || "tipo sin nombre"}`}
                      style={[s.opcion, elegido && s.opcionActiva]}
                      onPress={() => {
                        if (!elegido)
                          cambiar({
                            ...dieta,
                            semana: dieta.semana.map((id, i) => (i === n ? tipo.id : id)),
                          })
                        setAbierto(null)
                      }}
                    >
                      <Text style={elegido ? s.activo : s.inactivo}>
                        {tipo.nombre || "Sin nombre"}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            )}
          </View>
        )
      })}
      {pendientes > 0 && (
        <Text style={s.alerta} accessibilityLiveRegion="polite">
          {pendientes === 1 ? "Falta asignar un día." : `Faltan ${pendientes} días por asignar.`}
        </Text>
      )}
      {sinUsar.map((tipo) => (
        <Text key={tipo.id} style={s.alerta}>
          {tipo.nombre || "Tipo sin nombre"} no aparece en la semana del cliente.
        </Text>
      ))}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    grupo: { gap: espacio[8] },
    fila: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[8] },
    atajos: {
      paddingHorizontal: espacio[12],
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjetaInterna,
    },
    atajo: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: espacio[12],
      gap: espacio[12],
    },
    separador: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tema.borde },
    textos: { flex: 1, gap: espacio[4] },
    enlace: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    panel: {
      gap: espacio[16],
      padding: espacio[16],
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
    },
    titulo: { ...tipo.seccion, color: tema.texto },
    elegir: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingHorizontal: espacio[12],
      paddingVertical: espacio[8],
      borderRadius: radio.celda,
    },
    elegida: { backgroundColor: tema.acentoSuave },
    radio: {
      height: 18,
      width: 18,
      borderWidth: 1,
      borderRadius: radio.pastilla,
      borderColor: tema.bordeFuerte,
    },
    radioActivo: { borderColor: tema.acento, borderWidth: 6 },
    detalle: tipo.secundario,
    crear: {
      minHeight: alto.botonSecundario,
      paddingHorizontal: espacio[8],
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.boton,
      borderRadius: radio.pastilla,
    },
    dia: {
      flexBasis: 84,
      color: tema.textoSecundario,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      textTransform: "capitalize",
    },
    resumen: {
      flexDirection: "row",
      width: "100%",
      alignItems: "center",
      minHeight: alto.tactil,
      gap: espacio[8],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
    },
    nombre: { color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 15, flex: 1 },
    opciones: {
      flexGrow: 1,
      flexBasis: 176,
      flexDirection: "row",
      gap: espacio[4],
      flexWrap: "wrap",
    },
    opcion: {
      maxWidth: "100%",
      minHeight: alto.tactil,
      borderRadius: radio.tarjeta,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      paddingHorizontal: espacio[8],
      justifyContent: "center",
      backgroundColor: tema.superficie,
    },
    opcionActiva: { backgroundColor: tema.boton, borderColor: "transparent" },
    inactivo: { color: tema.textoSecundario, fontFamily: tema.fuenteBoton, fontSize: 13 },
    activo: {
      color: tema.sobreAcento,
      fontFamily: tema.fuenteBoton,
      fontSize: 14,
      textAlign: "center",
    },
    alerta: { ...tipo.secundario, color: tema.aviso },
  }),
)
