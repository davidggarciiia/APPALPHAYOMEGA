import { useEffect, useRef, useState } from "react"
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native"
import {
  metabolismoBasal,
  type BorradorDieta,
  type DietaPublicada,
  type ListadoMedidas,
  type Macros,
  type TipoDeDia,
  type Suplemento,
  type ValoracionCorporal,
} from "@alpha-omega/shared"

import { edadEn, leerDecimal, miles, pesoLegible } from "../seguimiento/modelo"
import { hoyAgenda } from "../entrenamiento/fechas"
import { Fila, Tarjeta, Titulo } from "../entrenamiento/plan/piezas"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { crearEstilos, useTema } from "../tema"
import { deficit, gastoTotal, gramosDeMacros, porcentajesDe, type Pauta } from "./calculo"
import { esCreatina } from "./hoy-modelo"

const CREATINA: Suplemento = { nombre: "Creatina monohidrato", dosis: null }

/** Estado del formulario: textos tal como se escriben. */
type Textos = {
  peso: string
  altura: string
  edad: string
  grasa: string
  factor: string
  kcal: string
  margen: string
  hidratos: string
  proteina: string
  grasas: string
}

const coma = (valor: number | null | undefined): string =>
  valor === null || valor === undefined ? "" : String(valor).replace(".", ",")

type ModoReparto = "soloKcal" | "conservar" | "porcentajes"

function datosObjetivo(tipo?: TipoDeDia) {
  const objetivoInicial = tipo?.objetivo ?? null
  const pct = objetivoInicial ? porcentajesDe(objetivoInicial) : null
  const modo: ModoReparto =
    !objetivoInicial || pct
      ? "porcentajes"
      : [objetivoInicial.grasaG, objetivoInicial.proteinaG, objetivoInicial.hidratosG].some(
            (g) => g !== null,
          )
        ? "conservar"
        : "soloKcal"
  return {
    modo,
    objetivoInicial,
    repartoInicial: {
      kcal: coma(objetivoInicial?.kcal),
      hidratos: coma(pct?.hidratos ?? 45),
      proteina: coma(pct?.proteina ?? 25),
      grasas: coma(pct?.grasas ?? 30),
    },
    margen: coma(tipo?.margenKcal ?? (objetivoInicial ? 0 : 100)),
  }
}

/** La pauta guardada manda; una valoración parcial conserva sus huecos. */
export function textosIniciales(
  documento: DietaPublicada["documento"] | null,
  medidas: ListadoMedidas | null,
  valoracion: ValoracionCorporal | null = null,
): Formulario {
  const calculo = documento?.calculo
  const objetivo = datosObjetivo(documento?.tiposDeDia[0])
  const ultima = <K extends "pesoKg" | "alturaCm" | "grasaPct">(clave: K) =>
    [...(medidas?.medidas ?? [])].reverse().find((m) => m[clave] !== null)?.[clave] ?? null
  const corporal = (magnitud: "peso" | "altura" | "grasa", unidad: "kg" | "cm" | "%") => {
    const definiciones = (valoracion?.definiciones ?? [])
      .filter((d) => d.magnitud === magnitud && d.unidad === unidad)
      .sort((a, b) => Number(b.bloque === "medidas") - Number(a.bloque === "medidas"))
    for (const definicion of definiciones) {
      const resultado = valoracion?.corporales.find((r) => r.definicionId === definicion.id)
      if (resultado?.estado === "registrado") return resultado.valor
    }
    return null
  }
  const nacimiento = medidas?.fechaNacimiento ?? null
  return {
    destino: documento && documento.tiposDeDia.length > 1 ? null : undefined,
    suplementosIniciales: documento?.suplementos ?? [],
    notaCalculo: calculo?.nota ?? null,
    modo: objetivo.modo,
    objetivoInicial: objetivo.objetivoInicial,
    repartoInicial: objetivo.repartoInicial,
    otrasIndicaciones: (documento?.indicaciones ?? []).filter((i) => i.titulo !== "Peso en ayunas")
      .length,
    textos: {
      peso: coma(calculo?.pesoKg ?? (valoracion ? corporal("peso", "kg") : ultima("pesoKg"))),
      altura: coma(
        calculo?.alturaCm ?? (valoracion ? corporal("altura", "cm") : ultima("alturaCm")),
      ),
      edad: coma(calculo?.edad ?? (nacimiento ? edadEn(nacimiento, hoyAgenda()) : null)),
      grasa: coma(
        calculo
          ? calculo.grasaPct
          : valoracion
            ? (valoracion.grasaPorPliegues?.valorPct ?? corporal("grasa", "%"))
            : ultima("grasaPct"),
      ),
      factor: coma(calculo?.factorActividad ?? 1.55),
      ...objetivo.repartoInicial,
      margen: objetivo.margen,
    },
    sexo: calculo?.sexo ?? "hombre",
    creatina: (documento?.suplementos ?? []).some(esCreatina),
    pesoDiario: (documento?.indicaciones ?? []).some((i) => i.titulo === "Peso en ayunas"),
    registroComidas: documento?.registroComidas ?? true,
    nota: documento?.nota ?? "",
  }
}

