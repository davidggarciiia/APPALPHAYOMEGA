import { useEffect, useState } from "react"
import { leerUsuario, listarMisClientes } from "../lib/api"
import { useSesion } from "../sesion"
import { nombreCompleto } from "./asignados"

/**
 * El nombre viaja en la ruta al abrir la ficha desde una lista. Desde un enlace directo o un aviso
 * no llega, y se pregunta por él: cada perfil lo lee donde tiene permiso.
 */
export function useNombreCliente(id: string | undefined, recibido: string | undefined): string {
  const { estado, pedir } = useSesion()
  const rol = estado.fase === "dentro" ? estado.usuario.rol : null
  const [leido, guardar] = useState<{ id: string; nombre: string } | null>(null)
  const falta = !recibido
  useEffect(() => {
    if (!falta || !id || (rol !== "entrenador" && rol !== "nutricionista")) return
    let vigente = true
    const lectura =
      rol === "entrenador"
        ? leerUsuario(pedir, id)
        : listarMisClientes(pedir).then(({ usuarios }) => usuarios.find((u) => u.id === id))
    // Sin nombre la ficha se usa igual; sus propios avisos cuentan si falta la conexión.
    void lectura
      .then((cliente) => {
        if (vigente && cliente) guardar({ id, nombre: nombreCompleto(cliente) })
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [falta, id, rol, pedir])
  return recibido || (leido?.id === id && leido?.nombre) || "Cliente"
}
