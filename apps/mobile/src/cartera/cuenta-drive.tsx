import { useRef, useState } from "react"
import { Text, TextInput, View } from "react-native"
import {
  CrearUsuarioSchema,
  nombreDrive,
  ResumenesDriveSchema,
  ResumenUsuarioSchema,
  type DetalleDrive,
  type ExpedienteDrive,
  type ResumenUsuario,
} from "@alpha-omega/shared"
import { useAbrirDetalle } from "../componentes/abrir-detalle"
import { BotonEnlace, BotonPrincipal, BotonSecundario } from "../componentes/botones"
import { Hoja } from "../componentes/hoja"
import { Aviso } from "../componentes/aviso"
import { listarUsuarios } from "../lib/api"
import { faltaDe } from "../lib/errores"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import {
  estados,
  nombreCompleto,
  rutaDrive,
  leerDrive,
  vincularDrive,
  errorDeVinculo,
  type Cambios,
} from "./drive"
import { useEstilosDrive } from "./estilos-drive"

/** Desde una cuenta ya elegida. El nombre solo acota la lista y no autoriza el vínculo. */
export function VinculoDesdeCliente({
  cliente,
  pedir,
  signal,
  recargar,
  vinculado,
}: {
  cliente: string
  pedir: PeticionAutenticada
  signal: AbortSignal
  recargar: () => void
  vinculado: (detalle: DetalleDrive) => void
}): React.JSX.Element {
  const s = useEstilosDrive()
  const [opcion, proponer] = useState<{ cuenta: ResumenUsuario; detalle: DetalleDrive } | null>()
  const [error, fallo] = useState("")
  const [ocupado, ocupar] = useState(false)
  const enCurso = useRef(false)
  async function continuar() {
    if (enCurso.current || signal.aborted) return
    enCurso.current = true
    ocupar(true)
    fallo("")
    try {
      if (opcion) {
        const nuevo = await vincularDrive(
          pedir,
          opcion.detalle,
          { cliente_id: cliente, correo: opcion.cuenta.email },
          signal,
        )
        if (!signal.aborted) vinculado(nuevo)
        return
      }
      const [cuenta, lista] = await Promise.all([
        pedir("/usuarios/" + encodeURIComponent(cliente), ResumenUsuarioSchema, { signal }),
        pedir(rutaDrive + "/resumen", ResumenesDriveSchema, { signal }),
      ])
      if (signal.aborted) return
      if (cuenta.id !== cliente || cuenta.rol !== "cliente" || cuenta.estado === "desactivado")
        throw Error()
      const igual = (f: Pick<ExpedienteDrive, "nombre" | "apellidos" | "estado" | "cliente_id">) =>
        f.estado === "falta_correo" && !f.cliente_id && nombreDrive(f) === nombreDrive(cuenta)
      const candidatas = lista.filter(igual)
      if (candidatas.length !== 1) return proponer(null)
      const detalle = await leerDrive(pedir, { expediente: candidatas[0]!.id }, signal)
      if (!detalle || !igual(detalle.expediente)) throw Error()
      if (!signal.aborted) proponer({ cuenta, detalle })
    } catch (e) {
      if (!signal.aborted)
        fallo(
          opcion
            ? errorDeVinculo(e)
            : faltaDe(e, "No se pudo contrastar la cuenta con los expedientes.").texto,
        )
    } finally {
      enCurso.current = false
      if (!signal.aborted) ocupar(false)
    }
  }
  return (
    <View style={s.grupo}>
      {opcion ? (
        <View style={s.panel}>
          <Text style={s.nombre}>{nombreCompleto(opcion.detalle.expediente)}</Text>
          <Text style={s.estado}>{opcion.cuenta.email}</Text>
          <Text style={s.texto}>
            Confirma que estos documentos pertenecen a la persona de esta cuenta. Se vincularán en
            privado sin enviar mensajes.
          </Text>
          {opcion.detalle.expediente.documentos.map((d) => (
            <Text key={d.id} style={s.tenue}>
              · {d.titulo}
            </Text>
          ))}
        </View>
      ) : (
        <>
          <Text style={s.nombre}>Esta cuenta aún no tiene expediente.</Text>
          <Text style={s.texto}>
            {opcion === null
              ? "No hay una coincidencia única. Revisa las importaciones de Drive o pide a tu asistente que migre la carpeta."
              : "Busca un expediente sin cuenta con el mismo nombre y apellidos. Podrás revisar los documentos antes de vincularlo."}
          </Text>
        </>
      )}
      {error ? <Aviso mensaje={error} alReintentar={recargar} /> : null}
      {!error && opcion !== null && (
        <BotonPrincipal
          texto={opcion ? "Confirmar titular y vincular" : "Buscar expediente por nombre"}
          ocupado={ocupado}
          onPress={() => void continuar()}
        />
      )}
      <BotonEnlace
        texto={opcion ? "Cancelar" : "Actualizar"}
        deshabilitado={ocupado}
        onPress={recargar}
      />
    </View>
  )
}

