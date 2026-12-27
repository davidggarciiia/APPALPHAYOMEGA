import { memo, useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { Aparicion } from "../componentes/aparicion"
import { FlechaDesplegable } from "../componentes/flecha-desplegable"
import { Pulsable } from "../componentes/pulsable"
import { Icono, type NombreIcono } from "../componentes/iconos"
import { AvisoDeError, BotonEnlace } from "../componentes/formulario"
import { Esqueleto } from "../componentes/esqueleto"
import { useEntrenamiento } from "../entrenamiento/use-entrenamiento"
import { descripcionNovedad } from "../entrenamiento/novedades"
import { tiempoRelativo } from "../lib/tiempo-relativo"
import { useValoraciones } from "../seguimiento/use-valoraciones"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { comprobarDestinatario, contadoresEntrenamiento, type BuzonCliente } from "./cargar"
import { CanalesAvisos, useDestinosAvisos } from "./canales"
import { useNotificaciones } from "./contexto"
import { cargarHistorial, vistaPrevia } from "./historial"

function iconoPara(tipo: string): NombreIcono {
  switch (tipo) {
    case "comentario":
      return "comentario"
    case "molestia":
    case "molestia_atendida":
      return "aviso"
    case "fecha_cambiada":
      return "plan"
    case "fotosRecibidas":
      return "fotos"
    default:
      return "entreno"
  }
}

export const ClienteAvisos = memo(function ClienteAvisos({
  cliente,
  sinLeer,
}: {
  cliente: BuzonCliente
  sinLeer: number
}): React.JSX.Element | null {
  const s = useEstilos()
  const { tema } = useTema()
  const { width, fontScale } = useWindowDimensions()
  const buzon = useNotificaciones()
  const api = useEntrenamiento()
  const fotos = useValoraciones()
  const destino = useDestinosAvisos(cliente, "entrenador")
  const [abierto, mostrar] = useState(false)
  const [intento, reintentar] = useState(0)
  const [carga, completar] = useState<{ cliente: BuzonCliente; datos: BuzonCliente | null } | null>(
    null,
  )
  const [abriendo, marcar] = useState(false)
  const [fallo, avisar] = useState(false)
  const turno = useRef(0)
  const bloqueo = useRef(false)
  const ultima = useRef(-Infinity)
  const revocar = buzon?.accesoRevocado
  useFocusEffect(
    useCallback(() => {
      turno.current++
      bloqueo.current = false
      marcar(false)
      return () => {
        turno.current++
      }
    }, [cliente.id]),
  )
  useFocusEffect(
    useCallback(() => {
      if (!abierto) return
      const controlador = new AbortController()
      completar(null)
      void cargarHistorial(cliente, api, fotos, controlador.signal)
        .then((datos) => {
          if (!controlador.signal.aborted) completar({ cliente, datos })
        })
        .catch((e: unknown) => {
          if (!controlador.signal.aborted && !revocar?.(e)) completar({ cliente, datos: null })
        })
      return () => controlador.abort()
    }, [abierto, api, cliente, fotos, intento, revocar]),
  )
  if (!buzon) return null
  const principal = vistaPrevia(cliente)
  const cuenta =
    contadoresEntrenamiento(cliente.entrenamiento).total +
    (cliente.seguimiento.total ?? cliente.seguimiento.avisos.length)
  const historial = cuenta > 1 || !principal
  const foto = principal?.canal === "seguimiento" ? principal.aviso : null
  const sesion = principal?.canal === "entrenamiento" ? principal.aviso : null
  const nueva = sesion ? !sesion.leidaEn : !!foto?.vigente && !foto.leidoEn
  const disponible = !!sesion || !!foto?.vigente
  const evento = sesion
    ? descripcionNovedad(sesion, true)
    : foto?.vigente
      ? "Envió fotos"
      : foto
        ? "Fotos revisadas"
        : "Ver historial"
  const fecha = sesion?.creadaEn ?? foto?.creadoEn
  const tiempo = fecha ? tiempoRelativo(fecha, Date.now()) : ""
  const compacto = width < 360 || fontScale > 1.3
  const historialCargado = carga?.cliente === cliente ? carga : null
  const leer = async () => {
    if (
      !principal ||
      !disponible ||
      bloqueo.current ||
      buzon.marcando ||
      Date.now() - ultima.current < 350
    )
      return
    ultima.current = Date.now()
    bloqueo.current = true
    marcar(true)
    avisar(false)
    const visita = turno.current
    try {
      if (nueva) {
        if (sesion) {
          await api.leerNovedades(sesion.sesionId, { novedadIds: [sesion.id] })
          if (visita === turno.current) buzon.confirmarEntrenamiento(cliente.id, sesion.id)
        } else if (foto) {
          const listado = await fotos.leerAvisos(cliente.id, [foto.id])
          comprobarDestinatario(cliente.id, listado.avisos)
          if (visita === turno.current) buzon.confirmarSeguimiento(cliente.id, listado)
        }
      }
    } catch (error) {
      if (visita !== turno.current || buzon.accesoRevocado(error)) return
      avisar(true)
    } finally {
      if (visita === turno.current) {
        bloqueo.current = false
        marcar(false)
      }
    }
    if (visita !== turno.current) return
    if (sesion) destino.sesion(sesion.sesionId)
    else if (foto) destino.seguimiento(foto)
  }
  const etiqueta =
    [cliente.nombre, evento, tiempo].filter(Boolean).join(", ") + (nueva ? ", sin leer" : "")
  const detalle = abierto ? `${cuenta} ${cuenta === 1 ? "aviso" : "avisos"}` : evento
  const titulo = (
    <>
      {(!compacto || !historial) && (
        <View aria-hidden style={[s.icono, nueva && s.iconoNuevo]}>
          <Icono
            nombre={iconoPara(principal?.aviso.tipo ?? "notificaciones")}
            tamano={19}
            color={nueva ? tema.acento : tema.textoTenue}
          />
          {nueva && <View style={s.punto} />}
        </View>
      )}
      <View style={s.textos}>
        <View style={s.lineaNombre}>
          <Text
            accessibilityRole={
              Platform.OS === "web" && disponible && !abierto ? undefined : "header"
            }
            aria-level={Platform.OS === "web" && disponible && !abierto ? undefined : 2}
            style={s.nombre}
          >
            {cliente.nombre}
          </Text>
          {!!tiempo && !abierto && !compacto && !historial && <Text style={s.hora}>{tiempo}</Text>}
        </View>
        <Text style={[s.detalle, nueva && s.nuevo]}>{detalle}</Text>
        {!abierto && (historial || compacto) && !!tiempo && <Text style={s.hora}>{tiempo}</Text>}
      </View>
    </>
  )
  const acceso = historial ? (sinLeer > 0 ? `${sinLeer} sin leer` : `${cuenta} avisos`) : ""
  return (
    <View style={s.tarjeta}>
      <View style={s.cabecera}>
        {disponible && !abierto ? (
          <Pulsable
            style={s.entrada}
            disabled={abriendo || buzon.marcando}
            accessibilityState={{ busy: abriendo }}
            accessibilityLabel={Platform.OS === "web" ? undefined : etiqueta}
            onPress={() => void leer()}
          >
            {titulo}
            {Platform.OS === "web" && nueva && <Text style={s.lectura}>sin leer</Text>}
          </Pulsable>
        ) : (
          <View style={s.entrada}>{titulo}</View>
        )}
        {historial && (
          <Pulsable
            style={s.ver}
            onPress={() => mostrar(!abierto)}
            accessibilityLabel={`${abierto ? "Ocultar" : "Ver"} ${cuenta} avisos de ${cliente.nombre}${sinLeer ? ", " + acceso : ""}`}
            accessibilityState={{ expanded: abierto }}
            disabled={abriendo}
          >
            <Text style={[s.numero, sinLeer > 0 && s.dorado]}>{acceso}</Text>
            <FlechaDesplegable abierta={abierto} />
          </Pulsable>
        )}
      </View>
      {fallo && (
        <AvisoDeError mensaje="No se pudo guardar la lectura. Vuelve a abrir el aviso para reintentar." />
      )}
      {abierto && (
        <Aparicion style={s.historial}>
          {!historialCargado ? (
            <Esqueleto alto={72} />
          ) : historialCargado.datos ? (
            <CanalesAvisos modo="entrenador" cliente={historialCargado.datos} />
          ) : (
            <>
              <AvisoDeError mensaje="No se pudo abrir el historial." />
              <BotonEnlace texto="Reintentar" onPress={() => reintentar((n) => n + 1)} />
            </>
          )}
        </Aparicion>
      )}
    </View>
  )
})

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    tarjeta: { backgroundColor: tema.superficie, borderRadius: radio.tarjeta },
    cabecera: { flexDirection: "row", alignItems: "center" },
    entrada: {
      flex: 1,
      minHeight: 68,
      paddingVertical: espacio[12],
      paddingHorizontal: espacio[12],
      gap: espacio[12],
      flexDirection: "row",
      alignItems: "center",
      borderRadius: radio.tarjeta,
    },
    icono: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: tema.fondo,
      justifyContent: "center",
      alignItems: "center",
    },
    iconoNuevo: { backgroundColor: tema.acentoSuave },
    punto: {
      position: "absolute",
      right: -1,
      top: 0,
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 2,
      borderColor: tema.superficie,
      backgroundColor: tema.acento,
    },
    lectura: { position: "absolute", width: 1, height: 1, left: 0, opacity: 0, overflow: "hidden" },
    textos: { flex: 1, gap: 2 },
    lineaNombre: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: espacio[8],
      flexWrap: "wrap",
    },
    nombre: { ...tipo.fila, fontSize: 16, lineHeight: 21, flexShrink: 1, color: tema.texto },
    detalle: { ...tipo.cuerpo, color: tema.textoSecundario, fontSize: 14, lineHeight: 20 },
    nuevo: { color: tema.texto },
    hora: { ...tipo.secundario, ...tipo.cifras, fontSize: 12, lineHeight: 17 },
    ver: {
      maxWidth: "35%",
      minWidth: 72,
      justifyContent: "center",
      alignItems: "center",
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: tema.borde,
      paddingHorizontal: espacio[8],
      gap: 2,
    },
    numero: {
      ...tipo.secundario,
      ...tipo.cifras,
      fontFamily: tema.fuenteSemi,
      textAlign: "center",
    },
    dorado: { color: tema.acento },
    historial: {
      borderTopWidth: 1,
      borderColor: tema.borde,
      paddingVertical: espacio[8],
      paddingHorizontal: espacio[4],
      gap: espacio[8],
    },
  }),
)
