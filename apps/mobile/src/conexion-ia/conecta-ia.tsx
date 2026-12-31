import { useEffect, useMemo, useRef } from "react"
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { Aviso } from "../componentes/aviso"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { useMovimientoReducido } from "../componentes/movimiento"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { crearApiConexiones } from "./api"
import { Conectadas } from "./conectadas"
import { Direccion } from "./direccion"
import { Guia } from "./guia"
import { EJEMPLOS, PRESENTACION, PRIVACIDAD, type RolConIa } from "./textos"
import { useConexiones } from "./use-conexiones"

export function ConectaIa({
  pedir,
  rol,
}: {
  pedir: PeticionAutenticada
  rol: RolConIa
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const api = useMemo(() => crearApiConexiones(pedir), [pedir])
  const { datos, falta, refrescando, leer, desconectar } = useConexiones(api)
  const reducido = useMovimientoReducido()
  const scroll = useRef<ScrollViewInstance>(null)

  // Quien vuelve de conectar su IA dejó la pantalla por los pasos: se sube a donde ya aparece.
  const conocidas = useRef<readonly string[] | null>(null)
  useEffect(() => {
    if (!datos) return
    const previas = conocidas.current
    conocidas.current = datos.conexiones.map(({ id }) => id)
    if (previas && conocidas.current.some((id) => !previas.includes(id)))
      scroll.current?.scrollTo({ y: 0, animated: !reducido })
  }, [datos, reducido])

  return (
    <SafeAreaView edges={["left", "right"]} style={s.pantalla}>
      <ScrollView
        ref={scroll}
        testID="conecta-ia"
        contentContainerStyle={s.contenido}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => void leer(true)}
            tintColor={tema.acento}
            colors={[tema.acento]}
            progressBackgroundColor={tema.superficie}
          />
        }
      >
        {falta && (
          <Aviso
            tipo={datos ? "conexion" : "error"}
            mensaje={falta.texto}
            alReintentar={falta.reintentable ? () => void leer() : undefined}
          />
        )}
        {datos ? (
          <>
            <Conectadas conexiones={datos.conexiones} desconectar={desconectar} />
            <View style={s.tarjeta}>
              <Text style={s.presentacion}>{PRESENTACION}</Text>
              <View role="list" style={s.ejemplos}>
                {EJEMPLOS[rol].map((ejemplo) => (
                  <View key={ejemplo} role="listitem" style={s.ejemplo}>
                    <Icono nombre="comentario" color={tema.acento} tamano={18} />
                    <Text style={s.frase}>{ejemplo}</Text>
                  </View>
                ))}
              </View>
            </View>
            <Direccion direccion={datos.direccion} />
            <Guia />
            <Text style={s.privacidad}>{PRIVACIDAD}</Text>
          </>
        ) : (
          !falta && <Carga />
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function Carga(): React.JSX.Element {
  const s = useEstilos()
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Cargando tu conexión"
      accessibilityState={{ busy: true }}
    >
      <GrupoEsqueletos>
        <View style={s.carga}>
          {[212, 190, 320].map((alto) => (
            <Esqueleto key={alto} alto={alto} radio={radio.tarjeta} />
          ))}
        </View>
      </GrupoEsqueletos>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: "transparent" },
    contenido: {
      flexGrow: 1,
      gap: espacio[16],
      paddingHorizontal: espacio[20],
      paddingTop: espacio[8],
      paddingBottom: espacio[32],
    },
    carga: { gap: espacio[16] },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: espacio[16],
      gap: espacio[12],
    },
    presentacion: { ...tipo.cuerpo, color: tema.textoSecundario },
    ejemplos: { gap: espacio[8] },
    ejemplo: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingVertical: espacio[12],
      paddingHorizontal: espacio[12],
      borderRadius: radio.tarjetaInterna,
      backgroundColor: tema.acentoSuave,
    },
    frase: { ...tipo.cuerpo, flex: 1, minWidth: 0, color: tema.texto },
    privacidad: { ...tipo.secundario, paddingHorizontal: espacio[4] },
  }),
)
