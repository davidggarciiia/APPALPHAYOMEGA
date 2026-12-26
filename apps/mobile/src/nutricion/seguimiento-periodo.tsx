import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import type { DiaDeSeguimiento } from "@alpha-omega/shared"
import { Icono } from "../componentes/iconos"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { miles, pesoLegible, suenoLegible } from "../seguimiento/modelo"
import { alto, crearEstilos, espacio, radio, useTema } from "../tema"
import type { RegistroComidasDia } from "./registro-periodo"

function resumenDatos(dia: DiaDeSeguimiento | undefined, disponibles: boolean): string {
  if (!disponibles) return "Datos diarios no disponibles"
  const datos = [
    dia?.pesoKg != null ? pesoLegible(dia.pesoKg) : null,
    dia?.pasos != null ? miles(dia.pasos) + " pasos" : null,
    dia?.suenoMin != null ? suenoLegible(dia.suenoMin) + " de sueño" : null,
  ]
  return datos.filter(Boolean).join(" · ")
}

const estados = {
  anterior: "Antes de la publicación actual",
  consulta: "Comidas solo para consulta",
  desconocido: "Registro de comidas no disponible",
  sinMenu: "Sin comidas pautadas",
}

/** Una sola fila desplegada. En pantallas estrechas los valores se leen
 * con sus unidades y la elección de cada plato queda a un toque. */
export function SeguimientoPeriodo({
  registros,
  dias,
  hoy,
}: {
  registros: RegistroComidasDia[]
  dias: DiaDeSeguimiento[] | null
  hoy: string
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [abierto, abrir] = useState<string | null>(null)
  const porFecha = new Map((dias ?? []).map((d) => [d.fecha, d]))
  return (
    <View style={s.lista}>
      {registros.map(({ fecha, tipo, platos, estado, esperadas, hechas, anteriores }, i) => {
        const dia = porFecha.get(fecha)
        const etiqueta = fecha === hoy ? "Hoy" : fechaCorta(fecha)
        const detalle = resumenDatos(dia, dias !== null)
        const expandido = abierto === fecha
        const resumen =
          estado === "disponible" ? hechas + " de " + esperadas + " comidas" : estados[estado]
        const suplementos = [
          ...(dia?.creatina === true ? ["Creatina"] : []),
          ...(dia?.suplementos ?? []),
        ]
        return (
          <View key={fecha} style={[i > 0 && s.separador, expandido && s.activa]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                Platform.OS === "web"
                  ? undefined
                  : [etiqueta, tipo, resumen, detalle].filter(Boolean).join(", ")
              }
              accessibilityState={{ expanded: expandido }}
              onPress={() => abrir(expandido ? null : fecha)}
              style={s.boton}
            >
              <View style={s.cabecera}>
                <Text style={s.fecha}>{etiqueta}</Text>
                <Text style={s.tipo}>{tipo}</Text>
                {estado === "disponible" ? (
                  <Text style={s.cuenta}>
                    {hechas}/{esperadas}
                  </Text>
                ) : (
                  <Text style={s.detalle}>
                    {estado === "desconocido" ? "?" : estado === "consulta" ? "Consulta" : "—"}
                  </Text>
                )}
                <View style={{ transform: [{ rotate: expandido ? "-90deg" : "90deg" }] }}>
                  <Icono nombre="adelante" color={tema.textoTenue} tamano={16} />
                </View>
              </View>
              {(detalle || expandido) && (
                <Text style={s.detalle}>{detalle || "Sin datos diarios"}</Text>
              )}
            </Pressable>
            {expandido && (
              <View style={s.datos}>
                <Text style={s.leyenda}>Comidas</Text>
                {estado !== "disponible" && <Text style={s.detalle}>{estados[estado]}</Text>}
                {platos.map((plato) => (
                  <View key={plato.id} style={s.plato}>
                    <View style={s.indicador}>
                      {plato.hecha ? (
                        <Icono nombre="hecho" color={tema.acento} tamano={18} />
                      ) : (
                        <View style={s.pendiente} />
                      )}
                    </View>
                    <View style={s.contenido}>
                      <Text style={s.nombre}>{plato.nombre}</Text>
                      <Text style={s.detalle}>{plato.detalle}</Text>
                    </View>
                  </View>
                ))}
                {anteriores > 0 && (
                  <Text style={s.detalle}>
                    {anteriores === 1
                      ? "1 registro de otra dieta"
                      : anteriores + " registros de otras dietas"}
                  </Text>
                )}
                <Text style={s.leyenda}>Suplementos registrados</Text>
                <Text style={s.detalle}>
                  {dias === null
                    ? "Datos no disponibles"
                    : suplementos.join(" · ") || "Sin tomas registradas"}
                </Text>
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    lista: { backgroundColor: tema.superficie, borderRadius: radio.tarjeta, overflow: "hidden" },
    activa: { backgroundColor: tema.acentoSuave },
    separador: { borderTopColor: tema.borde, borderTopWidth: StyleSheet.hairlineWidth },
    boton: { minHeight: alto.tactil, gap: espacio[4], padding: espacio[16] },
    cabecera: { flexDirection: "row", alignItems: "center", gap: espacio[8] },
    fecha: { ...tipo.fila, color: tema.texto },
    tipo: { ...tipo.secundario, flexShrink: 1, flexGrow: 1 },
    detalle: tipo.secundario,
    cuenta: { ...tipo.fila, color: tema.acento },
    datos: { gap: espacio[12], padding: espacio[16], paddingTop: espacio[4] },
    leyenda: { ...tipo.micro, color: tema.acento },
    plato: { flexDirection: "row", gap: espacio[8] },
    indicador: { width: 20, height: 20, alignItems: "center", justifyContent: "center" },
    pendiente: {
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
    },
    contenido: { flex: 1, gap: espacio[4] },
    nombre: { ...tipo.cuerpo, color: tema.texto, fontFamily: tema.fuenteSemi },
  }),
)
