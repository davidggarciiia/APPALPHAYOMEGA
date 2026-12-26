import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native"
import { MAX_ALTERNATIVAS_POR_COMIDA } from "@alpha-omega/shared"
import { Campo } from "../componentes/formulario"
import { PegarLista } from "./pegar-lista"
import { crearEstilos, useTema } from "../tema"
import {
  copiarAlternativa,
  nuevaAlternativa,
  nuevaColumna,
  nuevoAlimento,
  nuevoGrupo,
  type AlimentoEditable,
  type AlternativaEditable,
  type ComidaEditable,
  type FormaDeComida,
  type GeneradorDeIds,
  type MacrosEditables,
} from "./editor-modelo"

/** Acción secundaria compacta para editores largos: 44 px de alto y texto visible. */
export function Accion({
  texto,
  etiqueta = texto,
  onPress,
  deshabilitado = false,
}: {
  texto: string
  etiqueta?: string
  onPress: () => void
  deshabilitado?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        Platform.OS === "web" && !etiqueta.includes(texto) ? texto + " · " + etiqueta : etiqueta
      }
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={onPress}
      style={({ pressed }) => [s.accion, (pressed || deshabilitado) && s.apagada]}
    >
      <Text style={s.textoAccion}>{texto}</Text>
    </Pressable>
  )
}

export function CamposMacros({
  valor,
  cambiar,
  prefijo,
}: {
  valor: MacrosEditables
  cambiar: (valor: MacrosEditables) => void
  prefijo: string
}): React.JSX.Element {
  const s = useEstilos()
  const campos = [
    ["kcal", "Kcal"],
    ["proteinaG", "Proteína (g)"],
    ["hidratosG", "Hidratos (g)"],
    ["grasaG", "Grasas (g)"],
  ] as const
  return (
    <View style={s.fila}>
      {campos.map(([clave, etiqueta]) => (
        <View key={clave} style={s.celda}>
          <Campo
            etiqueta={etiqueta}
            accessibilityLabel={`${etiqueta} — ${prefijo}`}
            value={valor[clave]}
            onChangeText={(texto) => cambiar({ ...valor, [clave]: texto })}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="—"
          />
        </View>
      ))}
    </View>
  )
}

