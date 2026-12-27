import { useState } from "react"
import { Keyboard, Platform, ScrollView, StyleSheet, Text, View } from "react-native"
import { fichasDelPatron } from "./cargar-rutina"
import { BotonExportarRutina } from "./pdf/boton"
import { EditorPatron } from "./editor-patron"
import { useEdicionRutina, type PropsRutina } from "./use-edicion-rutina"
import {
  AvisoDeError,
  BotonPrincipal,
  BotonEnlace,
  BotonSecundario,
  Campo,
  PantallaDeFormulario,
} from "../componentes/formulario"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { Pulsable } from "../componentes/pulsable"
import { Dialogo } from "../componentes/dialogo"
import { Hoja } from "../componentes/hoja"
import { crearEstilos } from "../tema"

export function EditorRutina(props: PropsRutina & { volver?: () => void }): React.JSX.Element {
  const { id, catalogo, volver } = props
  const s = useEstilos()
  const {
    nombre,
    setNombre,
    sesiones,
    setSesiones,
    original,
    leer,
    error,
    falta,
    preparando,
    guardando,
    obsoleta,
    cambiaAccion,
    sinAcceso,
    sinGuardar,
    proteccion,
    guardar,
    datosDeRutina,
  } = useEdicionRutina(props)
  const [pregunta, preguntar] = useState(false)
  const [pdf, exportar] = useState(false)
  const bloqueado = guardando || preparando
  const aviso = falta || error
  const recargar = () => {
    if (bloqueado) return
    Keyboard.dismiss()
    if (sinGuardar) preguntar(true)
    else leer()
  }

  const pie = original ? (
    <View style={s.pie}>
      {!!aviso && (
        <ScrollView style={s.aviso} keyboardShouldPersistTaps="handled">
          <AvisoDeError mensaje={aviso} />
          {!!error && !falta && id !== "nueva" && (
            <BotonEnlace
              texto="Recargar rutina del servidor"
              onPress={recargar}
              deshabilitado={bloqueado}
            />
          )}
        </ScrollView>
      )}
      <View style={s.acciones}>
        <Pulsable
          style={s.pdf}
          disabled={bloqueado}
          accessibilityLabel="PDF de la rutina"
          accessibilityHint="Elegir las fotos y exportar el documento"
          onPress={() => {
            Keyboard.dismiss()
            exportar(true)
          }}
        >
          <Text style={s.textoPdf}>PDF</Text>
        </Pulsable>
        <View style={s.guardar}>
          <BotonPrincipal
            texto={obsoleta ? "Guardar como copia" : "Guardar rutina"}
            ocupado={bloqueado}
            deshabilitado={cambiaAccion}
            onPress={guardar}
            sinMargen
            compacto
            acabado="metal"
          />
        </View>
      </View>
    </View>
  ) : null

  return (
    <PantallaDeFormulario sinTarjeta pie={pie}>
      {proteccion}
      <Dialogo
        visible={pregunta}
        titulo="¿Recargar la rutina?"
        texto="La versión del servidor sustituirá tus cambios sin guardar. Si falla la descarga, se conservará tu edición."
        confirmar="Recargar y descartar"
        cancelar="Seguir editando"
        peligro
        alCancelar={() => preguntar(false)}
        alConfirmar={() => {
          preguntar(false)
          leer()
        }}
      />
      {!original && preparando && (
        <GrupoEsqueletos>
          <View
            style={s.formulario}
            accessible
            accessibilityLabel="Cargando rutina"
            accessibilityRole="progressbar"
          >
            <Esqueleto alto={52} />
            <Esqueleto alto={120} radio={18} />
            <Esqueleto alto={120} radio={18} />
          </View>
        </GrupoEsqueletos>
      )}
      {!original && !!error && (
        <View style={s.formulario}>
          <AvisoDeError mensaje={error} />
          {!sinAcceso && id !== "nueva" && (
            <BotonSecundario texto="Recargar rutina del servidor" onPress={recargar} />
          )}
        </View>
      )}
      {original && (
        <View
          style={[s.formulario, bloqueado && s.enEspera]}
          pointerEvents={bloqueado ? "none" : "auto"}
          aria-hidden={bloqueado}
          importantForAccessibility={bloqueado ? "no-hide-descendants" : "auto"}
          {...(Platform.OS === "web" && bloqueado ? { inert: true } : {})}
        >
          <View style={s.nombre}>
            <Campo
              etiqueta="Nombre de la rutina"
              placeholder="Ej. Fuerza · Dos días"
              value={nombre}
              onChangeText={setNombre}
              maxLength={120}
            />
            {id !== "nueva" && <Text style={s.ayuda}>Los planes ya asignados se mantienen.</Text>}
          </View>
          <EditorPatron
            key={original.lectura}
            sesiones={sesiones}
            cambiar={setSesiones}
            catalogo={catalogo}
          />
        </View>
      )}
      {volver && (
        <BotonEnlace texto="Volver a rutinas" onPress={volver} deshabilitado={guardando} />
      )}
      <Hoja visible={pdf && !!original} titulo="Exportar rutina" alCerrar={() => exportar(false)}>
        {pdf && original && (
          <View style={s.formulario}>
            <Text style={s.tituloPdf}>{nombre.trim() || "Rutina"}</Text>
            <BotonExportarRutina
              preparar={async (signal) => {
                const datos = datosDeRutina()
                const fichas = await fichasDelPatron(datos.patron, catalogo, {}, signal).then(
                  (r) => r.fichas,
                  () => undefined,
                )
                return {
                  ...datos,
                  fichas,
                  nombres: Object.fromEntries(
                    sesiones.flatMap((s) => s.ejercicios.map((e) => [e.ejercicioId, e.nombre])),
                  ),
                }
              }}
            />
          </View>
        )}
      </Hoja>
    </PantallaDeFormulario>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    formulario: { gap: 14 },
    nombre: { gap: 6 },
    ayuda: { ...tipo.secundario, color: tema.textoTenue },
    pie: {
      paddingHorizontal: 20,
      paddingVertical: 10,
      gap: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tema.borde,
      backgroundColor: tema.fondo,
      maxHeight: "50%",
    },
    aviso: { flexGrow: 0, flexShrink: 1 },
    acciones: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
    pdf: {
      borderRadius: 26,
      minHeight: 52,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      paddingHorizontal: 18,
      justifyContent: "center",
      alignItems: "center",
    },
    textoPdf: { fontFamily: tema.fuenteBoton, fontSize: 15, color: tema.texto },
    guardar: { flexBasis: 168, flexGrow: 1, minWidth: 0 },
    enEspera: { opacity: 0.64 },
    tituloPdf: { ...tipo.fila, color: tema.texto },
  }),
)
