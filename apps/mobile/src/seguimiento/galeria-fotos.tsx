import { useMemo, useState } from "react"
import { FlatList, StyleSheet, Text, View } from "react-native"
import type { MedioFoto } from "@alpha-omega/shared"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, useTema } from "../tema"
import { ComparadorFotos } from "./comparador-fotos"
import { fechaDeFoto } from "./estado-fotos"
import type { ApiMedios } from "./medios-api"
import { delMismoDia, nombreDePose, ORDEN_VISTAS, unicasPorId } from "./poses"
import { CabeceraFotos, OjoDePrivacidad } from "./privacidad-fotos"
import { FotoRecibida } from "./revision-solicitud"

type Dia = { fecha: string; fotos: MedioFoto[] }
function cronologia(fotos: MedioFoto[]) {
  const todas = unicasPorId(fotos)
    .filter((f) => f.estado === "disponible")
    .sort(
      (a, b) =>
        a.fechaToma.localeCompare(b.fechaToma) ||
        ORDEN_VISTAS.indexOf(a.vista) - ORDEN_VISTAS.indexOf(b.vista) ||
        (a.etiqueta ?? "").localeCompare(b.etiqueta ?? "", "es") ||
        delMismoDia(a, b),
    )
  const dias: Dia[] = []
  for (const foto of todas) {
    const anterior = dias.at(-1)
    if (anterior?.fecha === foto.fechaToma) anterior.fotos.push(foto)
    else dias.push({ fecha: foto.fechaToma, fotos: [foto] })
  }
  return { dias, todas }
}

type Propiedades = {
  clienteId: string
  fotos: MedioFoto[]
  api: ApiMedios
  volver: () => void
  ocultas: boolean
  alternar: () => void
  retirada: (foto: MedioFoto) => void
}

export function GaleriaFotos(props: Propiedades): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.pantalla}>
      <CabeceraFotos
        titulo="Galería por fecha"
        volver={props.volver}
        ocultas={props.ocultas}
        alternar={props.alternar}
      />
      {props.ocultas ? (
        <View style={s.resguardo}>
          <View style={s.circulo}>
            <OjoDePrivacidad tamano={32} color={s.icono.color} tachado />
          </View>
          <Text style={s.privado} accessibilityLiveRegion="polite">
            Fotos ocultas
          </Text>
          <Text style={s.explicacion}>Puedes volver a Progreso sin mostrarlas.</Text>
        </View>
      ) : (
        <Contenido {...props} />
      )}
    </View>
  )
}

// Al ocultar o salir se desmontan tanto la comparación como la foto ampliada.
// La lista solo necesita fechas y poses. Ninguna fila pide un enlace al aparecer.
function Contenido({ clienteId, fotos, api, retirada }: Propiedades): React.JSX.Element {
  const s = useEstilos()
  const { dias, todas } = useMemo(() => cronologia(fotos), [fotos])
  const [ampliada, ver] = useState<string | null>(null)
  return (
    <>
      <FlatList
        testID="galeria-fotos"
        data={dias}
        keyExtractor={(dia) => dia.fecha}
        initialNumToRender={4}
        maxToRenderPerBatch={6}
        windowSize={5}
        contentContainerStyle={s.lista}
        ListHeaderComponent={
          <View>
            <ComparadorFotos
              desdeResumen
              clienteActualId={clienteId}
              compacto
              fotos={fotos}
              api={api}
              puedeBorrar={(foto) => foto.origen === "cliente" && foto.autor.id === clienteId}
              alConfirmarBorrado={retirada}
            />
            {dias.length > 0 && (
              <View style={s.titulo}>
                <Text accessibilityRole="header" style={s.historial}>
                  Historial
                </Text>
                <Text style={s.numero}>
                  {todas.length === 1 ? "1 foto" : `${todas.length} fotos`}
                </Text>
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => <DiaDeFotos dia={item} ver={ver} />}
      />
      {ampliada !== null && (
        <FotoRecibida
          id={ampliada}
          fotos={todas}
          acceso={api.acceso}
          ver={ver}
          cerrar={() => ver(null)}
        />
      )}
    </>
  )
}

function DiaDeFotos({ dia, ver }: { dia: Dia; ver: (id: string) => void }): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const diaVisible = fechaDeFoto(dia.fecha)
  const repeticiones = new Map<string, number>()
  return (
    <View style={s.dia}>
      <Text accessibilityRole="header" style={s.fecha}>
        {diaVisible}
      </Text>
      <View style={s.fotos}>
        {dia.fotos.map((foto) => {
          const vista = nombreDePose(foto)
          const numero = (repeticiones.get(vista) ?? 0) + 1
          repeticiones.set(vista, numero)
          const origen = foto.origen === "profesional" ? "Entrenador" : "Tú"
          const posicion = numero > 1 ? ` · ${numero}` : ""
          return (
            <Pulsable
              key={foto.id}
              accessibilityLabel={`${vista}${posicion}, ${origen}. Ver foto del ${diaVisible}, de ${foto.autor.nombre}`}
              onPress={() => ver(foto.id)}
              style={s.toma}
            >
              <Icono nombre="fotos" color={tema.acento} tamano={19} />
              <View style={s.datos}>
                <Text style={s.pose}>
                  {vista}
                  {posicion}
                  {"\n"}
                  <Text style={s.origen}>{origen}</Text>
                </Text>
              </View>
              <Icono nombre="adelante" color={tema.textoTenue} tamano={15} />
            </Pulsable>
          )
        })}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    pantalla: { width: "100%", maxWidth: 640, alignSelf: "center", flex: 1, paddingTop: 6 },
    lista: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 40 },
    resguardo: {
      flex: 1,
      paddingHorizontal: 24,
      justifyContent: "center",
      alignItems: "center",
      gap: 10,
      paddingBottom: 54,
    },
    circulo: {
      width: 72,
      height: 72,
      borderRadius: 36,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.acentoSuave,
      marginBottom: 8,
    },
    icono: { color: tema.acento },
    privado: { ...tipo.titulo, color: tema.texto, textAlign: "center" },
    explicacion: { ...tipo.secundario, color: tema.textoSecundario, textAlign: "center" },
    historial: { ...tipo.titulo, color: tema.texto },
    titulo: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap",
      paddingTop: 22,
      paddingBottom: 6,
    },
    numero: { ...tipo.secundario, color: tema.textoSecundario },
    dia: {
      gap: 10,
      paddingTop: 14,
      paddingBottom: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: tema.borde,
    },
    fecha: { ...tipo.fila, fontFamily: tema.fuenteSemi, color: tema.texto },
    fotos: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
    toma: {
      flexBasis: 136,
      flexGrow: 1,
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 13,
      minHeight: 58,
      gap: 9,
      paddingVertical: 9,
      paddingHorizontal: 10,
      backgroundColor: tema.superficie,
    },
    pose: { fontFamily: tema.fuenteSemi, fontSize: 15, color: tema.texto },
    datos: { flex: 1, gap: 2 },
    origen: { ...tipo.secundario, fontSize: 13, color: tema.textoTenue },
  }),
)