function Alimentos({
  lista,
  cambiar,
  ids,
  prefijo,
  maximo,
}: {
  lista: AlimentoEditable[]
  cambiar: (lista: AlimentoEditable[]) => void
  ids: GeneradorDeIds
  prefijo: string
  maximo: number
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const editar = (clave: string, cambio: Partial<AlimentoEditable>): void =>
    cambiar(lista.map((a) => (a.clave === clave ? { ...a, ...cambio } : a)))
  return (
    <View style={s.alimentos}>
      {lista.map((a, n) => (
        <View key={a.clave} style={s.alimento}>
          <TextInput
            style={[s.entrada, s.nombreAlimento]}
            accessibilityLabel={`Alimento ${n + 1} — ${prefijo}`}
            placeholder="Alimento"
            placeholderTextColor={tema.textoTenue}
            value={a.nombre}
            maxLength={80}
            onChangeText={(nombre) => editar(a.clave, { nombre })}
          />
          <View style={s.medida}>
            <TextInput
              style={[s.entrada, s.cantidad]}
              accessibilityLabel={`Cantidad ${n + 1} — ${prefijo}`}
              placeholder="Cantidad"
              placeholderTextColor={tema.textoTenue}
              value={a.cantidad}
              maxLength={40}
              onChangeText={(cantidad) => editar(a.clave, { cantidad })}
            />
            <Accion
              texto="✕"
              etiqueta={`Quitar alimento ${n + 1} — ${prefijo}`}
              deshabilitado={lista.length === 1}
              onPress={() => cambiar(lista.filter((x) => x.clave !== a.clave))}
            />
          </View>
        </View>
      ))}
      <View style={s.acciones}>
        <Accion
          texto="+ Alimento"
          etiqueta={`Añadir alimento — ${prefijo}`}
          deshabilitado={lista.length >= maximo}
          onPress={() => cambiar([...lista, nuevoAlimento(ids)])}
        />
        <PegarLista lista={lista} cambiar={cambiar} prefijo={prefijo} ids={ids} maximo={maximo} />
      </View>
    </View>
  )
}

function Alternativa({
  valor,
  cambiar,
  quitar,
  duplicar,
  ids,
  puedeCrecer,
}: {
  valor: AlternativaEditable
  cambiar: (valor: AlternativaEditable) => void
  quitar: (() => void) | null
  duplicar: () => void
  ids: GeneradorDeIds
  puedeCrecer: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const [conMacros, setConMacros] = useState(Object.values(valor.macros).some((v) => v !== ""))
  const nombre = valor.titulo || "plato sin título"
  return (
    <View style={s.alternativa}>
      <Campo
        etiqueta="Título del plato"
        value={valor.titulo}
        maxLength={80}
        onChangeText={(titulo) => cambiar({ ...valor, titulo })}
        placeholder="Tostadas con fruta"
      />
      <Alimentos
        lista={valor.alimentos}
        cambiar={(alimentos) => cambiar({ ...valor, alimentos })}
        ids={ids}
        prefijo={nombre}
        maximo={20}
      />
      <Campo
        etiqueta="Nota (opcional)"
        accessibilityLabel={`Nota — ${nombre}`}
        value={valor.nota}
        maxLength={300}
        onChangeText={(nota) => cambiar({ ...valor, nota })}
      />
      {conMacros ? (
        <CamposMacros
          valor={valor.macros}
          prefijo={nombre}
          cambiar={(macros) => cambiar({ ...valor, macros })}
        />
      ) : (
        <Accion
          texto="+ Kcal y macros"
          etiqueta={`Añadir kcal y macros — ${nombre}`}
          onPress={() => setConMacros(true)}
        />
      )}
      <View style={s.acciones}>
        <Accion
          texto="Duplicar"
          etiqueta={`Duplicar ${nombre}`}
          deshabilitado={!puedeCrecer}
          onPress={duplicar}
        />
        {quitar && <Accion texto="Quitar" etiqueta={`Quitar ${nombre}`} onPress={quitar} />}
      </View>
    </View>
  )
}

/** Una comida del editor, plegable para que una dieta larga siga siendo manejable. */
export function EditorComida({
  valor,
  cambiar,
  quitar,
  duplicar,
  subir,
  ids,
}: {
  valor: ComidaEditable
  cambiar: (valor: ComidaEditable) => void
  quitar: () => void
  duplicar: (() => void) | null
  subir: (() => void) | null
  ids: GeneradorDeIds
}): React.JSX.Element {
  const s = useEstilos()
  const [abierta, setAbierta] = useState(valor.nombre === "")
  const [formaPendiente, setFormaPendiente] = useState<FormaDeComida | null>(null)
  const nombre = valor.nombre || "Comida sin nombre"
  const total = valor.grupos.reduce((suma, g) => suma + g.alternativas.length, 0)
  const pendiente =
    valor.forma === "alternativas"
      ? valor.grupos.some((g) =>
          g.alternativas.some(
            (a) => !a.titulo.trim() || !a.alimentos.some((item) => item.nombre.trim()),
          ),
        )
      : valor.columnas.some(
          (c) => !c.nombre.trim() || !c.alimentos.some((item) => item.nombre.trim()),
        )
  const puedeCrecer = total < MAX_ALTERNATIVAS_POR_COMIDA
  return (
    <View style={s.comida}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        accessibilityLabel={
          Platform.OS === "web" ? undefined : `${nombre}, ${abierta ? "plegar" : "desplegar"}`
        }
        onPress={() => setAbierta(!abierta)}
        style={s.cabecera}
      >
        <View style={s.filaTitulo}>
          <Text style={s.titulo}>{nombre}</Text>
          <Text style={s.editar}>{abierta ? "Cerrar" : pendiente ? "Completar" : "Editar"}</Text>
        </View>
        <Text style={s.resumen}>
          {pendiente
            ? valor.forma === "alternativas"
              ? "Platos completos"
              : "Intercambio"
            : valor.forma === "alternativas"
              ? `${total} ${total === 1 ? "plato completo" : "platos completos"}`
              : `${valor.columnas.length} grupos de intercambio`}
          {valor.hora ? ` · ${valor.hora}` : ""}
        </Text>
      </Pressable>
      {abierta && (
        <View style={s.cuerpo}>
          <View style={s.fila}>
            <View style={[s.celda, s.ancha]}>
              <Campo
                etiqueta="Nombre de la comida"
                value={valor.nombre}
                maxLength={40}
                onChangeText={(texto) => cambiar({ ...valor, nombre: texto })}
                placeholder="Desayuno"
              />
            </View>
            <View style={s.celda}>
              <Campo
                etiqueta="Hora (opcional)"
                accessibilityLabel={`Hora — ${nombre}`}
                value={valor.hora}
                maxLength={5}
                onChangeText={(hora) => cambiar({ ...valor, hora })}
                placeholder="08:30"
              />
            </View>
          </View>
          <Campo
            etiqueta="Indicación (opcional)"
            accessibilityLabel={`Indicación — ${nombre}`}
            value={valor.indicacion}
            maxLength={500}
            multiline
            onChangeText={(indicacion) => cambiar({ ...valor, indicacion })}
            placeholder="Indica cómo preparar o combinar esta comida."
          />
          <View
            style={s.formas}
            accessibilityRole="radiogroup"
            accessibilityLabel={`Forma de ${nombre}`}
          >
            {(["alternativas", "intercambio"] as const).map((forma) => (
              <Pressable
                key={forma}
                accessibilityRole="radio"
                aria-checked={valor.forma === forma}
                accessibilityState={{ checked: valor.forma === forma }}
                onPress={() => setFormaPendiente(forma === valor.forma ? null : forma)}
                style={[s.forma, valor.forma === forma && s.formaActiva]}
              >
                <Text style={[s.textoForma, valor.forma === forma && s.textoFormaActiva]}>
                  {forma === "alternativas" ? "Platos completos" : "Intercambio"}
                </Text>
              </Pressable>
            ))}
          </View>
          {formaPendiente && formaPendiente !== valor.forma && (
            <View style={s.avisoForma}>
              <Text style={s.tituloAvisoForma}>
                ¿Cambiar a {formaPendiente === "intercambio" ? "intercambio" : "platos completos"}?
              </Text>
              <Text style={s.textoAvisoForma}>
                {valor.forma === "alternativas"
                  ? "Los platos completos"
                  : "Los grupos de intercambio"}{" "}
                quedarán fuera de la dieta publicada si guardas o publicas esta comida como{" "}
                {formaPendiente === "intercambio" ? "Intercambio" : "Platos completos"}. No se
                convertirán automáticamente; el borrador guardado conservará solo el formato
                elegido.
              </Text>
              <View style={s.acciones}>
                <Accion texto="Cancelar cambio" onPress={() => setFormaPendiente(null)} />
                <Accion
                  texto={`Cambiar a ${formaPendiente === "intercambio" ? "intercambio" : "platos completos"}`}
                  onPress={() => {
                    cambiar({ ...valor, forma: formaPendiente })
                    setFormaPendiente(null)
                  }}
                />
              </View>
            </View>
          )}
          {valor.forma === "alternativas" ? (
            <>
              {valor.grupos.map((grupo, g) => (
                <View key={grupo.clave} style={s.grupo}>
                  <Campo
                    etiqueta="Grupo de platos (opcional)"
                    accessibilityLabel={`Nombre del grupo ${g + 1} — ${nombre}`}
                    value={grupo.nombre}
                    maxLength={40}
                    placeholder="Platos dulces"
                    onChangeText={(texto) =>
                      cambiar({
                        ...valor,
                        grupos: valor.grupos.map((x) =>
                          x.clave === grupo.clave ? { ...x, nombre: texto } : x,
                        ),
                      })
                    }
                  />
                  {grupo.alternativas.map((alternativa, n) => {
                    const cambiarGrupo = (alternativas: AlternativaEditable[]): void =>
                      cambiar({
                        ...valor,
                        grupos: valor.grupos
                          .map((x) => (x.clave === grupo.clave ? { ...x, alternativas } : x))
                          .filter((x) => x.alternativas.length > 0),
                      })
                    return (
                      <Alternativa
                        key={alternativa.id}
                        valor={alternativa}
                        ids={ids}
                        puedeCrecer={puedeCrecer}
                        cambiar={(nueva) =>
                          cambiarGrupo(
                            grupo.alternativas.map((a) => (a.id === nueva.id ? nueva : a)),
                          )
                        }
                        duplicar={() =>
                          cambiarGrupo([
                            ...grupo.alternativas.slice(0, n + 1),
                            copiarAlternativa(alternativa, ids),
                            ...grupo.alternativas.slice(n + 1),
                          ])
                        }
                        quitar={
                          total > 1
                            ? () =>
                                cambiarGrupo(
                                  grupo.alternativas.filter((a) => a.id !== alternativa.id),
                                )
                            : null
                        }
                      />
                    )
                  })}
                  <Accion
                    texto="+ Plato en este grupo"
                    deshabilitado={!puedeCrecer}
                    onPress={() =>
                      cambiar({
                        ...valor,
                        grupos: valor.grupos.map((x) =>
                          x.clave === grupo.clave
                            ? { ...x, alternativas: [...x.alternativas, nuevaAlternativa(ids)] }
                            : x,
                        ),
                      })
                    }
                  />
                </View>
              ))}
              <Accion
                texto="+ Grupo de platos"
                deshabilitado={valor.grupos.length >= 6 || !puedeCrecer}
                onPress={() => cambiar({ ...valor, grupos: [...valor.grupos, nuevoGrupo(ids)] })}
              />
            </>
          ) : (
            <>
              {valor.columnas.map((columna, c) => (
                <View key={columna.clave} style={s.grupo}>
                  <Campo
                    etiqueta="Grupo de alimentos"
                    accessibilityLabel={`Nombre del grupo ${c + 1} — ${nombre}`}
                    value={columna.nombre}
                    maxLength={40}
                    onChangeText={(texto) =>
                      cambiar({
                        ...valor,
                        columnas: valor.columnas.map((x) =>
                          x.clave === columna.clave ? { ...x, nombre: texto } : x,
                        ),
                      })
                    }
                  />
                  <Alimentos
                    lista={columna.alimentos}
                    ids={ids}
                    prefijo={columna.nombre || `columna ${c + 1}`}
                    maximo={40}
                    cambiar={(alimentos) =>
                      cambiar({
                        ...valor,
                        columnas: valor.columnas.map((x) =>
                          x.clave === columna.clave ? { ...x, alimentos } : x,
                        ),
                      })
                    }
                  />
                  <Accion
                    texto="Quitar grupo"
                    etiqueta={`Quitar grupo ${columna.nombre || c + 1}`}
                    deshabilitado={valor.columnas.length === 1}
                    onPress={() =>
                      cambiar({
                        ...valor,
                        columnas: valor.columnas.filter((x) => x.clave !== columna.clave),
                      })
                    }
                  />
                </View>
              ))}
              <Accion
                texto="+ Grupo de alimentos"
                deshabilitado={valor.columnas.length >= 6}
                onPress={() =>
                  cambiar({ ...valor, columnas: [...valor.columnas, nuevaColumna(ids)] })
                }
              />
            </>
          )}
          <View style={s.acciones}>
            {subir && <Accion texto="↑ Subir" etiqueta={`Subir ${nombre}`} onPress={subir} />}
            {duplicar && (
              <Accion texto="Duplicar comida" etiqueta={`Duplicar ${nombre}`} onPress={duplicar} />
            )}
            <Accion texto="Quitar comida" etiqueta={`Quitar ${nombre}`} onPress={quitar} />
          </View>
        </View>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    accion: {
      minHeight: 44,
      minWidth: 44,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 10,
    },
    apagada: { opacity: 0.4 },
    textoAccion: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 14 },
    fila: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    celda: { flexGrow: 1, flexBasis: 120 },
    ancha: { flexBasis: 200 },
    alimentos: { gap: 6, marginTop: 8 },
    alimento: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
    entrada: {
      minHeight: 44,
      borderRadius: 10,
      backgroundColor: tema.suave,
      borderColor: tema.borde,
      borderWidth: 1,
      color: tema.texto,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      paddingHorizontal: 10,
    },
    nombreAlimento: { flexGrow: 2, flexBasis: 124, minWidth: 0, paddingHorizontal: 8 },
    medida: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      flexBasis: 124,
      flexGrow: 1,
      flexShrink: 1,
    },
    cantidad: { flex: 1, minWidth: 0, paddingHorizontal: 8 },
    alternativa: {
      backgroundColor: tema.superficie,
      borderColor: tema.borde,
      borderWidth: 1,
      borderRadius: 14,
      padding: 12,
    },
    acciones: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end" },
    comida: {
      borderColor: tema.borde,
      borderWidth: 1,
      borderRadius: 16,
      backgroundColor: tema.suave,
    },
    cabecera: { minHeight: 52, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
    filaTitulo: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
      flexWrap: "wrap",
    },
    editar: { color: tema.acento, fontFamily: tema.fuenteSemi, fontSize: 13 },
    titulo: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 17, flexShrink: 1 },
    resumen: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    cuerpo: { paddingHorizontal: 12, paddingBottom: 12, gap: 10 },
    formas: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
    forma: {
      flexGrow: 1,
      flexBasis: 108,
      minHeight: 44,
      borderRadius: 12,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 6,
    },
    formaActiva: { backgroundColor: tema.boton, borderColor: "transparent" },
    avisoForma: {
      backgroundColor: tema.superficie,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      gap: 6,
    },
    tituloAvisoForma: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 14 },
    textoAvisoForma: { color: tema.textoSecundario, fontFamily: tema.fuenteTexto, fontSize: 13 },
    textoForma: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteBoton,
      fontSize: 13,
      textAlign: "center",
    },
    textoFormaActiva: { color: tema.sobreAcento },
    grupo: { gap: 8, borderLeftColor: tema.acentoClaro, borderLeftWidth: 3, paddingLeft: 10 },
  }),
)
