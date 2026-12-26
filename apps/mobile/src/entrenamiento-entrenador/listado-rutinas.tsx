import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Platform, Pressable, StyleSheet, Text, View } from "react-native"
import type { ListadoRutinas, RutinaGuardada } from "@alpha-omega/shared"
import { duplicarRutina, type ApiRutinas } from "./api-rutinas"
import { AvisoDeError, BotonSecundario, Campo } from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Icono } from "../componentes/iconos"
import { NOMBRES_DE_DIA } from "../entrenamiento/plan/modelo"
import { crearEstilos, useTema } from "../tema"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { fichasDelPatron } from "./cargar-rutina"
import { BotonExportarRutina } from "./pdf/boton"

/**
 * Las rutinas guardadas. `modo` dice qué significa pulsar una:
 * - `elegir` (por defecto): usarla como punto de partida de otra cosa, como un plan.
 * - `editar`: abrirla para editarla; en este modo también se puede duplicar.
 */
export function ListadoDeRutinas({
  api,
  elegir,
  modo,
  catalogo,
}: {
  api: ApiRutinas
  elegir: (r: RutinaGuardada) => void
} & (
  | { modo?: "elegir"; catalogo?: never }
  | { modo: "editar"; catalogo: Pick<ApiDeCatalogo, "leer" | "lote"> }
)): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [buscar, setBuscar] = useState(""),
    [pagina, setPagina] = useState(0),
    [intento, setIntento] = useState(0)
  const [datos, setDatos] = useState<ListadoRutinas | null>(null),
    [error, setError] = useState("")
  const [duplicando, setDuplicando] = useState<string | null>(null),
    [avisoCopia, setAvisoCopia] = useState(""),
    [errorCopia, setErrorCopia] = useState("")
  const enCurso = useRef(false)
  useFocusEffect(
    useCallback(() => {
      let vigente = true
      setDatos(null)
      setError("")
      const espera = setTimeout(() => {
        void api
          .listar(buscar, pagina * 10)
          .then((r) => {
            if (vigente) setDatos(r)
          })
          .catch(() => {
            if (vigente) setError("No se pudieron cargar las rutinas.")
          })
      }, 250)
      return () => {
        vigente = false
        clearTimeout(espera)
      }
    }, [api, buscar, pagina, intento]),
  )
  const duplicar = async (r: RutinaGuardada): Promise<void> => {
    // El POST no es idempotente: un segundo toque mientras tanto crearía otra copia.
    if (enCurso.current) return
    enCurso.current = true
    setDuplicando(r.id)
    setAvisoCopia("")
    setErrorCopia("")
    try {
      const copia = await duplicarRutina(api, r.id)
      setAvisoCopia(`Rutina duplicada: «${copia.nombre}».`)
      // Recarga la lista para que la copia aparezca donde le toque.
      setPagina(0)
      setIntento((n) => n + 1)
    } catch {
      setErrorCopia(
        `No se pudo duplicar «${r.nombre}». Comprueba que todos sus ejercicios siguen publicados y reintenta.`,
      )
    } finally {
      enCurso.current = false
      setDuplicando(null)
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Campo
        etiqueta="Buscar rutina"
        placeholder="Nombre de la rutina"
        value={buscar}
        maxLength={120}
        onChangeText={(t) => {
          setBuscar(t)
          setPagina(0)
        }}
      />
      {avisoCopia !== "" && (
        <Text style={s.aviso} accessibilityLiveRegion="polite">
          {avisoCopia}
        </Text>
      )}
      {errorCopia !== "" && <AvisoDeError mensaje={errorCopia} />}
      {datos?.rutinas.map((r) => {
        const sesiones = r.patron.sesiones
        const ejercicios = sesiones.reduce((suma, sesion) => suma + sesion.ejercicios.length, 0)
        const cantidad = [
          sesiones.length === 1 ? "1 sesión" : `${sesiones.length} sesiones`,
          ejercicios === 1 ? "1 ejercicio" : `${ejercicios} ejercicios`,
        ].join(" · ")
        const dias = sesiones
          .map(({ diaSemana }) => diaSemana)
          .sort((a, b) => a - b)
          .map((n) => NOMBRES_DE_DIA[n - 1]!.slice(0, 3))
          .join(" · ")
        const resumen = (
          <View style={s.resumen}>
            <Text style={s.dias}>{dias}</Text>
            <Text style={s.nombre}>{r.nombre}</Text>
            <Text style={s.datos}>{cantidad}</Text>
          </View>
        )
        if (modo !== "editar") {
          return (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityLabel={Platform.OS === "web" ? undefined : `Elegir ${r.nombre}`}
              accessibilityHint="Cargar esta plantilla"
              accessibilityValue={
                Platform.OS === "web" ? undefined : { text: `${dias}, ${cantidad}` }
              }
              onPress={() => elegir(r)}
              style={({ pressed }) => [s.tarjeta, s.elegir, pressed && s.presionada]}
            >
              {resumen}
              <Icono nombre="adelante" color={tema.acento} tamano={20} />
            </Pressable>
          )
        }
        return (
          <View key={r.id} style={s.tarjeta}>
            {resumen}
            <View style={s.acciones}>
              <View style={s.accion}>
                <BotonSecundario
                  texto="Editar"
                  etiquetaAccesible={`Editar ${r.nombre}`}
                  onPress={() => elegir(r)}
                  compacto
                />
              </View>
              <View style={s.accion}>
                <BotonSecundario
                  texto="Duplicar"
                  etiquetaAccesible={`Duplicar ${r.nombre}`}
                  ocupado={duplicando === r.id}
                  deshabilitado={duplicando !== null}
                  onPress={() => void duplicar(r)}
                  compacto
                />
              </View>
            </View>
            <View style={{ marginTop: 10 }}>
              <BotonExportarRutina
                nombre={r.nombre}
                preparar={async () => {
                  const { nombres, fichas } = await fichasDelPatron(r.patron, catalogo)
                  return { nombre: r.nombre, patron: r.patron, nombres, fichas }
                }}
              />
            </View>
          </View>
        )
      })}
      {datos?.total === 0 && (
        <Text style={{ fontFamily: tema.fuenteTexto, color: tema.textoTenue }}>
          Aún no hay rutinas que coincidan.
        </Text>
      )}
      {!datos && !error && (
        <GrupoEsqueletos>
          <View
            style={s.carga}
            accessible
            accessibilityLabel="Cargando rutinas"
            accessibilityRole="progressbar"
          >
            {[0, 1, 2].map((n) => (
              <Esqueleto key={n} alto={96} radio={18} />
            ))}
          </View>
        </GrupoEsqueletos>
      )}
      {error !== "" && (
        <>
          <AvisoDeError mensaje={error} />
          <BotonSecundario texto="Reintentar rutinas" onPress={() => setIntento((n) => n + 1)} />
        </>
      )}
      {pagina > 0 && (
        <BotonSecundario texto="Rutinas anteriores" onPress={() => setPagina((n) => n - 1)} />
      )}
      {datos && (pagina + 1) * 10 < datos.total && (
        <BotonSecundario texto="Más rutinas" onPress={() => setPagina((n) => n + 1)} />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    tarjeta: {
      padding: 18,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borde,
      borderRadius: 18,
    },
    elegir: { flexDirection: "row", alignItems: "center", gap: 12, borderColor: tema.bordeFuerte },
    presionada: { backgroundColor: tema.superficieAlta },
    resumen: { flexShrink: 1, flexGrow: 1, minWidth: 0, gap: 5 },
    dias: {
      fontFamily: tema.fuenteSemi,
      color: tema.acento,
      fontSize: 12,
      letterSpacing: 1,
      textTransform: "uppercase",
    },
    nombre: { fontFamily: tema.fuenteBoton, fontSize: 18, color: tema.texto },
    datos: { fontFamily: tema.fuenteTexto, fontSize: 14, color: tema.textoTenue },
    acciones: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },
    accion: { flexGrow: 1, flexBasis: 105 },
    aviso: { fontFamily: tema.fuenteSemi, color: tema.acento, fontSize: 14 },
    carga: { gap: 10 },
  }),
)
