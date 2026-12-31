import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import type { EstadoLead, Lead } from "@alpha-omega/shared"

import { Aviso } from "../componentes/aviso"
import { BotonDestructivo, BotonSecundario } from "../componentes/botones"
import { Campo } from "../componentes/formulario"
import { Hoja } from "../componentes/hoja"
import { Icono, type NombreIcono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { faltaDe } from "../lib/errores"
import { crearEstilos, espacio, useTema } from "../tema"
import { primerNombre, telefonoLegible } from "./textos"

const MOVIMIENTOS: ReadonlyArray<{ estado: EstadoLead; texto: string; icono: NombreIcono }> = [
  { estado: "contactado", texto: "Marcar como contactado", icono: "comentario" },
  { estado: "cliente", texto: "Marcar como cliente", icono: "hecho" },
  { estado: "nuevo", texto: "Volver a Nuevos", icono: "atras" },
  { estado: "descartado", texto: "Descartar", icono: "descartar" },
]

/** Lo que se hace de vez en cuando con un lead. La nota se guarda sola al cerrar. */
export function OpcionesLead({
  lead,
  cerrar,
  darDeAlta,
  mover,
  anotar,
  borrar,
}: {
  lead: Lead | undefined
  cerrar: () => void
  darDeAlta: (lead: Lead) => void
  mover: (lead: Lead, estado: EstadoLead) => void
  anotar: (lead: Lead, nota: string | null) => void
  borrar: (id: string) => Promise<void>
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [abierto, fijarAbierto] = useState<string | undefined>()
  const [nota, escribirNota] = useState("")
  const [confirmando, confirmar] = useState(false)
  const [borrando, ocupar] = useState(false)
  const [error, informar] = useState<string | null>(null)
  if (lead?.id !== abierto) {
    fijarAbierto(lead?.id)
    escribirNota(lead?.nota ?? "")
    confirmar(false)
    informar(null)
  }

  const escrita = nota.trim() || null
  const cambiada = !!lead && escrita !== lead.nota
  const salir = (): void => {
    if (borrando) return
    if (cambiada) anotar(lead, escrita)
    cerrar()
  }
  const eliminar = async (id: string): Promise<void> => {
    ocupar(true)
    informar(null)
    try {
      await borrar(id)
      cerrar()
    } catch (causa) {
      informar(faltaDe(causa, "No se ha podido borrar.").texto)
    } finally {
      ocupar(false)
    }
  }
  const fila = (
    texto: string,
    icono: NombreIcono,
    pulsar: () => void,
    peligro = false,
  ): React.JSX.Element => (
    <Pulsable key={texto} style={s.accion} onPress={pulsar}>
      <Icono nombre={icono} color={peligro ? tema.error : tema.acento} tamano={23} />
      <Text style={[s.texto, peligro && s.peligro]}>{texto}</Text>
    </Pulsable>
  )

  return (
    <Hoja
      visible={!!lead}
      alCerrar={salir}
      titulo={lead && (confirmando ? `¿Borrar a ${primerNombre(lead)}?` : lead.nombre)}
      anchoMaximo={680}
    >
      {lead && confirmando ? (
        <View style={s.confirmacion}>
          <Text style={s.explicacion}>
            Se borran su teléfono, sus datos y tu nota. No se puede deshacer.
          </Text>
          {error && <Aviso tipo="error" mensaje={error} />}
          <BotonDestructivo
            texto="Borrar para siempre"
            ocupado={borrando}
            sinMargen
            onPress={() => void eliminar(lead.id)}
          />
          <BotonSecundario
            texto="Cancelar"
            deshabilitado={borrando}
            sinMargen
            onPress={() => confirmar(false)}
          />
        </View>
      ) : (
        lead && (
          <>
            <Text style={s.telefono} selectable>
              {telefonoLegible(lead.telefono)}
            </Text>
            <Campo
              etiqueta="Nota"
              value={nota}
              // El servidor rechaza esos dos signos: mejor no dejarlos escribir que perder la nota.
              onChangeText={(texto) => escribirNota(texto.replace(/[<>]/g, ""))}
              placeholder="Ej. Llamar el jueves por la tarde"
              maxLength={500}
              multiline
              style={s.campo}
            />
            {cambiada && <BotonSecundario texto="Guardar nota" onPress={salir} />}
            <View style={s.acciones}>
              {lead.estado !== "cliente" &&
                fila("Dar de alta", "clientes", () => {
                  salir()
                  darDeAlta(lead)
                })}
              {MOVIMIENTOS.filter(({ estado }) => estado !== lead.estado).map(
                ({ estado, texto, icono }) =>
                  fila(texto, icono, () => {
                    salir()
                    mover(lead, estado)
                  }),
              )}
              {fila("Borrar para siempre", "eliminar", () => confirmar(true), true)}
            </View>
          </>
        )
      )}
    </Hoja>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    telefono: { ...tipo.cuerpo, ...tipo.cifras, color: tema.textoSecundario },
    campo: { minHeight: 76, textAlignVertical: "top" },
    acciones: { marginTop: espacio[16] },
    accion: {
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[16],
      paddingVertical: espacio[12],
      borderTopWidth: 1,
      borderTopColor: tema.borde,
    },
    texto: { ...tipo.fila, flex: 1, minWidth: 0, color: tema.texto },
    peligro: { color: tema.error },
    confirmacion: { gap: espacio[12] },
    explicacion: { ...tipo.cuerpo, color: tema.textoSecundario },
  }),
)
