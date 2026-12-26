import { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import type { Suplemento } from "@alpha-omega/shared"
import { Campo } from "../componentes/formulario"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { alto, crearEstilos, espacio, radio, useTema } from "../tema"
import { Accion } from "./editor-comida"
import type { DietaEditable } from "./editor-modelo"

export function OpcionesCliente({
  dieta,
  cambiar,
}: {
  dieta: DietaEditable
  cambiar: (dieta: DietaEditable) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const [mostrar, setMostrar] = useState(false)
  const [quitar, setQuitar] = useState<number | null>(null)
  const registro = dieta.registroComidas !== false
  const suplementos = dieta.suplementos ?? []
  const editar = (n: number, parte: Partial<Suplemento>) => {
    cambiar({
      ...dieta,
      suplementos: suplementos.map((s, i) => (i === n ? { ...s, ...parte } : s)),
    })
    setQuitar(null)
  }
  const borrar = (n: number) => {
    cambiar({ ...dieta, suplementos: suplementos.filter((_, i) => i !== n) })
    setQuitar(null)
  }
  return (
    <View style={s.panel}>
      <Pulsable
        accessibilityState={{ expanded: mostrar }}
        onPress={() => {
          setQuitar(null)
          setMostrar(!mostrar)
        }}
        style={s.cabecera}
      >
        <Text style={s.titulo}>Opciones del cliente</Text>
        <View style={{ transform: [{ rotate: mostrar ? "-90deg" : "90deg" }] }}>
          <Icono nombre="adelante" color={tema.textoTenue} tamano={18} />
        </View>
      </Pulsable>
      {!mostrar && (
        <Text style={s.detalle}>
          {[
            registro ? "Permite registrar comidas" : "Solo consulta",
            dieta.nota?.trim() && "Con nota",
            suplementos.length
              ? suplementos.length === 1
                ? "1 suplemento"
                : suplementos.length + " suplementos"
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      )}
      {mostrar && (
        <>
          <View style={s.grupo}>
            <Text style={s.leyenda}>Comidas</Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Registro de comidas"
              style={s.fila}
            >
              {(
                [
                  [true, "Permitir registro"],
                  [false, "Solo consulta"],
                ] as const
              ).map(([valor, etiqueta]) => {
                const activo = registro === valor
                return (
                  <Pressable
                    key={etiqueta}
                    accessibilityRole="radio"
                    aria-checked={activo}
                    accessibilityState={{ checked: activo }}
                    style={[s.opcion, activo && s.activa]}
                    onPress={() => cambiar({ ...dieta, registroComidas: valor })}
                  >
                    <Text style={activo ? s.textoActivo : s.texto}>{etiqueta}</Text>
                  </Pressable>
                )
              })}
            </View>
            <Text style={s.detalle}>
              {registro
                ? "El cliente podrá marcar las comidas hechas y guardar sus elecciones."
                : "Podrá consultar el menú y preparar la compra. El registro de comidas quedará desactivado."}
            </Text>
          </View>
          <View style={s.grupo}>
            <Campo
              etiqueta="Nota para el cliente"
              placeholder="Opcional"
              value={dieta.nota ?? ""}
              maxLength={1000}
              multiline
              onChangeText={(nota) => cambiar({ ...dieta, nota: nota || null })}
            />
          </View>
          <View style={s.grupo}>
            <Text style={s.leyenda}>Suplementos · {suplementos.length} de 10</Text>
            {suplementos.map(({ nombre, dosis }, n) => (
              <View style={s.suplemento} key={n}>
                <Campo
                  etiqueta={"Suplemento " + (n + 1)}
                  value={nombre}
                  maxLength={60}
                  onChangeText={(nombre) => editar(n, { nombre })}
                />
                <Campo
                  etiqueta={"Dosis " + (n + 1) + " (opcional)"}
                  placeholder="Opcional"
                  value={dosis ?? ""}
                  maxLength={40}
                  onChangeText={(dosis) => editar(n, { dosis: dosis || null })}
                />
                {quitar === n ? (
                  <View style={s.fila}>
                    <Accion texto="Cancelar" onPress={() => setQuitar(null)} />
                    <Accion texto="Confirmar retirada" onPress={() => borrar(n)} />
                  </View>
                ) : (
                  <Accion
                    texto="Quitar"
                    etiqueta={"Quitar suplemento " + (n + 1)}
                    onPress={() => (nombre.trim() || dosis?.trim() ? setQuitar(n) : borrar(n))}
                  />
                )}
              </View>
            ))}
            {suplementos.length < 10 && (
              <Accion
                texto="Añadir suplemento"
                onPress={() => {
                  setQuitar(null)
                  cambiar({ ...dieta, suplementos: [...suplementos, { nombre: "", dosis: null }] })
                }}
              />
            )}
          </View>
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    panel: {
      gap: espacio[12],
      padding: espacio[16],
      borderRadius: radio.tarjeta,
      backgroundColor: tema.superficie,
    },
    grupo: { gap: espacio[8] },
    cabecera: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      gap: espacio[8],
    },
    titulo: { ...tipo.fila, color: tema.texto, flexShrink: 1 },
    detalle: tipo.secundario,
    leyenda: { ...tipo.micro, color: tema.acento },
    fila: { flexDirection: "row", flexWrap: "wrap", gap: espacio[8] },
    opcion: {
      minHeight: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
      flexGrow: 1,
      paddingHorizontal: espacio[12],
      borderRadius: radio.celda,
      backgroundColor: tema.superficieAlta,
    },
    activa: { backgroundColor: tema.boton },
    texto: { ...tipo.cuerpo, color: tema.texto },
    textoActivo: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.sobreAcento },
    suplemento: {
      gap: espacio[8],
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: tema.borde,
      paddingVertical: espacio[8],
    },
  }),
)
