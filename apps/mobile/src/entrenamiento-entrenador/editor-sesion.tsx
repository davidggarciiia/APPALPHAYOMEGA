import Animated from "react-native-reanimated"
import { useOrdenAnimado } from "../componentes/orden-animado"
import {
  memo,
  useRef,
  useLayoutEffect,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { Text, View, StyleSheet, useWindowDimensions, Keyboard, Platform } from "react-native"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { MiniaturaEjercicio } from "../catalogo-ejercicios/miniatura-ejercicio"
import { Aparicion } from "../componentes/aparicion"
import { Campo } from "../componentes/formulario"
import { Hoja } from "../componentes/hoja"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, radio, useTema } from "../tema"
import { BibliotecaSesion } from "./biblioteca-sesion"
import { moverEjercicio, type EjercicioEditable, type SesionEditable } from "./editor-modelo"
import { PautaEjercicio } from "./pauta-ejercicio"
import { resumenDeEjercicio, revisarEjercicio } from "./resumen-prescripcion"

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const

const DiaDeSesion = memo(function DiaDeSesion({
  valor,
  cambiar,
}: {
  valor: number
  cambiar: (dia: number) => void
}): React.JSX.Element {
  const s = useDia()
  const [ancho, medir] = useState(0)
  const { fontScale } = useWindowDimensions()
  const minimo = Math.max(alto.tactil, Math.ceil(30 * fontScale))
  const columnas = ancho >= 7 * minimo ? 7 : 4
  const hueco = columnas === 7 ? Math.max(0, Math.min(4, Math.floor((ancho - 7 * minimo) / 6))) : 4
  const anchoDia = ancho
    ? Math.max(minimo, Math.floor((ancho - (columnas - 1) * hueco) / columnas))
    : minimo
  return (
    <View style={s.panel}>
      <View style={s.titulo}>
        <Text style={s.etiqueta}>Día de la semana</Text>
        <Text style={s.elegido} accessibilityLiveRegion="polite">
          {DIAS[valor - 1]}
        </Text>
      </View>
      <View style={[s.dias, { gap: hueco }]} onLayout={(e) => medir(e.nativeEvent.layout.width)}>
        {DIAS.map((dia, i) => {
          const activo = valor === i + 1
          return (
            <Pulsable
              key={dia}
              accessibilityState={{ selected: activo }}
              accessibilityLabel={dia.slice(0, 3)}
              accessibilityHint={dia}
              onPress={() => cambiar(i + 1)}
              style={[s.dia, { width: anchoDia }, activo && s.activo]}
            >
              <Text style={[s.nombre, activo && s.marca]}>{dia.slice(0, 3)}</Text>
              {activo && <View aria-hidden style={s.punto} />}
            </Pulsable>
          )
        })}
      </View>
    </View>
  )
})

const useDia = crearEstilos(({ tema }) =>
  StyleSheet.create({
    panel: { gap: 10 },
    titulo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
    },
    etiqueta: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.texto },
    elegido: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    dias: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: 4 },
    dia: {
      justifyContent: "center",
      alignItems: "center",
      borderRadius: radio.celda,
      backgroundColor: tema.superficieAlta,
      paddingVertical: 9,
      maxWidth: "100%",
    },
    activo: { backgroundColor: tema.boton },
    nombre: { color: tema.textoSecundario, fontFamily: tema.fuenteSemi, fontSize: 13 },
    marca: { color: tema.sobreAcento, fontFamily: tema.fuenteBoton },
    punto: {
      position: "absolute",
      bottom: 5,
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: tema.sobreAcento,
    },
  }),
)