type Formulario = {
  destino: string | null | undefined
  textos: Textos
  sexo: "hombre" | "mujer"
  creatina: boolean
  pesoDiario: boolean
  registroComidas: boolean
  nota: string
  suplementosIniciales: Suplemento[]
  notaCalculo: string | null
  modo: ModoReparto
  objetivoInicial: Macros | null
  repartoInicial: Pick<Textos, "kcal" | "hidratos" | "proteina" | "grasas">
  otrasIndicaciones: number
}

const numero = (texto: string): number | null => {
  const valor = leerDecimal(texto)
  return valor === null || Number.isNaN(valor) ? null : valor
}

/** La pauta que sale del formulario, o qué falta para poder publicarla. */
export function pautaDesde(f: Formulario): Pauta | string {
  const t = f.textos
  const p = numero(t.peso)
  const al = numero(t.altura)
  const ed = numero(t.edad)
  const fa = numero(t.factor)
  const k = numero(t.kcal)
  const reparto = {
    hidratos: numero(t.hidratos) ?? 0,
    proteina: numero(t.proteina) ?? 0,
    grasas: numero(t.grasas) ?? 0,
  }
  if (p === null || p < 30 || p > 400) return "Escribe el peso (30–400 kg)."
  if (al === null || al < 100 || al > 250) return "Escribe la altura (100–250 cm)."
  if (ed === null || ed < 10 || ed > 100) return "Escribe la edad."
  if (fa === null || fa < 1.2 || fa > 2.2) return "El factor de actividad va de 1,2 a 2,2."
  if (k === null || !Number.isInteger(k) || k < 800 || k > 10000)
    return "Escribe las calorías del objetivo en números enteros."
  const margen = t.margen.trim() === "" ? 0 : numero(t.margen)
  if (margen === null || !Number.isInteger(margen) || margen > 1000)
    return "El margen debe ser un número entero entre 0 y 1000 kcal."
  if (margen > k) return "El margen no puede superar las calorías del objetivo."
  if (f.modo === "porcentajes") {
    if ([t.hidratos, t.proteina, t.grasas].some((v) => numero(v) === null))
      return "Escribe un número en cada porcentaje. Puedes indicar 0."
    if (Math.abs(reparto.hidratos + reparto.proteina + reparto.grasas - 100) > 1e-8)
      return "Los porcentajes de macros tienen que sumar 100."
  }
  if (f.pesoDiario && f.otrasIndicaciones >= 10)
    return "La dieta ya tiene diez indicaciones. Edita las indicaciones antes de añadir el peso diario."
  const grasa = numero(t.grasa)
  if (t.grasa.trim() !== "" && (grasa === null || grasa < 2 || grasa > 70))
    return "Escribe la grasa corporal (2–70 %) o deja el campo vacío."
  if (f.destino === null) return "Elige a qué tipo de día aplicar el objetivo."
  const nota = f.nota.trim()
  const sinCambiarObjetivo = (
    Object.keys(f.repartoInicial) as Array<keyof typeof f.repartoInicial>
  ).every((clave) => t[clave] === f.repartoInicial[clave])
  const suplementos = f.suplementosIniciales.filter((s) => f.creatina || !esCreatina(s))
  if (f.creatina && !f.suplementosIniciales.some(esCreatina)) suplementos.push(CREATINA)
  if (suplementos.length > 10) return "La dieta admite hasta 10 suplementos."
  const objetivo =
    f.modo === "soloKcal"
      ? { kcal: k, hidratosG: null, proteinaG: null, grasaG: null }
      : f.objetivoInicial &&
          (f.modo === "conservar" || (sinCambiarObjetivo && porcentajesDe(f.objetivoInicial)))
        ? { ...f.objetivoInicial, kcal: k }
        : { kcal: k, ...gramosDeMacros(k, reparto) }
  if ([objetivo.proteinaG, objetivo.hidratosG, objetivo.grasaG].some((g) => g !== null && g > 2000))
    return "Revisa los porcentajes. El plan admite hasta 2000 g por macronutriente."
  return {
    ...(f.destino && { destino: f.destino }),
    objetivo,
    margenKcal: margen,
    suplementos,
    registroComidas: f.registroComidas,
    pesoDiario: f.pesoDiario,
    nota: nota === "" ? null : nota,
    calculo: {
      pesoKg: p,
      alturaCm: Math.round(al),
      edad: Math.round(ed),
      sexo: f.sexo,
      grasaPct: grasa,
      factorActividad: fa,
      nota: f.notaCalculo,
    },
  }
}