export function CuentaDrive({
  f,
  pedir,
  guardar,
  ocupado,
  signal,
}: {
  f: ExpedienteDrive
  pedir: PeticionAutenticada
  guardar: (c: Cambios) => void
  ocupado: boolean
  signal: AbortSignal
}): React.JSX.Element {
  const s = useEstilosDrive()
  const abrir = useAbrirDetalle()
  const [correo, escribir] = useState("")
  const [error, fallo] = useState("")
  const [buscando, buscar] = useState(false)
  const [opciones, poner] = useState<ResumenUsuario[]>()
  const [seleccion, elegir] = useState<ResumenUsuario>()
  const id = f.cliente_id
  const pendiente = f.estado === "pendiente"
  const completo = nombreCompleto(f)

  async function buscarCuenta() {
    if (buscando || ocupado) return
    buscar(true)
    fallo("")
    try {
      const cuentas = await listarUsuarios(
        pedir,
        { buscar: completo, rol: "cliente", limite: 50, desde: 0 },
        signal,
      )
      if (!signal.aborted)
        poner(
          cuentas.usuarios.filter(
            (c) =>
              c.estado !== "desactivado" &&
              c.rol === "cliente" &&
              nombreDrive(c) === nombreDrive(f),
          ),
        )
    } catch (e) {
      if (!signal.aborted) fallo(faltaDe(e, "No se pudo consultar la cartera.").texto)
    } finally {
      if (!signal.aborted) buscar(false)
    }
  }

  return (
    <View style={s.panel}>
      <Text style={s.estado}>{estados[f.estado]}</Text>
      {id ? (
        <>
          {pendiente && (
            <Text style={s.texto}>Abre la ficha para preparar el enlace personal de WhatsApp.</Text>
          )}
          <BotonEnlace
            texto={pendiente ? "Datos y activación" : "Abrir ficha del cliente"}
            deshabilitado={ocupado}
            onPress={() =>
              abrir({
                pathname: "/entrenador/cliente/[id]",
                params: { id, ...(pendiente && { datos: "1" }) },
              })
            }
          />
        </>
      ) : (
        <>
          <Text style={s.texto}>
            Elige una cuenta existente o introduce el correo confirmado de {completo}. La
            vinculación es privada.
          </Text>
          <BotonSecundario
            texto="Buscar en la cartera"
            ocupado={buscando}
            deshabilitado={ocupado}
            onPress={() => void buscarCuenta()}
          />
          {opciones?.length === 0 && (
            <Text style={s.tenue}>
              No hay coincidencias exactas en estos resultados. Usa el correo confirmado.
            </Text>
          )}
          {opciones?.map((c) => (
            <BotonEnlace
              key={c.id}
              texto={c.email}
              deshabilitado={ocupado || buscando}
              onPress={() => elegir(c)}
            />
          ))}
          {seleccion && (
            <Hoja visible titulo="Vincular cuenta" alCerrar={() => elegir(undefined)}>
              <Text style={s.texto}>
                Confirma que {seleccion.email} corresponde a {completo} y a sus documentos.
              </Text>
              <BotonPrincipal
                texto="Confirmar titular"
                deshabilitado={ocupado}
                onPress={() => {
                  elegir(undefined)
                  guardar({ cliente_id: seleccion.id, correo: seleccion.email })
                }}
              />
              <BotonEnlace texto="Cancelar" onPress={() => elegir(undefined)} />
            </Hoja>
          )}
          <Text style={s.nombre}>Correo confirmado</Text>
          <TextInput
            style={s.campo}
            accessibilityLabel="Correo confirmado"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!ocupado && !buscando}
            value={correo}
            onChangeText={(t) => {
              escribir(t)
              fallo("")
            }}
            maxLength={254}
          />
          <Text style={s.tenue}>
            Si la cuenta aún no existe, se creará sin enviar correo ni publicar el plan.
          </Text>
          {error ? <Aviso mensaje={error} tipo="error" /> : null}
          <BotonPrincipal
            texto="Vincular o crear cuenta"
            ocupado={ocupado}
            deshabilitado={buscando}
            onPress={() => {
              const c = CrearUsuarioSchema.shape.email.safeParse(correo.trim())
              if (!c.success) return fallo("Comprueba la dirección de correo.")
              fallo("")
              guardar({ correo: c.data })
            }}
          />
        </>
      )}
    </View>
  )
}
