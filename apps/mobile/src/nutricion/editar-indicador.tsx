import { useRef, useState } from "react"
import { StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { Aparicion } from "../componentes/aparicion"
import { Dialogo } from "../componentes/dialogo"
import { AvisoDeError, Campo } from "../componentes/formulario"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, radio } from "../tema"
import {
  type Dato,
  EDICION,
  ajustarIndicador,
  leerIndicador,
  minutosIniciales,
  textoInicial,
  valorConUnidad,
} from "./indicador-diario"

type Props = {
  dato: Dato
  /** El día que se apunta, escrito, cuando no es hoy. */
  dia?: string
  actual: number | null
  ocupado: boolean
  fallo: string
  limpiarFallo: () => void
  cerrar: () => void
  guardar: (valor: number | null) => Promise<boolean>
}

/** Solo este panel se vuelve a pintar mientras se escribe. El resumen espera la confirmación. */
export function EditarIndicador({
  dato,
  dia,
  actual,
  ocupado,
  fallo,
  limpiarFallo,
  cerrar,
  guardar,
}: Props): React.JSX.Element {
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const { titulo, texto: ayuda, etiqueta, teclado, salto, unidad } = EDICION[dato]
  const sueno = dato === "suenoMin"
  const [inicial] = useState(actual)
  const [texto, setTexto] = useState(() => textoInicial(dato, inicial))
  const [minutos, setMinutos] = useState(() => (sueno ? minutosIniciales(inicial) : ""))
  const [borrar, setBorrar] = useState(false)
  const [error, setError] = useState("")
  const minutosRef = useRef<{ focus: () => void }>(null)
  const enviado = useRef(false)
  const valor = leerIndicador(dato, texto, minutos)
  const limitado = Math.min(width, 520) / fontScale < (sueno ? 370 : 335)
  const limpiar = () => {
    if (error) setError("")
    if (fallo) limpiarFallo()
  }
  const cambiar = (t: string, m: string) => {
    if (ocupado || enviado.current) return
    limpiar()
    setTexto(t)
    setMinutos(m)
  }
  const rellenar = (n: number | null) =>
    cambiar(textoInicial(dato, n), sueno ? minutosIniciales(n) : "")
  const cancelar = () => {
    if (ocupado || enviado.current) return
    if (!borrar) {
      cerrar()
      return
    }
    setBorrar(false)
    rellenar(actual)
  }
  const confirmar = () => {
    if (ocupado || enviado.current) return
    if (typeof valor === "string") {
      setError(valor)
      return
    }
    if (valor === null) {
      if (dato === "cinturaCm" || actual === null) {
        setError("Introduce un valor antes de guardar.")
        return
      }
      if (!borrar) {
        setBorrar(true)
        return
      }
    }
    if (valor === actual || valor === inicial) {
      cerrar()
      return
    }
    if (actual !== inicial) {
      setError(
        "Este dato ha cambiado. Cierra el panel y vuelve a abrirlo para ver el último valor.",
      )
      return
    }
    enviado.current = true
    void guardar(valor).then((bien) => {
      enviado.current = false
      if (bien) cerrar()
    })
  }
  const paso = (signo: -1 | 1) => {
    const siguiente = ajustarIndicador(dato, valor, signo)
    const cantidad = String(salto).replace(".", ",")
    const desactivado = ocupado || siguiente === null
    return (
      <Pulsable
        accessibilityLabel={(signo === 1 ? "Sumar " : "Restar ") + cantidad + " " + unidad}
        disabled={desactivado}
        onPress={() => {
          if (siguiente !== null) rellenar(siguiente)
        }}
        style={[s.ajuste, limitado && s.ancho, desactivado && s.desactivado]}
      >
        <Text style={[s.cantidad, desactivado && s.tenue]}>
          {signo === 1 ? "+" : "−"}
          {cantidad}
          {limitado ? " " + unidad : ""}
        </Text>
      </Pulsable>
    )
  }
  const aviso = error || fallo
  return (
    <Dialogo
      visible
      hoja
      titulo={
        borrar
          ? `¿Borrar el dato ${dia ? `del ${dia}` : "de hoy"}?`
          : dia
            ? `${titulo} · ${dia}`
            : titulo
      }
      texto={
        borrar && actual !== null
          ? "Vas a borrar " +
            valorConUnidad(dato, actual) +
            ` del registro ${dia ? `del ${dia}` : "de hoy"}. Los demás datos se conservarán.`
          : ayuda
      }
      confirmar={borrar ? "Borrar" : "Guardar"}
      cancelar={borrar ? "Seguir editando" : "Cancelar"}
      peligro={borrar}
      ocupado={ocupado}
      alCancelar={cancelar}
      alConfirmar={confirmar}
    >
      {!borrar && (
        <View style={s.grupo}>
          <View style={s.fila}>
            {!limitado && paso(-1)}
            <View style={s.campo}>
              <Campo
                selectTextOnFocus
                etiqueta={sueno ? "Horas" : etiqueta}
                style={s.cifra}
                placeholder="—"
                value={texto}
                editable={!ocupado}
                onChangeText={(t) => cambiar(t, minutos)}
                keyboardType={teclado}
                returnKeyType={sueno ? "next" : "done"}
                submitBehavior="submit"
                onSubmitEditing={sueno ? () => minutosRef.current?.focus() : confirmar}
                autoFocus
                maxLength={14}
              />
            </View>
            {sueno && (
              <View style={s.campo}>
                <Campo
                  refCampo={minutosRef}
                  selectTextOnFocus
                  etiqueta="Minutos"
                  style={s.cifra}
                  placeholder="—"
                  value={minutos}
                  editable={!ocupado}
                  onChangeText={(m) => cambiar(texto, m)}
                  keyboardType="number-pad"
                  returnKeyType="done"
                  submitBehavior="submit"
                  onSubmitEditing={confirmar}
                  maxLength={6}
                />
              </View>
            )}
            {!limitado && paso(1)}
          </View>
          {limitado && (
            <View style={s.fila}>
              {paso(-1)}
              {paso(1)}
            </View>
          )}
        </View>
      )}
      {aviso !== "" && (
        <Aparicion>
          <AvisoDeError mensaje={aviso} />
        </Aparicion>
      )}
    </Dialogo>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 10 },
    fila: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
    campo: { flex: 1, minWidth: 0 },
    cifra: {
      fontFamily: tema.fuenteSemi,
      textAlign: "center",
      fontVariant: ["tabular-nums"],
      fontSize: 26,
      minHeight: 60,
      paddingHorizontal: 5,
      paddingVertical: 9,
    },
    ajuste: {
      minHeight: 60,
      minWidth: 64,
      borderRadius: radio.campo,
      paddingHorizontal: 8,
      backgroundColor: tema.acentoSuave,
      justifyContent: "center",
      alignItems: "center",
    },
    ancho: { flex: 1, minHeight: 46, paddingVertical: 8 },
    desactivado: { backgroundColor: tema.suave },
    cantidad: {
      fontFamily: tema.fuenteBoton,
      fontSize: 17,
      fontVariant: ["tabular-nums"],
      textAlign: "center",
      color: tema.acento,
    },
    tenue: { color: tema.textoTenue },
  }),
)
