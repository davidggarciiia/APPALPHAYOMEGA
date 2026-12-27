import { useState } from "react"
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native"
import type { ListadoSesiones, Molestia, PlanVigente } from "@alpha-omega/shared"

import { Hoja } from "../../componentes/hoja"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { fechaLegible, hoyAgenda, sumarDias } from "../../entrenamiento/fechas"
import { fechaCorta, NOMBRES_DE_DIA } from "../../entrenamiento/plan/modelo"
import { radio, crearEstilos, useTema } from "../../tema"

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]

export function TiraSemana({
  semana,
  molestias,
  plan,
  lunes,
  hoy = hoyAgenda(),
  abrirSesion,
}: {
  semana: ListadoSesiones
  molestias: Molestia[]
  plan: PlanVigente | null
  lunes: string
  hoy?: string
  abrirSesion: (id: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const { fontScale, width } = useWindowDimensions()
  const [elegir, setElegir] = useState<string | null>(null)
  const delDia = semana.sesiones.filter((s) => s.agenda.fechaActual === elegir)
  const abiertas = new Set(molestias.filter((m) => m.estado === "abierta").map((m) => m.sesionId))
  const grande = fontScale > 1.3
  const compacta = width < 360 && !grande
  const conDeportes = !!plan?.bloque?.deportes.length
  const hechas = semana.sesiones.filter((sesion) => sesion.enviadoEn !== null).length
  const dias = DIAS.map((dia, i) => {
    const fecha = sumarDias(lunes, i)
    const programadas = semana.sesiones.filter((s) => s.agenda.fechaActual === fecha)
    const sesion = programadas[0]
    const varias = programadas.length > 1
    const entregas = programadas.filter((s) => s.enviadoEn !== null).length
    const enviada = !!sesion && entregas === programadas.length
    const abierta = programadas.some((s) => abiertas.has(s.agenda.id))
    const deportes =
      plan?.bloque?.deportes
        .filter((deporte) => deporte.dias.includes(i + 1))
        .map((deporte) => deporte.nombre) ?? []
    const pendiente = !!sesion && !enviada && fecha < hoy
    const estado = !sesion
      ? "sin fuerza"
      : enviada
        ? "hecha"
        : pendiente
          ? "sin enviar"
          : "pendiente"
    const nombreDia = NOMBRES_DE_DIA[i]!
    const numeroDia = Number(fecha.slice(8))
    const diaLegible = `${nombreDia[0]!.toLocaleUpperCase("es")}${nombreDia.slice(1)} ${numeroDia}`
    const detalle = varias
      ? `${programadas.length} sesiones, ${entregas} de ${programadas.length} enviadas`
      : `${sesion ? `${sesion.nombre}: ` : ""}${estado}`
    const informacion = `${detalle}.${abierta ? " Con molestia abierta." : ""}`
    const etiqueta = `${diaLegible}, ${informacion}${deportes.length ? ` Además ${deportes.join(" y ")}.` : ""}`
    const contenido = (
      <>
        {abierta && <View style={[s.marca, { backgroundColor: tema.error }]} />}
        <View style={compacta ? s.fechaCompacta : s.diaYNumero}>
          <Text style={s.dia}>{dia}</Text>
          <Text style={s.numero}>{numeroDia}</Text>
        </View>
        <View
          style={[
            s.estado,
            enviada && s.enviada,
            pendiente && s.sinBorde,
            !sesion && s.sinBorde,
            varias && s.contador,
          ]}
        >
          {varias ? (
            <Text
              style={[
                s.fraccion,
                enviada && { color: tema.sobreExito },
                pendiente && { color: tema.aviso },
              ]}
            >
              {entregas}/{programadas.length}
            </Text>
          ) : enviada ? (
            <Icono nombre="hecho" color={tema.sobreExito} tamano={18} />
          ) : pendiente ? (
            <Icono nombre="reloj" color={tema.aviso} tamano={19} />
          ) : !sesion ? (
            <Text style={s.guion}>−</Text>
          ) : null}
        </View>
        {Platform.OS === "web" && sesion && (
          <Text style={s.soloLectura}>{`${fecha === hoy ? "Hoy. " : ""}${informacion}`}</Text>
        )}
        {conDeportes && (
          <Text style={s.deporte} numberOfLines={1}>
            {deportes.join(" · ") || " "}
          </Text>
        )}
      </>
    )
    const estilo = [
      s.celda,
      compacta && s.celdaCompacta,
      grande && s.celdaGrande,
      fecha === hoy && s.hoy,
    ]
    return sesion ? (
      <Pulsable
        key={fecha}
        style={estilo}
        accessibilityLabel={Platform.OS === "web" ? undefined : etiqueta}
        accessibilityState={Platform.OS === "web" ? undefined : { selected: fecha === hoy }}
        accessibilityHint={varias ? "Elige qué sesión abrir" : undefined}
        onPress={() => (varias ? setElegir(fecha) : abrirSesion(sesion.agenda.id))}
      >
        {contenido}
      </Pulsable>
    ) : (
      <View
        key={fecha}
        style={estilo}
        accessible
        accessibilityLabel={etiqueta}
        accessibilityState={{ selected: fecha === hoy }}
      >
        {contenido}
      </View>
    )
  })
  return (
    <View style={s.grupo}>
      <View style={s.cabecera}>
        <Text style={s.fecha}>
          {fechaCorta(lunes)} – {fechaCorta(sumarDias(lunes, 6))}
        </Text>
        <Text style={s.cuenta}>
          <Text style={s.hechas}>{hechas}</Text>
          {` de ${semana.total} ${semana.total === 1 ? "hecha" : "hechas"}`}
        </Text>
      </View>
      {grande ? (
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={s.tiraGrande}>
          {dias}
        </ScrollView>
      ) : (
        <View style={[s.tira, width < 372 && !compacta && s.estrecha]}>{dias}</View>
      )}
      {semana.total > 1 && (
        <Hoja
          visible={!!elegir && delDia.length > 0}
          titulo={elegir ? fechaLegible(elegir) : undefined}
          alCerrar={() => setElegir(null)}
          anchoMaximo={560}
        >
          <View style={s.grupo}>
            {delDia.map((sesion) => {
              const id = sesion.agenda.id
              const estado = sesion.enviadoEn
                ? "Enviada"
                : sesion.agenda.fechaActual < hoy
                  ? "Sin enviar"
                  : "Pendiente"
              const aviso = abiertas.has(id) ? " · Molestia abierta" : ""
              return (
                <Pulsable
                  key={id}
                  style={s.opcion}
                  accessibilityLabel={
                    Platform.OS === "web"
                      ? undefined
                      : `${sesion.nombre}, ${estado.toLowerCase()}${aviso}`
                  }
                  onPress={() => {
                    setElegir(null)
                    abrirSesion(id)
                  }}
                >
                  <Icono
                    nombre={sesion.enviadoEn ? "hecho" : "reloj"}
                    color={sesion.enviadoEn ? tema.exito : tema.aviso}
                    tamano={21}
                  />
                  <View style={s.detalle}>
                    <Text style={s.tituloOpcion}>{sesion.nombre}</Text>
                    <Text style={s.fecha}>
                      {estado}
                      {aviso}
                    </Text>
                  </View>
                  <Icono nombre="adelante" color={tema.textoTenue} tamano={17} />
                </Pulsable>
              )
            })}
          </View>
        </Hoja>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 12 },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    fecha: { fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18, color: tema.textoTenue },
    cuenta: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      lineHeight: 20,
      color: tema.textoSecundario,
    },
    hechas: { color: tema.acento },
    soloLectura: { position: "absolute", overflow: "hidden", width: 1, height: 1, opacity: 0 },
    estrecha: { marginHorizontal: -6 },
    tiraGrande: { flexGrow: 1, gap: 4 },
    celdaGrande: { flex: 0, width: 56 },
    tira: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
    celda: {
      flex: 1,
      minWidth: 44,
      minHeight: 86,
      borderRadius: radio.tarjetaInterna,
      backgroundColor: tema.superficie,
      borderWidth: 1,
      borderColor: tema.borde,
      paddingVertical: 8,
      alignItems: "center",
      gap: 4,
    },
    // Cuatro días y tres en móviles pequeños, en vez de dejar el domingo fuera de pantalla.
    celdaCompacta: { flexBasis: "22%", minWidth: 62, minHeight: 62 },
    fechaCompacta: { flexDirection: "row", alignItems: "center", gap: 4 },
    diaYNumero: { alignItems: "center", gap: 4 },
    hoy: { backgroundColor: tema.superficieAlta, borderColor: tema.acento },
    dia: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12, lineHeight: 16 },
    numero: {
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 16,
      lineHeight: 20,
      fontVariant: ["tabular-nums"],
    },
    estado: {
      width: 24,
      height: 24,
      borderWidth: 1.5,
      borderRadius: 8,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    enviada: { backgroundColor: tema.exito, borderColor: tema.exito },
    sinBorde: { borderWidth: 0 },
    contador: { width: "auto", minWidth: 28, paddingHorizontal: 3, borderWidth: 0 },
    fraccion: {
      fontFamily: tema.fuenteSemi,
      fontSize: 13,
      color: tema.texto,
      fontVariant: ["tabular-nums"],
    },
    opcion: {
      paddingVertical: 12,
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      borderRadius: 14,
      backgroundColor: tema.superficieAlta,
    },
    detalle: { flex: 1, gap: 3 },
    tituloOpcion: { color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 16 },
    guion: { fontFamily: tema.fuenteTexto, fontSize: 21, lineHeight: 24, color: tema.marcador },
    marca: { position: "absolute", top: 3, right: 3, height: 6, width: 6, borderRadius: 2 },
    deporte: { fontFamily: tema.fuenteBoton, fontSize: 11, lineHeight: 14, color: tema.naranja },
  }),
)