function Campo({
  etiqueta,
  valor,
  cambiar,
  unidad,
  ancho = 72,
  bloqueado = false,
}: {
  etiqueta: string
  valor: string
  cambiar: (texto: string) => void
  unidad?: string
  ancho?: number
  bloqueado?: boolean
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View style={s.campoFila}>
      <TextInput
        accessibilityLabel={etiqueta}
        value={valor}
        editable={!bloqueado}
        onChangeText={cambiar}
        keyboardType="decimal-pad"
        selectionColor={tema.acento}
        style={[s.campo, { width: ancho }]}
        maxLength={6}
      />
      {unidad && <Text style={s.tenue}>{unidad}</Text>}
    </View>
  )
}

/**
 * «Pauta» de la ficha del nutricionista: cálculo del gasto con Mifflin-St Jeor,
 * objetivo diario con rango y reparto, suplementos, pautas y nota. Devuelve la
 * pauta lista para publicar, o el motivo por el que aún no lo está.
 */
export function PautaNutricion({
  nombre,
  base,
  medidas,
  valoracion = null,
  resumen,
  alCambiar,
  bloqueado = false,
}: {
  nombre: string
  /** Borrador o, si no hay, la dieta vigente: de ahí se parte. */
  base: BorradorDieta | DietaPublicada | null
  medidas: ListadoMedidas | null
  valoracion?: ValoracionCorporal | null
  /** «Últimos 7 días», ya calculado. */
  resumen: React.ReactNode
  alCambiar: (pauta: Pauta | string) => void
  bloqueado?: boolean
}): React.JSX.Element {
  const { tema, degradadoOro } = useTema()
  const s = useEstilos()
  const { width } = useWindowDimensions()
  const [formulario, setFormulario] = useState<Formulario>(() =>
    textosIniciales(base?.documento ?? null, medidas, valoracion),
  )
  const editados = useRef(new Set<keyof Textos>())
  useEffect(() => {
    if (base?.documento.calculo) return
    const iniciales = textosIniciales(base?.documento ?? null, medidas, valoracion).textos
    setFormulario((actual) => {
      const textos = { ...actual.textos }
      let cambiado = false
      for (const clave of ["peso", "altura", "grasa", "edad"] as const)
        if (!editados.current.has(clave) && textos[clave] !== iniciales[clave]) {
          textos[clave] = iniciales[clave]
          cambiado = true
        }
      return cambiado ? { ...actual, textos } : actual
    })
  }, [base?.documento, medidas, valoracion])
  const { textos, sexo, creatina, pesoDiario, registroComidas, nota } = formulario
  useEffect(() => {
    alCambiar(pautaDesde(formulario))
  }, [formulario, alCambiar])
  const cambiarFormulario = (cambio: Partial<Formulario>): void => {
    if (!bloqueado) setFormulario((actual) => ({ ...actual, ...cambio }))
  }
  const cambiar =
    (clave: keyof Textos) =>
    (texto: string): void => {
      if (!bloqueado) {
        editados.current.add(clave)
        setFormulario((actual) => ({ ...actual, textos: { ...actual.textos, [clave]: texto } }))
      }
    }

  const objetivoEditado = (["kcal", "margen", "hidratos", "proteina", "grasas"] as const).some(
    (campo) => editados.current.has(campo),
  )
  const elegirDestino = (id: string): void => {
    const tipo = base?.documento.tiposDeDia.find((d) => d.id === id)
    if (!tipo || objetivoEditado) return cambiarFormulario({ destino: id })
    const { modo, objetivoInicial, repartoInicial, margen } = datosObjetivo(tipo)
    cambiarFormulario({
      destino: id,
      modo,
      objetivoInicial,
      repartoInicial,
      textos: { ...textos, ...repartoInicial, margen },
    })
  }
  const peso = numero(textos.peso)
  const altura = numero(textos.altura)
  const edad = numero(textos.edad)
  const factor = numero(textos.factor)
  const kcal = numero(textos.kcal)
  const margen = textos.margen.trim() === "" ? 0 : numero(textos.margen)
  const pct = {
    hidratos: numero(textos.hidratos) ?? 0,
    proteina: numero(textos.proteina) ?? 0,
    grasas: numero(textos.grasas) ?? 0,
  }
  const basal =
    peso !== null && altura !== null && edad !== null
      ? metabolismoBasal({
          pesoKg: peso,
          alturaCm: Math.round(altura),
          edad: Math.round(edad),
          sexo,
        })
      : null
  const gasto = basal !== null && factor !== null ? gastoTotal(basal, factor) : null
  const sinCambiarObjetivo = (
    Object.keys(formulario.repartoInicial) as Array<keyof typeof formulario.repartoInicial>
  ).every((clave) => textos[clave] === formulario.repartoInicial[clave])
  const gramos =
    formulario.objetivoInicial &&
    (formulario.modo === "conservar" ||
      (sinCambiarObjetivo && porcentajesDe(formulario.objetivoInicial)))
      ? formulario.objetivoInicial
      : kcal !== null
        ? gramosDeMacros(kcal, pct)
        : null
  const suma = Number((pct.hidratos + pct.proteina + pct.grasas).toFixed(8))

  const dosColumnas = width >= 900
  const primerNombre = nombre.split(" ")[0] ?? nombre
  const etiquetaCreatina =
    formulario.suplementosIniciales
      .filter(esCreatina)
      .map((s) => (s.dosis === null ? s.nombre : `${s.nombre}, ${s.dosis}`))
      .join(" · ") || CREATINA.nombre

  const conmutador = (
    texto: string,
    valor: boolean,
    cambio: (v: boolean) => void,
  ): React.JSX.Element => (
    <View style={s.conmutador}>
      <Text style={[s.texto, s.flex]}>{texto}</Text>
      <Switch
        accessibilityLabel={texto}
        value={valor}
        disabled={bloqueado}
        onValueChange={cambio}
        trackColor={{ true: tema.acento, false: tema.superficieAlta }}
        thumbColor={tema.texto}
      />
    </View>
  )

  return (
    <View style={s.contenido}>
      {resumen}
      <View style={[s.columnas, dosColumnas && s.columnasAnchas]}>
        <View style={[s.grupo, dosColumnas && s.columna]}>
          <Titulo>Cálculo del gasto</Titulo>
          {!base?.documento.calculo && valoracion && (
            <Text style={s.tenue}>Valoración publicada · {fechaCorta(valoracion.fechaToma)}</Text>
          )}
          <Tarjeta>
            <Fila primera>
              <Text style={[s.texto, s.flex]}>Peso</Text>
              <Campo
                bloqueado={bloqueado}
                etiqueta="Peso en kg"
                valor={textos.peso}
                cambiar={cambiar("peso")}
                unidad="kg"
              />
            </Fila>
            <Fila>
              <Text style={[s.texto, s.flex]}>Altura y edad</Text>
              <Campo
                bloqueado={bloqueado}
                etiqueta="Altura en cm"
                valor={textos.altura}
                cambiar={cambiar("altura")}
                unidad="cm"
                ancho={60}
              />
              <Campo
                bloqueado={bloqueado}
                etiqueta="Edad"
                valor={textos.edad}
                cambiar={cambiar("edad")}
                unidad="años"
                ancho={48}
              />
            </Fila>
            <Fila>
              <Text style={[s.texto, s.flex]}>Sexo</Text>
              <View style={s.sexos} accessibilityRole="radiogroup" accessibilityLabel="Sexo">
                {(["hombre", "mujer"] as const).map((valor) => (
                  <Pressable
                    key={valor}
                    accessibilityRole="radio"
                    aria-checked={sexo === valor}
                    disabled={bloqueado}
                    accessibilityState={{ checked: sexo === valor }}
                    onPress={() => cambiarFormulario({ sexo: valor })}
                    style={[s.sexo, sexo === valor && degradadoOro]}
                  >
                    <Text style={[s.textoSexo, sexo === valor && s.textoSexoActivo]}>
                      {valor === "hombre" ? "Hombre" : "Mujer"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Fila>
            <Fila>
              <Text style={[s.texto, s.flex]}>Grasa corporal</Text>
              <Campo
                bloqueado={bloqueado}
                etiqueta="Grasa corporal en %"
                valor={textos.grasa}
                cambiar={cambiar("grasa")}
                unidad="%"
              />
            </Fila>
            <Fila>
              <Text style={[s.texto, s.flex]}>Metabolismo basal</Text>
              <Text style={s.valor}>
                {basal === null ? "—" : `${miles(basal)} kcal · Mifflin-St Jeor`}
              </Text>
            </Fila>
            <Fila>
              <Text style={[s.texto, s.flex]}>Factor de actividad</Text>
              <Campo
                bloqueado={bloqueado}
                etiqueta="Factor de actividad"
                valor={textos.factor}
                cambiar={cambiar("factor")}
              />
            </Fila>
            <Fila>
              <Text style={[s.fuerte, s.flex]}>Gasto total estimado</Text>
              <Text style={s.fuerte}>{gasto === null ? "—" : `${miles(gasto)} kcal`}</Text>
            </Fila>
          </Tarjeta>
          <Text style={s.tenue}>
            Se revisa con el peso medio semanal, no con el de un día.
            {peso !== null ? ` Peso de partida: ${pesoLegible(peso)}.` : ""}
          </Text>
        </View>

        <View style={[s.grupo, dosColumnas && s.columna]}>
          <Titulo>Objetivo diario</Titulo>
          <View style={s.objetivo}>
            {base && base.documento.tiposDeDia.length > 1 && (
              <View
                style={s.grupo}
                accessibilityRole="radiogroup"
                accessibilityLabel="Aplicar el objetivo a"
              >
                <Text style={s.fuerte}>Aplicar el objetivo a</Text>
                <Text style={s.tenue}>
                  {objetivoEditado
                    ? "Los cambios se conservan al elegir otro destino."
                    : "Elige un tipo para cargar su objetivo antes de editarlo."}
                </Text>
                <View style={s.destinos}>
                  {[
                    ...base.documento.tiposDeDia.map((tipo) => ({
                      id: tipo.id,
                      nombre: "Solo " + tipo.nombre,
                    })),
                    { id: "todos", nombre: "Todos los tipos" },
                  ].map(({ id, nombre: etiqueta }) => {
                    const elegido = formulario.destino === id
                    return (
                      <Pressable
                        key={id}
                        accessibilityRole="radio"
                        aria-checked={elegido}
                        accessibilityState={{ checked: elegido, disabled: bloqueado }}
                        disabled={bloqueado}
                        onPress={() => elegirDestino(id)}
                        style={[s.sexo, s.destino, elegido && degradadoOro]}
                      >
                        <Text style={[s.textoSexo, elegido && s.textoSexoActivo]}>{etiqueta}</Text>
                      </Pressable>
                    )
                  })}
                </View>
                <Text style={s.tenue}>
                  Las notas, los suplementos y el registro se aplican a toda la semana.
                </Text>
              </View>
            )}
            <View style={s.filaObjetivo}>
              <View style={s.celdaObjetivo}>
                <Text style={s.tenue}>Calorías</Text>
                <Campo
                  bloqueado={bloqueado}
                  etiqueta="Calorías del objetivo"
                  valor={textos.kcal}
                  cambiar={cambiar("kcal")}
                  unidad="kcal"
                  ancho={76}
                />
              </View>
              <View style={s.celdaObjetivo}>
                <Text style={s.tenue}>Rango ±</Text>
                <Campo
                  bloqueado={bloqueado}
                  etiqueta="Margen del rango en kcal"
                  valor={textos.margen}
                  cambiar={cambiar("margen")}
                  ancho={76}
                  unidad="kcal"
                />
              </View>
            </View>
            {kcal !== null &&
              margen !== null &&
              Number.isInteger(margen) &&
              margen > 0 &&
              margen <= Math.min(kcal, 1000) && (
                <Text style={s.fuerte}>
                  {miles(kcal - margen)}–{miles(kcal + margen)} kcal
                </Text>
              )}
            {kcal !== null && gasto !== null && (
              <Text style={s.tenue}>
                {(() => {
                  const d = deficit(kcal, gasto)
                  return d.kcal >= 0
                    ? `Déficit de unos ${Math.round(d.kcal / 10) * 10} kcal, un ${d.pct} %`
                    : `Superávit de unos ${Math.round(-d.kcal / 10) * 10} kcal, un ${-d.pct} %`
                })()}
              </Text>
            )}
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Reparto de macros"
              style={s.destinos}
            >
              {(
                [
                  ["soloKcal", "Solo kcal"],
                  ["porcentajes", "Porcentajes"],
                  ["conservar", "Mantener gramos"],
                ] as const
              ).map(([modo, etiqueta]) => {
                const inicial = formulario.objetivoInicial
                if (
                  modo === "conservar" &&
                  (!inicial ||
                    [inicial.proteinaG, inicial.hidratosG, inicial.grasaG].every((g) => g === null))
                )
                  return null
                const elegido = formulario.modo === modo
                return (
                  <Pressable
                    key={modo}
                    accessibilityRole="radio"
                    aria-checked={elegido}
                    accessibilityState={{ checked: elegido, disabled: bloqueado }}
                    disabled={bloqueado}
                    onPress={() => {
                      if (elegido) return
                      editados.current.add("hidratos")
                      cambiarFormulario({ modo })
                    }}
                    style={[s.sexo, s.destino, elegido && degradadoOro]}
                  >
                    <Text style={[s.textoSexo, elegido && s.textoSexoActivo]}>{etiqueta}</Text>
                  </Pressable>
                )
              })}
            </View>
            {formulario.modo === "soloKcal" && (
              <Text style={s.tenue}>
                Se publicarán las calorías y el margen sin objetivos de macros.
              </Text>
            )}
            {formulario.modo === "conservar" && formulario.objetivoInicial && (
              <Text style={s.tenue}>
                Se conservan los gramos actuales de{" "}
                {[
                  ["hidratos", formulario.objetivoInicial.hidratosG],
                  ["proteína", formulario.objetivoInicial.proteinaG],
                  ["grasas", formulario.objetivoInicial.grasaG],
                ]
                  .filter(([, g]) => g !== null)
                  .map(([nombre, g]) => nombre + " (" + g + " g)")
                  .join(", ")}
                .
              </Text>
            )}
            {formulario.modo === "porcentajes" && (
              <>
                <View style={s.barra} accessible={false}>
                  <View
                    style={[
                      s.tramo,
                      { flex: Math.max(pct.hidratos, 1), backgroundColor: tema.acento },
                    ]}
                  />
                  <View
                    style={[
                      s.tramo,
                      { flex: Math.max(pct.proteina, 1), backgroundColor: tema.textoSecundario },
                    ]}
                  />
                  <View
                    style={[
                      s.tramo,
                      { flex: Math.max(pct.grasas, 1), backgroundColor: tema.naranja },
                    ]}
                  />
                </View>
                <View style={s.macros}>
                  {(
                    [
                      ["hidratos", "Hidratos", gramos?.hidratosG, tema.acento],
                      ["proteina", "Proteína", gramos?.proteinaG, tema.textoSecundario],
                      ["grasas", "Grasas", gramos?.grasaG, tema.naranja],
                    ] as const
                  ).map(([clave, texto, g, color]) => (
                    <View key={clave} style={s.macro}>
                      <View style={s.campoFila}>
                        <View style={[s.punto, { backgroundColor: color }]} />
                        <Text style={[s.tenue, { flexShrink: 1 }]}>{texto}</Text>
                      </View>
                      <Campo
                        bloqueado={bloqueado}
                        etiqueta={`Porcentaje de ${texto.toLowerCase()}`}
                        valor={textos[clave]}
                        cambiar={cambiar(clave)}
                        unidad="%"
                        ancho={54}
                      />
                      <Text style={s.gramos}>{g == null ? "—" : `${g} g`}</Text>
                      {clave === "proteina" && g != null && peso !== null && peso > 0 && (
                        <Text style={s.tenue}>
                          {coma(Math.round((g / peso) * 10) / 10)} g por kg
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
                {suma !== 100 && (
                  <Text style={s.error}>Los porcentajes suman {suma} %, no 100.</Text>
                )}
              </>
            )}
            <View style={s.separador} />
            {conmutador(etiquetaCreatina, creatina, (v) => cambiarFormulario({ creatina: v }))}
            {conmutador("Peso en ayunas cada día", pesoDiario, (v) =>
              cambiarFormulario({ pesoDiario: v }),
            )}
            {conmutador("Registro de comidas completo", registroComidas, (v) =>
              cambiarFormulario({ registroComidas: v }),
            )}
          </View>
        </View>
      </View>

      <View style={s.grupo}>
        <Titulo>{`Nota para ${primerNombre}`}</Titulo>
        <TextInput
          accessibilityLabel={`Nota para ${primerNombre}`}
          value={nota}
          editable={!bloqueado}
          onChangeText={(texto) => cambiarFormulario({ nota: texto })}
          placeholder="Lo que verá en su pestaña Nutrición…"
          placeholderTextColor={tema.marcador}
          multiline
          maxLength={1000}
          style={s.nota}
        />
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenido: { gap: 28 },
    columnas: { gap: 28 },
    columnasAnchas: { flexDirection: "row", alignItems: "flex-start" },
    columna: { flex: 1 },
    grupo: { gap: 12 },
    flex: { flex: 1 },
    texto: { color: tema.texto, fontFamily: tema.fuenteTexto, fontSize: 15 },
    fuerte: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    valor: { color: tema.textoSecundario, fontFamily: tema.fuenteTexto, fontSize: 14 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 13 },
    error: { color: tema.aviso, fontFamily: tema.fuenteTexto, fontSize: 13 },
    campoFila: { flexDirection: "row", alignItems: "center", gap: 6 },
    campo: {
      height: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: tema.hundido,
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 15,
      textAlign: "center",
    },
    destinos: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    destino: { maxWidth: "100%" },
    sexos: { flexDirection: "row", gap: 6 },
    sexo: {
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      justifyContent: "center",
    },
    textoSexo: { color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 14 },
    textoSexoActivo: { color: tema.sobreAcento, fontFamily: tema.fuenteBoton },
    objetivo: {
      backgroundColor: tema.superficie,
      borderRadius: 20,
      padding: 16,
      gap: 12,
      borderWidth: 1,
      borderColor: tema.bordeDestacado,
    },
    filaObjetivo: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
    celdaObjetivo: { gap: 4, flexGrow: 1, minWidth: 106 },
    barra: { flexDirection: "row", gap: 3, height: 6 },
    tramo: { borderRadius: 3 },
    macros: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
    macro: { flex: 1, minWidth: 76, gap: 6 },
    punto: { width: 8, height: 8, borderRadius: 4 },
    gramos: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 20 },
    separador: { height: 1, backgroundColor: tema.borde },
    conmutador: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
    nota: {
      minHeight: 96,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: tema.superficie,
      color: tema.texto,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      padding: 14,
      textAlignVertical: "top",
    },
  }),
)