const FilaEjercicio = memo(function FilaEjercicio({
  ejercicio,
  indice,
  total,
  abrir,
  orden,
  mover,
}: {
  ejercicio: EjercicioEditable
  indice: number
  total: number
  abrir: (id: string) => void
  orden?: ReturnType<typeof useOrdenAnimado>
  mover?: (direccion: -1 | 1) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const problema = useMemo(() => revisarEjercicio(ejercicio), [ejercicio])
  const resumen = problema || resumenDeEjercicio(ejercicio)
  const numero = indice + 1
  const contenido = (
    <>
      {ejercicio.grupoPrincipal && (
        <MiniaturaEjercicio nombre={ejercicio.nombre} grupo={ejercicio.grupoPrincipal} compacta />
      )}
      <View style={s.datos}>
        <Text style={s.nombre}>
          {numero}. {ejercicio.nombre}
        </Text>
        <Text style={[s.detalle, !!problema && s.marca]}>{resumen}</Text>
      </View>
    </>
  )
  if (orden && mover) {
    return (
      <Animated.View
        style={[s.fila, s.modoOrden, orden.frente(ejercicio.id)]}
        layout={orden.transicion}
      >
        <View style={s.identidadOrden}>{contenido}</View>
        <View style={s.accionesOrden}>
          {([-1, 1] as const).map((direccion) => {
            const bloqueado = indice + direccion < 0 || indice + direccion >= total
            return (
              <Pulsable
                key={direccion}
                disabled={bloqueado}
                style={s.orden}
                accessibilityLabel={
                  (direccion < 0 ? "Subir " : "Bajar ") + ejercicio.nombre + ", posición " + numero
                }
                onPress={() => {
                  orden.destacar(ejercicio.id)
                  mover(direccion)
                }}
              >
                <Text style={[s.flecha, bloqueado && s.tenue]} aria-hidden>
                  {direccion < 0 ? "↑" : "↓"}
                </Text>
              </Pulsable>
            )
          })}
        </View>
      </Animated.View>
    )
  }
  return (
    <Pulsable
      style={s.fila}
      accessibilityLabel={
        Platform.OS === "web"
          ? undefined
          : "Editar " + numero + ". " + ejercicio.nombre + ", " + resumen
      }
      onPress={() => abrir(ejercicio.id)}
    >
      {contenido}
      <Icono nombre="adelante" color={tema.textoTenue} tamano={19} />
    </Pulsable>
  )
})

export function EditorSesion({
  valor,
  cambiar,
  mostrarDia = true,
  mostrarDatos = true,
  pieDatos,
  catalogo,
}: {
  valor: SesionEditable
  cambiar: (sesion: SesionEditable) => void
  mostrarDia?: boolean
  mostrarDatos?: boolean
  pieDatos?: ReactNode
  catalogo?: ApiDeCatalogo
}): React.JSX.Element {
  const s = useEstilos()
  const [id, elegir] = useState<string | null>(null)
  // Los siete días conservan la misma acción al escribir en el nombre.
  const ultima = useRef({ valor, cambiar })
  useLayoutEffect(() => {
    ultima.current = { valor, cambiar }
  }, [valor, cambiar])
  const cambiarDia = useCallback((diaSemana: number) => {
    const actual = ultima.current
    actual.cambiar({ ...actual.valor, diaSemana })
  }, [])
  const [ordenar, reordenar] = useState(false)
  const [retirado, guardar] = useState<{ ejercicio: EjercicioEditable; indice: number } | null>(
    null,
  )
  const indice = valor.ejercicios.findIndex((e) => e.id === id)
  const e = valor.ejercicios[indice]
  const cuantos = valor.ejercicios.length
  const verOrden = cuantos > 1 && ordenar
  const orden = useOrdenAnimado(verOrden)
  const abrir = useCallback((id: string) => {
    Keyboard.dismiss()
    elegir(id)
  }, [])
  function quitar(ejercicio: EjercicioEditable): void {
    guardar({ ejercicio, indice })
    elegir(null)
    cambiar({ ...valor, ejercicios: valor.ejercicios.filter((otro) => otro.id !== ejercicio.id) })
  }
  function deshacer(): void {
    if (!retirado || cuantos >= 40) return
    const ejercicios = [...valor.ejercicios]
    ejercicios.splice(Math.min(retirado.indice, cuantos), 0, retirado.ejercicio)
    guardar(null)
    cambiar({ ...valor, ejercicios })
  }
  return (
    <View style={s.editor}>
      {mostrarDatos && (
        <Aparicion style={s.datosSesion}>
          <View>
            <Campo
              etiqueta="Nombre de sesión"
              value={valor.nombre}
              onChangeText={(nombre) => cambiar({ ...valor, nombre })}
              maxLength={120}
              placeholder="Ej. Tren superior"
            />
          </View>
          {mostrarDia && <DiaDeSesion valor={valor.diaSemana} cambiar={cambiarDia} />}
          {pieDatos}
        </Aparicion>
      )}
      {cuantos > 0 && (
        <View>
          <View style={s.linea}>
            <Text style={s.detalle} accessibilityLiveRegion="polite">
              {cuantos === 1 ? "1 ejercicio" : cuantos + " ejercicios"}
            </Text>
            {cuantos > 1 && (
              <Pulsable
                style={s.accion}
                accessibilityState={{ selected: verOrden }}
                onPress={() => reordenar(!verOrden)}
              >
                <Text style={s.enlace}>{verOrden ? "Terminar orden" : "Reordenar"}</Text>
              </Pulsable>
            )}
          </View>
          {valor.ejercicios.map((ejercicio, i) => (
            <FilaEjercicio
              key={ejercicio.id}
              ejercicio={ejercicio}
              indice={i}
              total={cuantos}
              abrir={abrir}
              {...(verOrden
                ? {
                    orden,
                    mover: (direccion: -1 | 1) => cambiar(moverEjercicio(valor, i, direccion)),
                  }
                : {})}
            />
          ))}
        </View>
      )}
      {retirado && cuantos < 40 && (
        <View style={s.linea}>
          <Text accessibilityLiveRegion="polite" style={s.detalle}>
            {retirado.ejercicio.nombre} · retirado
          </Text>
          <Pulsable
            style={s.accion}
            accessibilityLabel={"Deshacer retirada de " + retirado.ejercicio.nombre}
            onPress={deshacer}
          >
            <Text style={s.enlace}>Deshacer</Text>
          </Pulsable>
        </View>
      )}
      {catalogo && !verOrden && (
        <BibliotecaSesion valor={valor} cambiar={cambiar} catalogo={catalogo} />
      )}
      <Hoja listaPropia visible={!!e} titulo="Editar ejercicio" alCerrar={() => elegir(null)}>
        {e && (
          <View style={s.contenido}>
            <PautaEjercicio
              numero={indice + 1}
              key={e.id}
              ejercicio={e}
              cambiar={(nueva) =>
                cambiar({
                  ...valor,
                  ejercicios: valor.ejercicios.map((otra) => (otra.id === nueva.id ? nueva : otra)),
                })
              }
              listo={() => elegir(null)}
              quitar={() => quitar(e)}
            />
          </View>
        )}
      </Hoja>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    editor: { gap: 14 },
    datosSesion: { gap: 10 },
    contenido: {
      flex: 1,
      minHeight: 0,
      gap: 14,
      maxWidth: 650,
      width: "100%",
      alignSelf: "center",
    },
    linea: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
      minHeight: 32,
    },
    accion: { justifyContent: "center" },
    enlace: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      paddingVertical: 13,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
    },
    modoOrden: { flexWrap: "wrap" },
    identidadOrden: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      flexGrow: 1,
      flexBasis: 176,
      minWidth: 0,
      maxWidth: "100%",
    },
    accionesOrden: { flexDirection: "row", alignItems: "center", gap: 9, marginLeft: "auto" },
    datos: { flex: 1, minWidth: 0, gap: 5 },
    nombre: { fontFamily: tema.fuenteBoton, fontSize: 16, color: tema.texto },
    detalle: { ...tipo.secundario, flexShrink: 1, fontSize: 13 },
    marca: { color: tema.acento },
    orden: {
      backgroundColor: tema.superficieAlta,
      borderRadius: radio.celda,
      alignItems: "center",
      justifyContent: "center",
    },
    flecha: { fontSize: 20, color: tema.texto },
    tenue: { opacity: 0.36 },
  }),
)
