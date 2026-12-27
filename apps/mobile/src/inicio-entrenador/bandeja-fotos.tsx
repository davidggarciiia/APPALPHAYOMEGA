import { useMemo, useState } from "react"
import { Platform, StyleSheet, Text, View } from "react-native"
import type { Href } from "expo-router"
import type { BandejaFotos } from "@alpha-omega/shared"
import portada from "../../assets/fotos-progreso.webp"
import { Aviso } from "../componentes/aviso"
import { BotonSecundario } from "../componentes/botones"
import { Esqueleto, GrupoEsqueletos } from "../componentes/esqueleto"
import { FotoPortada } from "../componentes/foto-portada"
import { Buscador } from "../componentes/buscador"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { hoyAgenda } from "../entrenamiento/fechas"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { plazoDeFotos, fechaDeFoto } from "../seguimiento/estado-fotos"
import { crearEstilos, espacio, marca, oscuro, radio, useTema } from "../tema"
import { nombreCliente, normalizar } from "./actividad-semanal"
import { useSubrayado } from "../componentes/subrayado"
import { Actualizar } from "../componentes/actualizar"
import { useBandejaFotos } from "./use-bandeja-fotos"

type Cliente = BandejaFotos["clientes"][number]
const FILTROS = { todos: "Todos", recibidas: "Por revisar", pendientes: "En espera" } as const
type Filtro = keyof typeof FILTROS
const TRAMO = 20

const tieneRecibidas = (c: Cliente): boolean => c.recibidas > 0 || !!c.directas

function paraRevisar(c: Cliente, hoy: string): number {
  if (tieneRecibidas(c)) return 0
  if (c.fechaLimite && c.fechaLimite < hoy) return 1
  return c.pendientes ? 2 : 3
}

function detalle(c: Cliente): string {
  const lineas = [
    c.directas
      ? c.directas === 1
        ? "1 foto del cliente"
        : c.directas + " fotos del cliente"
      : null,
    c.recibidas
      ? c.recibidas === 1
        ? "1 vista por revisar"
        : `${c.recibidas} vistas por revisar`
      : null,
    c.pendientes ? (c.pendientes === 1 ? "Falta 1 vista" : `Faltan ${c.pendientes} vistas`) : null,
  ].filter(Boolean)
  if (lineas.length) return lineas.join(" · ")
  return c.ultimaToma ? `Última foto · ${fechaDeFoto(c.ultimaToma)}` : "Sin fotos todavía"
}

