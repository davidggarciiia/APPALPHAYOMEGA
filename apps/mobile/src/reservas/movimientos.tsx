import { useCallback, useEffect, useRef, useState } from "react"
import { Text, View } from "react-native"
import { ZONA_AGENDA, type MovimientoBono } from "@alpha-omega/shared"
import { AvisoDeError, BotonSecundario } from "../componentes/formulario"
import { faltaDe } from "../lib/errores"
import { creditosTexto, mesTexto, nombreServicio } from "./agenda"
import type { ApiReservas } from "./api"
import { useEstilos } from "./estilos"

const fecha = new Intl.DateTimeFormat("es-ES", {
  timeZone: ZONA_AGENDA,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})
const tipos = { carga: "Carga", consumo: "Consumo", ajuste: "Ajuste", devolucion: "Devolución" }

export function Movimientos({
  api,
  clienteId,
  revocar,
}: {
  api: ApiReservas
  clienteId: string
  revocar: (causa: unknown) => void
}): React.JSX.Element {
  const s = useEstilos()
  const [filas, setFilas] = useState<MovimientoBono[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [ocupado, cargando] = useState(false)
  const [error, setError] = useState("")
  const version = useRef(0)
  const leer = useCallback(
    async (desde: number) => {
      const actual = ++version.current
      setError("")
      cargando(true)
      try {
        const pagina = await api.movimientos(clienteId, desde)
        if (actual !== version.current) return
        if (!pagina.movimientos.length && pagina.total > desde)
          throw new Error("Listado desactualizado")
        setTotal(pagina.total)
        setFilas((prev) => {
          const lista = desde ? [...prev, ...pagina.movimientos] : pagina.movimientos
          return Array.from(new Map(lista.map((m) => [m.id, m])).values())
        })
      } catch (e) {
        if (actual !== version.current) return
        const fallo = faltaDe(e, "No se pudieron cargar los movimientos.")
        if (!fallo.reintentable) revocar(e)
        else setError(fallo.texto)
      } finally {
        if (actual === version.current) cargando(false)
      }
    },
    [api, clienteId, revocar],
  )
  useEffect(() => {
    void leer(0)
    return () => {
      version.current++
    }
  }, [leer])
  return (
    <View style={s.grupo}>
      {total === 0 && <Text style={s.detalle}>Aún no hay movimientos.</Text>}
      {filas.map((m) => (
        <View key={m.id} style={s.bloque}>
          <View style={s.entre}>
            <Text style={s.nombre}>{tipos[m.tipo]}</Text>
            <Text style={s.enlace}>
              {(m.cantidad > 0 ? "+" : "−") +
                (m.servicio === "seguimiento"
                  ? Math.abs(m.cantidad) + " min"
                  : creditosTexto(Math.abs(m.cantidad)))}
            </Text>
          </View>
          {m.nota && <Text style={s.cuerpo}>{m.nota}</Text>}
          <Text style={s.detalle}>
            {m.mes ? "Cupo de " + mesTexto(m.mes) : nombreServicio(m.servicio)}
          </Text>
          <Text style={s.detalle}>{fecha.format(new Date(m.creadoEn))}</Text>
          <View style={s.division} />
        </View>
      ))}
      {ocupado && <Text style={s.detalle}>Cargando movimientos…</Text>}
      {error ? (
        <View>
          <AvisoDeError mensaje={error} />
          <BotonSecundario texto="Reintentar" onPress={() => void leer(filas.length)} />
        </View>
      ) : (
        total !== null &&
        filas.length < total && (
          <BotonSecundario
            texto="Ver más movimientos"
            ocupado={ocupado}
            onPress={() => void leer(filas.length)}
          />
        )
      )}
    </View>
  )
}
