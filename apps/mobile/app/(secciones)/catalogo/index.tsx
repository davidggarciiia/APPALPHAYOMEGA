import { Redirect, useFocusEffect, useRouter } from "expo-router"
import { useCallback, useRef, useState } from "react"
import { Catalogo } from "../../../src/catalogo-ejercicios/catalogo"
import { useCatalogo } from "../../../src/catalogo-ejercicios/use-catalogo"
import { useSesion } from "../../../src/sesion"

export default function RutaCatalogo(): React.JSX.Element {
  const api = useCatalogo()
  const { estado } = useSesion()
  const router = useRouter()
  const [visita, setVisita] = useState(0)
  const primera = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (primera.current) primera.current = false
      else setVisita((valor) => valor + 1)
    }, []),
  )
  if (estado.fase !== "dentro" || estado.usuario.rol !== "entrenador") return <Redirect href="/" />
  return (
    <Catalogo
      visita={visita}
      api={api}
      onNuevo={() => router.push("/catalogo/nuevo")}
      onAbrir={(id) => router.push({ pathname: "/catalogo/[id]", params: { id } })}
    />
  )
}
