import { useFocusEffect } from "expo-router"
import { useCallback, useRef, useState } from "react"
import type { EstadoUsuario, ResumenUsuario } from "@alpha-omega/shared"
import { useBusqueda } from "../catalogo-ejercicios/use-busqueda"
import { listarUsuarios } from "../lib/api"
import { faltaDe, type Falta } from "../lib/errores"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

const LIMITE = 100

type Pagina = {
  clientes: ResumenUsuario[]
  total: number
  filtro: EstadoUsuario | null
  consulta: string
}

export type Cartera = {
  texto: string
  cambiar: (t: string) => void
  confirmar: () => void
  filtro: EstadoUsuario | null
  filtrar: (estado: EstadoUsuario | null) => void
  restablecer: () => void
  datos: Pagina | null
  actualizando: boolean
  fallo: Falta | null
  refrescando: boolean
  recargar: (gesto?: boolean) => void
  cargarMas: () => void
  cargandoMas: boolean
  falloMas: boolean
}

/** Una señal por consulta enfocada, también para los tramos adicionales. */
export function useCartera(pedir: PeticionAutenticada): Cartera {
  const { texto, cambiar, consulta, esperando, confirmar } = useBusqueda(false, 300)
  const [filtro, setFiltro] = useState<EstadoUsuario | null>(null)
  const [intento, reintentar] = useState(0)
  const [datos, recibir] = useState<Pagina | null>(null)
  const [fallo, avisar] = useState<Falta | null>(null)
  const [leyendo, ocupar] = useState(true)
  const [refrescando, refrescar] = useState(false)
  const [cargandoMas, cargando] = useState(false)
  const [falloMas, avisarMas] = useState(false)
  const activa = useRef<AbortController | null>(null)
  const paginando = useRef(false)

  const pagina = useCallback(
    (desde: number, signal: AbortSignal) =>
      listarUsuarios(
        pedir,
        {
          rol: "cliente",
          buscar: consulta || undefined,
          estado: filtro ?? undefined,
          limite: LIMITE,
          desde,
        },
        signal,
      ),
    [consulta, filtro, pedir],
  )

  const recargar = useCallback((gesto = false) => {
    refrescar(gesto)
    reintentar((n) => n + 1)
  }, [])

  useFocusEffect(
    useCallback(() => {
      activa.current?.abort()
      activa.current = null
      paginando.current = false
      cargando(false)
      avisarMas(false)
      ocupar(true)
      avisar(null)
      if (esperando) return
      const controlador = new AbortController()
      activa.current = controlador
      const { signal } = controlador
      void pagina(0, signal)
        .then((listado) => {
          if (signal.aborted) return
          recibir({ clientes: listado.usuarios, total: listado.total, filtro, consulta })
          ocupar(false)
          refrescar(false)
        })
        .catch((causa: unknown) => {
          if (signal.aborted) return
          const falta = faltaDe(causa, "No hemos podido cargar tu cartera.")
          recibir((anterior) =>
            falta.reintentable && anterior?.consulta === consulta && anterior.filtro === filtro
              ? anterior
              : null,
          )
          avisar(falta)
          ocupar(false)
          refrescar(false)
        })
      return () => controlador.abort()
    }, [pagina, esperando, filtro, consulta, intento]),
  )

  const actualizando = leyendo || esperando
  const cargarMas = useCallback(() => {
    const signal = activa.current?.signal
    if (
      !datos ||
      !signal ||
      signal.aborted ||
      paginando.current ||
      actualizando ||
      fallo ||
      datos.clientes.length >= datos.total
    )
      return
    paginando.current = true
    cargando(true)
    avisarMas(false)
    const { clientes } = datos
    void pagina(clientes.length, signal)
      .then((listado) => {
        if (signal.aborted) return
        const ids = new Set(clientes.map((c) => c.id))
        const nuevos = listado.usuarios.filter((c) => {
          if (ids.has(c.id)) return false
          ids.add(c.id)
          return true
        })
        // Una alta o baja puede mover el corte. Si no avanzamos, recargamos la primera página.
        if (!nuevos.length || clientes.length + nuevos.length > listado.total) {
          recargar()
          return
        }
        recibir({ ...datos, clientes: [...clientes, ...nuevos], total: listado.total })
      })
      .catch((causa: unknown) => {
        if (signal.aborted) return
        const falta = faltaDe(causa, "No hemos podido cargar más clientes.")
        if (falta.reintentable) avisarMas(true)
        else {
          recibir(null)
          avisar(falta)
        }
      })
      .finally(() => {
        if (signal.aborted) return
        paginando.current = false
        cargando(false)
      })
  }, [datos, actualizando, fallo, recargar, pagina])
  const filtrar = useCallback(
    (estado: EstadoUsuario | null) => {
      confirmar()
      setFiltro(estado)
    },
    [confirmar],
  )
  const restablecer = useCallback(() => {
    cambiar("")
    setFiltro(null)
  }, [cambiar])
  return {
    texto,
    cambiar,
    confirmar,
    filtro,
    filtrar,
    restablecer,
    datos,
    actualizando,
    fallo,
    refrescando,
    recargar,
    cargarMas,
    cargandoMas,
    falloMas,
  }
}