export function BandejaFotosEntrenador({
  pedir,
  abrir,
  volver,
}: {
  pedir: PeticionAutenticada
  abrir: (ruta: Href) => void
  volver: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const { clientes, falta, cargando, actualizar } = useBandejaFotos(pedir)
  const [filtro, filtrar] = useState<Filtro>("todos")
  const [texto, buscar] = useState("")
  const [limite, ampliar] = useState(TRAMO)
  const hoy = hoyAgenda()
  const grupos = useMemo(() => {
    const todos = [...(clientes ?? [])].sort(
      (a, b) =>
        paraRevisar(a, hoy) - paraRevisar(b, hoy) ||
        (a.fechaLimite ?? "9999-12-31").localeCompare(b.fechaLimite ?? "9999-12-31") ||
        nombreCliente(a).localeCompare(nombreCliente(b), "es"),
    )
    return {
      todos,
      nombres: new Map(todos.map((c) => [c.clienteId, normalizar(nombreCliente(c))])),
      recibidas: todos.filter(tieneRecibidas),
      pendientes: todos.filter((c) => c.pendientes > 0),
    }
  }, [clientes, hoy])
  const terminos = normalizar(texto).split(/\s+/).filter(Boolean)
  const coincide = (c: Cliente) => {
    const nombre = grupos.nombres.get(c.clienteId) ?? ""
    return terminos.every((t) => nombre.includes(t))
  }
  const visibles = terminos.length ? grupos[filtro].filter(coincide) : grupos[filtro]
  const fueraDeFiltro =
    filtro !== "todos" && !!terminos.length && !visibles.length && grupos.todos.some(coincide)
  const subrayado = useSubrayado(clientes?.length ? filtro : null)
  const elegir = (valor: Filtro) => {
    filtrar(valor)
    ampliar(TRAMO)
  }
  return (
    <View style={s.contenido}>
      <View style={s.portada}>
        <FotoPortada fuente={portada} />
        <View style={s.barra}>
          <Pulsable onPress={volver} style={s.volver} accessibilityLabel="Volver al inicio">
            <Icono nombre="atras" color={marca.marfil} tamano={18} />
            <Text style={s.atras}>Inicio</Text>
          </Pulsable>
          <Actualizar
            etiqueta="Actualizar fotos"
            ocupado={cargando}
            actualizar={actualizar}
            sobreFoto
          />
        </View>
        <Text style={s.titulo} accessibilityRole="header" aria-level={1}>
          Fotos de{"\n"}progreso
        </Text>
      </View>
      {falta && (
        <View style={s.contenido}>
          <Aviso
            tipo="error"
            mensaje={falta.texto}
            alReintentar={falta.reintentable ? actualizar : undefined}
          />
          {!falta.sesionCaducada && (
            <BotonSecundario texto="Abrir clientes" onPress={() => abrir("/cartera")} sinMargen />
          )}
        </View>
      )}
      {cargando && !clientes && (
        <GrupoEsqueletos>
          {[1, 2, 3].map((i) => (
            <Esqueleto key={i} alto={70} />
          ))}
        </GrupoEsqueletos>
      )}
      {clientes?.length === 0 && (
        <View style={s.contenido}>
          <Text style={s.texto}>
            Cuando activen su cuenta, podrás pedir fotos y comparar tomas desde aquí.
          </Text>
          <BotonSecundario
            texto="Dar de alta a un cliente"
            onPress={() => abrir("/cliente/nuevo")}
            sinMargen
          />
        </View>
      )}
      {!!clientes?.length && (
        <>
          <View style={s.filtros}>
            {(Object.keys(FILTROS) as Filtro[]).map((valor) => (
              <Pulsable
                key={valor}
                onLayout={(evento) => subrayado.medir(valor, evento)}
                style={[s.filtro, valor === filtro && subrayado.estatico && s.elegido]}
                accessibilityState={{ selected: valor === filtro }}
                onPress={() => elegir(valor)}
              >
                <Text style={[s.numero, valor === filtro && s.marcado]}>
                  {grupos[valor].length}
                </Text>
                <Text style={[s.rotulo, valor === filtro && s.marcado]}>{FILTROS[valor]}</Text>
              </Pulsable>
            ))}
            {subrayado.linea}
          </View>
          <Buscador
            placeholder="Buscar cliente"
            etiqueta="Buscar cliente"
            texto={texto}
            cambiar={(t) => {
              buscar(t)
              ampliar(TRAMO)
            }}
          />
          {!visibles.length ? (
            <View style={s.contenido}>
              <Text style={s.texto} accessibilityLiveRegion="polite">
                {fueraDeFiltro
                  ? "Hay coincidencias fuera de este filtro."
                  : terminos.length
                    ? "No hay coincidencias en esta vista."
                    : filtro === "recibidas"
                      ? "No quedan fotos por revisar."
                      : "Nadie tiene fotos pendientes de enviar."}
              </Text>
              <BotonSecundario
                texto={fueraDeFiltro ? "Ver en Todos" : "Mostrar todos"}
                sinMargen
                onPress={() => {
                  if (!fueraDeFiltro) buscar("")
                  elegir("todos")
                }}
              />
            </View>
          ) : (
            <View>
              {visibles.slice(0, limite).map((c) => {
                const nombre = nombreCliente(c)
                const estado = detalle(c)
                const plazo = c.fechaLimite ? plazoDeFotos(c.fechaLimite, hoy) : ""
                return (
                  <Pulsable
                    key={c.clienteId}
                    style={s.fila}
                    accessibilityHint={`Abre las fotos de progreso de ${nombre}`}
                    accessibilityLabel={
                      Platform.OS === "web"
                        ? undefined
                        : [`Fotos de ${nombre}`, estado, plazo].filter(Boolean).join(". ")
                    }
                    onPress={() =>
                      abrir({
                        pathname: "/entrenador/cliente/[id]/fotos",
                        params: { id: c.clienteId },
                      })
                    }
                  >
                    <View style={[s.icono, tieneRecibidas(c) && s.porRevisar]}>
                      <Icono
                        nombre="fotos"
                        tamano={21}
                        color={tieneRecibidas(c) ? tema.acento : tema.textoTenue}
                      />
                    </View>
                    <View style={s.titulares}>
                      <Text style={s.nombre}>{nombre}</Text>
                      <Text style={[s.detalle, tieneRecibidas(c) && s.marcado]}>{estado}</Text>
                      {c.fechaLimite && (
                        <Text style={[s.detalle, c.fechaLimite <= hoy && s.aviso]}>{plazo}</Text>
                      )}
                    </View>
                    <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
                  </Pulsable>
                )
              })}
              {limite < visibles.length && (
                <BotonSecundario
                  texto={`Ver más · quedan ${visibles.length - limite}`}
                  onPress={() => ampliar(limite + TRAMO)}
                />
              )}
            </View>
          )}
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    contenido: { gap: espacio[12] },
    portada: {
      backgroundColor: oscuro.tema.fondo,
      overflow: "hidden",
      marginHorizontal: -20,
      marginTop: -8,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 16,
      minHeight: 158,
      gap: 12,
      justifyContent: "space-between",
      alignItems: "flex-start",
    },
    volver: { flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 12 },
    atras: { ...tipo.cuerpo, color: marca.marfil, fontFamily: tema.fuenteSemi },
    titulo: {
      fontFamily: tema.fuentePortada,
      textTransform: "uppercase",
      fontSize: 38,
      lineHeight: 43,
      letterSpacing: -0.4,
      color: marca.marfil,
    },
    barra: {
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
    },
    texto: { ...tipo.cuerpo, color: tema.textoSecundario },
    filtros: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
      borderBottomWidth: 1,
      borderColor: tema.borde,
    },
    filtro: {
      flex: 1,
      minWidth: 83,
      paddingVertical: 8,
      gap: 2,
      alignItems: "center",
      justifyContent: "center",
      borderBottomWidth: 2,
      borderColor: "transparent",
    },
    elegido: { borderColor: tema.acento },
    numero: { ...tipo.reloj, color: tema.texto, textAlign: "center" },
    rotulo: { ...tipo.secundario, textAlign: "center", fontFamily: tema.fuenteSemi },
    marcado: { color: tema.acento },
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderColor: tema.borde,
    },
    icono: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.campo,
      backgroundColor: tema.superficieAlta,
    },
    porRevisar: { backgroundColor: tema.acentoSuave },
    titulares: { flex: 1, gap: 4 },
    nombre: { ...tipo.fila, color: tema.texto },
    detalle: tipo.secundario,
    aviso: { color: tema.aviso, fontFamily: tema.fuenteSemi },
  }),
)
