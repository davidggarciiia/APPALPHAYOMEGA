import { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import { Avance } from "../componentes/avance"
import { Pulsable } from "../componentes/pulsable"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { FechaAgendaSchema, type DefinicionCorporal } from "@alpha-omega/shared"

import { BotonSecundario, Campo } from "../componentes/formulario"
import { Fila, Tarjeta, Titulo } from "../entrenamiento/plan/piezas"
import { crearEstilos } from "../tema"
import { hoyAgenda } from "../entrenamiento/fechas"
import { CalculoPliegues } from "./calculo-pliegues"
import {
  CAMPO_CORPORAL_VACIO,
  decimal,
  type ReferenciaPliegue,
  lecturaValida,
  resultadoCorporal,
  type CampoCorporal,
  type CampoGrasa,
} from "./valoracion-modelo"

/** Lecturas originales por punto: el contrato no admite más. */
const MAX_LECTURAS = 5

/** Acción pequeña de una lectura: «Adoptar», «Quitar». */
function Accion({
  texto,
  etiqueta,
  deshabilitado,
  onPress,
}: {
  texto: string
  etiqueta: string
  deshabilitado: boolean
  onPress: () => void
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={onPress}
      style={[s.accion, deshabilitado && s.apagado]}
    >
      <Text style={s.textoAccion}>{texto}</Text>
    </Pressable>
  )
}

/**
 * Un punto del plicómetro: lecturas originales opcionales y el valor que el
 * profesional adopta. La app nunca rellena ese valor por su cuenta.
 */
function PuntoPliegue({
  d,
  anterior,
  campo,
  cambiar,
  bloqueado,
  primera,
}: {
  d: DefinicionCorporal
  anterior?: ReferenciaPliegue
  campo: CampoCorporal
  cambiar: (cambio: Partial<CampoCorporal>) => void
  bloqueado: boolean
  primera: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const partes = [d.nombre, d.zona, d.lateralidad].filter((p): p is string => Boolean(p))
  const quien = partes.join(", ")
  const sinValor = bloqueado || campo.noRealizado
  const { lecturas } = campo
  const lleno = lecturas.length >= MAX_LECTURAS
  const primeraInvalida = lecturas.findIndex((t) => t.trim() !== "" && !lecturaValida(d, t))
  const resultado = resultadoCorporal(d, campo)
  const cambio =
    anterior && "estado" in resultado && resultado.estado === "registrado"
      ? (Math.round(resultado.valor * 100) - Math.round(anterior.valor * 100)) / 100
      : null
  const ficha = [`Unidad: ${d.unidad}`, d.instrumento && `Instrumento: ${d.instrumento}`]
    .filter(Boolean)
    .join(" · ")

  return (
    <Fila primera={primera}>
      <View style={s.punto}>
        <View style={s.cabecera}>
          <View style={s.textos}>
            <Text style={s.nombre}>{partes.join(" · ")}</Text>
            <Text style={s.tenue}>{ficha}</Text>
            {d.protocolo && <Text style={s.tenue}>Protocolo: {d.protocolo}</Text>}
          </View>
          <Pressable
            accessibilityRole="checkbox"
            aria-checked={campo.noRealizado}
            accessibilityLabel={`No realizado — ${quien}`}
            accessibilityState={{ checked: campo.noRealizado, disabled: bloqueado }}
            disabled={bloqueado}
            onPress={() => cambiar({ noRealizado: !campo.noRealizado })}
            style={[s.accion, campo.noRealizado && s.marcada, bloqueado && s.apagado]}
          >
            <Text style={s.textoAccion}>No realizado</Text>
          </Pressable>
        </View>

        {anterior && (
          <View style={s.referencia}>
            <View style={s.textos}>
              <Text style={s.tenue}>Visita anterior</Text>
              <Text style={s.dato}>
                {fechaCorta(anterior.fecha)} {anterior.fecha.slice(0, 4)} ·{" "}
                {decimal(anterior.valor)} mm
              </Text>
            </View>
            {cambio !== null && (
              <Text style={s.dato}>
                {cambio > 0 ? "+" : cambio < 0 ? "−" : ""}
                {decimal(Math.abs(cambio))} mm
              </Text>
            )}
          </View>
        )}
        {lecturas.map((texto, n) => (
          <View key={n} style={s.lectura}>
            <View style={s.campoLectura}>
              <Campo
                etiqueta={`Lectura ${n + 1} (${d.unidad})`}
                accessibilityLabel={`Lectura ${n + 1} (${d.unidad}) — ${quien}`}
                value={texto}
                placeholder="Sin dato"
                editable={!sinValor}
                keyboardType="decimal-pad"
                maxLength={8}
                onChangeText={(nuevo) =>
                  cambiar({ lecturas: lecturas.map((l, i) => (i === n ? nuevo : l)) })
                }
              />
            </View>
            <View style={s.acciones}>
              <Accion
                texto="Adoptar"
                etiqueta={`Adoptar lectura ${n + 1} — ${quien}`}
                deshabilitado={sinValor || !lecturaValida(d, texto)}
                onPress={() => cambiar({ texto })}
              />
              <Accion
                texto="Quitar"
                etiqueta={`Quitar lectura ${n + 1} — ${quien}`}
                deshabilitado={bloqueado}
                onPress={() => cambiar({ lecturas: lecturas.filter((_, i) => i !== n) })}
              />
            </View>
          </View>
        ))}
        {!campo.noRealizado && primeraInvalida !== -1 && "error" in resultado && (
          <Text style={s.aviso} accessibilityLiveRegion="polite">
            Revisa la lectura {primeraInvalida + 1}. {resultado.error}
          </Text>
        )}
        <BotonSecundario
          texto="Añadir lectura"
          etiquetaAccesible={`Añadir lectura — ${quien}`}
          deshabilitado={sinValor || lleno}
          onPress={() => cambiar({ lecturas: [...lecturas, ""] })}
        />
        {lleno && <Text style={s.tenue}>Máximo {MAX_LECTURAS} lecturas por punto.</Text>}

        <Campo
          etiqueta={`Valor adoptado (${d.unidad})`}
          accessibilityLabel={`Valor adoptado (${d.unidad}) — ${quien}`}
          value={campo.noRealizado ? "" : campo.texto}
          placeholder={campo.noRealizado ? "No realizado" : "Sin dato"}
          editable={!sinValor}
          keyboardType="decimal-pad"
          maxLength={8}
          onChangeText={(texto) => cambiar({ texto })}
        />
        {!campo.noRealizado &&
          (primeraInvalida === -1 && "error" in resultado ? (
            <Text style={s.aviso} accessibilityLiveRegion="polite">
              {resultado.error}
            </Text>
          ) : campo.texto.trim() === "" && lecturas.some((l) => lecturaValida(d, l)) ? (
            <Text style={s.aviso} accessibilityLiveRegion="polite">
              Falta elegir el valor adoptado.
            </Text>
          ) : (
            <Text style={s.tenue}>Escribe el valor o adopta una lectura.</Text>
          ))}

        {campo.noRealizado && (
          <>
            <Campo
              etiqueta="Motivo (opcional)"
              accessibilityLabel={`Motivo (opcional) — ${quien}`}
              value={campo.motivo}
              editable={!bloqueado}
              maxLength={200}
              onChangeText={(motivo) => cambiar({ motivo })}
            />
            {lecturas.length > 0 && (
              <Text style={s.aviso}>
                Mientras esté como no realizado, las lecturas no se guardan. Quítalas o desmarca «No
                realizado».
              </Text>
            )}
          </>
        )}
      </View>
    </Fila>
  )
}

function RecorridoPliegues({
  definiciones,
  campos,
  cambiarCampo,
  bloqueado,
  anteriores,
  fechaToma,
}: {
  anteriores?: Record<string, ReferenciaPliegue>
  fechaToma: string
  definiciones: DefinicionCorporal[]
  campos: Record<string, CampoCorporal>
  cambiarCampo: (id: string, cambio: Partial<CampoCorporal>) => void
  bloqueado: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const total = definiciones.length
  const previa = (d: DefinicionCorporal) => {
    const a = anteriores?.[d.id]
    return a && FechaAgendaSchema.safeParse(fechaToma).success && a.fecha <= fechaToma
      ? a
      : undefined
  }
  const [id, setId] = useState<string | null>(() => (total > 4 ? definiciones[0]!.id : null))
  const indice = definiciones.findIndex((d) => d.id === id)
  const guiado = indice !== -1
  const resultados = definiciones.map((d) =>
    resultadoCorporal(d, campos[d.id] ?? CAMPO_CORPORAL_VACIO),
  )
  const pendientes = definiciones.filter((_, i) => {
    const r = resultados[i]!
    return "error" in r || r.estado === "pendiente"
  })
  const revisados = total - pendientes.length
  const valores = resultados.flatMap((r) =>
    "estado" in r && r.estado === "registrado" ? [r.valor] : [],
  )
  const omitidos = revisados - valores.length
  const suma =
    total > 1 && valores.length === total
      ? valores.reduce((n, x) => n + Math.round(x * 100), 0) / 100
      : null
  const siguiente = pendientes.find((d) => definiciones.indexOf(d) > indice) ?? pendientes[0]
  const visibles = guiado ? [definiciones[indice]!] : definiciones
  return (
    <>
      <View style={s.resumen}>
        <View style={s.linea}>
          <Text style={s.revisados} accessibilityLiveRegion="polite">
            {revisados} de {total} {total === 1 ? "punto revisado" : "puntos revisados"}
          </Text>
          {total > 1 && (
            <Pulsable
              disabled={bloqueado}
              onPress={() => setId(guiado ? null : (siguiente ?? definiciones[0]!).id)}
              style={s.cambiarModo}
            >
              <Text style={s.enlace}>{guiado ? "Todos los puntos" : "Punto a punto"}</Text>
            </Pulsable>
          )}
        </View>
        <View style={s.pista}>
          <Avance actual={revisados} total={total} />
        </View>
        {suma !== null ? (
          <Text style={s.dato}>
            Suma de {total} pliegues · {decimal(suma)} mm
          </Text>
        ) : (
          <Text style={s.tenue}>
            {valores.length} con valor · {omitidos} sin realizar · {pendientes.length} pendientes
          </Text>
        )}
      </View>
      {guiado && (
        <View style={s.linea}>
          <Accion
            texto="Anterior"
            etiqueta="Punto anterior"
            deshabilitado={bloqueado || indice === 0}
            onPress={() => setId(definiciones[indice - 1]!.id)}
          />
          <Text style={s.nombre}>
            {indice + 1} / {total}
          </Text>
          <Accion
            texto="Siguiente"
            etiqueta="Punto siguiente"
            deshabilitado={bloqueado || indice === total - 1}
            onPress={() => setId(definiciones[indice + 1]!.id)}
          />
        </View>
      )}
      <Tarjeta>
        {visibles.map((d, n) => (
          <PuntoPliegue
            key={d.id}
            anterior={previa(d)}
            d={d}
            campo={campos[d.id] ?? CAMPO_CORPORAL_VACIO}
            cambiar={(cambio) => cambiarCampo(d.id, cambio)}
            bloqueado={bloqueado}
            primera={n === 0}
          />
        ))}
      </Tarjeta>
      {guiado && siguiente && siguiente.id !== id && (
        <BotonSecundario
          texto="Ir al siguiente pendiente"
          deshabilitado={bloqueado}
          onPress={() => setId(siguiente.id)}
        />
      )}
    </>
  )
}

/** El porcentaje propuesto y su corrección manual usan el mismo contrato de siempre. */
function GrasaPorPliegues({
  grasa,
  cambiar,
  bloqueado,
}: {
  grasa: CampoGrasa
  cambiar: (grasa: CampoGrasa) => void
  bloqueado: boolean
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.grupo}>
      <Text style={s.subtitulo} accessibilityRole="header">
        Porcentaje de grasa por pliegues
      </Text>
      <Tarjeta>
        <View style={s.relleno}>
          <Campo
            etiqueta="Porcentaje de grasa (%)"
            value={grasa.texto}
            placeholder="Sin dato"
            editable={!bloqueado}
            keyboardType="decimal-pad"
            maxLength={6}
            onChangeText={(texto) => cambiar({ ...grasa, texto })}
          />
          <Campo
            etiqueta="Método que usaste"
            value={grasa.metodo}
            editable={!bloqueado}
            maxLength={120}
            onChangeText={(metodo) => cambiar({ ...grasa, metodo })}
          />
          <Campo
            etiqueta="Fecha del cálculo (AAAA-MM-DD)"
            value={grasa.fecha}
            editable={!bloqueado}
            maxLength={10}
            onChangeText={(fecha) => cambiar({ ...grasa, fecha })}
          />
        </View>
      </Tarjeta>
    </View>
  )
}

/**
 * Bloque de plicómetro del editor de la visita. Controlado: recibe solo las
 * definiciones del bloque «pliegues», en su orden, y avisa de cada cambio.
 */
export function BloquePliegues({
  definiciones,
  campos,
  grasa,
  cambiarCampo,
  cambiarGrasa,
  bloqueado,
  fechaNacimiento,
  fechaToma = hoyAgenda(),
  anteriores,
}: {
  definiciones: DefinicionCorporal[]
  campos: Record<string, CampoCorporal>
  grasa: CampoGrasa
  cambiarCampo: (id: string, cambio: Partial<CampoCorporal>) => void
  cambiarGrasa: (grasa: CampoGrasa) => void
  bloqueado: boolean
  fechaNacimiento?: string | null
  fechaToma?: string
  anteriores?: Record<string, ReferenciaPliegue>
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View style={s.bloque}>
      <View style={s.grupo}>
        <Titulo>Pliegues</Titulo>
        {definiciones.length === 0 ? (
          <Text style={s.tenue}>La plantilla de esta visita no tiene puntos de pliegues.</Text>
        ) : (
          <RecorridoPliegues
            definiciones={definiciones}
            campos={campos}
            cambiarCampo={cambiarCampo}
            fechaToma={fechaToma}
            anteriores={anteriores}
            bloqueado={bloqueado}
          />
        )}
      </View>
      <CalculoPliegues
        definiciones={definiciones}
        campos={campos}
        fechaNacimiento={fechaNacimiento}
        fechaToma={fechaToma}
        cambiar={cambiarGrasa}
        bloqueado={bloqueado}
      />
      <GrasaPorPliegues grasa={grasa} cambiar={cambiarGrasa} bloqueado={bloqueado} />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    bloque: { gap: 20 },
    referencia: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      padding: 12,
      borderRadius: 12,
      backgroundColor: tema.hundido,
      gap: 8,
      marginVertical: 6,
    },
    resumen: { gap: 10, backgroundColor: tema.superficieAlta, borderRadius: 18, padding: 16 },
    linea: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      columnGap: 6,
      rowGap: 4,
    },
    revisados: { fontSize: 18, fontFamily: tema.fuenteDeporte, color: tema.texto },
    pista: { height: 5, borderRadius: 4, overflow: "hidden", backgroundColor: tema.borde },
    dato: {
      fontSize: 16,
      fontFamily: tema.fuenteSemi,
      color: tema.texto,
      fontVariant: ["tabular-nums"],
    },
    enlace: { fontSize: 14, fontFamily: tema.fuenteBoton, color: tema.acento },
    cambiarModo: { justifyContent: "center", borderRadius: 8 },
    grupo: { gap: 12 },
    punto: { flex: 1, minWidth: 0, gap: 4 },
    cabecera: { flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-start" },
    textos: { flexGrow: 1, flexBasis: 142, minWidth: 0, gap: 4 },
    nombre: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 16 },
    subtitulo: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 16 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    aviso: { color: tema.aviso, fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 18 },
    lectura: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 8 },
    campoLectura: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
    acciones: { flexDirection: "row", gap: 8 },
    accion: {
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    marcada: { borderColor: tema.acento, backgroundColor: tema.acentoSuave },
    apagado: { opacity: 0.5 },
    textoAccion: { color: tema.textoSecundario, fontFamily: tema.fuenteSemi, fontSize: 14 },
    relleno: { paddingBottom: 16 },
  }),
)
