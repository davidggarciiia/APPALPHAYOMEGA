import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import { ChipsRir } from "../../componentes/chips-rir"
import { Aparicion } from "../../componentes/aparicion"
import { FlechaDesplegable } from "../../componentes/flecha-desplegable"
import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, useTema } from "../../tema"
import type { SerieConDistancia } from "../registro-modelo"
import { objetivoDeSerie } from "../sesion/modelo"
import { Fila, Tarjeta, Titulo } from "./piezas"

const RESERVA = [
  "No te quedaba otra repetición.",
  "Te quedaba una repetición.",
  "Te quedaban dos repeticiones.",
  "Te quedaban tres repeticiones.",
  "Te quedaban cuatro repeticiones.",
  "Te quedaban cinco o más repeticiones.",
]

const SEMAFORO = [
  { color: "exito" as const, titulo: "Verde · sigue", texto: "Esfuerzo normal, sin dolor" },
  {
    color: "aviso" as const,
    titulo: "Ámbar · para y avisa",
    texto: "Va a más: regístrala y avisa",
  },
  {
    color: "error" as const,
    titulo: "Rojo · termina y avisa",
    texto: "Dolor agudo, mareo o falta de aire",
  },
]

/**
 * Una serie de ejemplo por unidad, leída con el formato de la sesión: «8–10»,
 * «30 s» y «20 m». Una unidad nueva sin ejemplo no compila.
 */
const EJEMPLOS = {
  repeticiones: {
    id: "",
    tipoMedicion: "repeticiones",
    pesoKg: null,
    repeticiones: 8,
    repeticionesMax: 10,
  },
  tiempo: { id: "", tipoMedicion: "tiempo", pesoKg: null, segundos: 30 },
  distancia: { id: "", tipoMedicion: "distancia", pesoKg: null, metros: 20 },
} satisfies {
  [U in SerieConDistancia["tipoMedicion"]]: Extract<SerieConDistancia, { tipoMedicion: U }>
}

const ejemplo = (unidad: keyof typeof EJEMPLOS): string => `«${objetivoDeSerie(EJEMPLOS[unidad])}»`

/** Contenido fijo de la app: la guía no depende del plan. */
export const TEMAS_DE_LA_GUIA = [
  {
    titulo: "Cómo registrar la sesión",
    texto:
      "Toca el nombre para elegir el ejercicio. Ajusta los kilos y las repeticiones con − y + o toca la cifra para escribirla. Marca el RIR si lo sabes. Pulsa «Registrar serie» y, al acabar el ejercicio, «Siguiente». Si te equivocas, pulsa «Deshacer». Para saltarte una serie, entra en «Más opciones» y toca «Omitir serie».",
  },
  {
    titulo: "Cómo consultar tu rutina",
    texto:
      "En «Rutina», elige un día. Toca el nombre del ejercicio para ver la técnica. Si las series cambian de carga o de objetivo, toca el número de series para verlas una a una. En sesiones largas puedes buscar por nombre, bloque o número.",
  },
  {
    titulo: "Si prefieres la tabla",
    texto:
      "En «Más opciones» elige «Ver tabla del bloque». Toca los kilos o las repeticiones para cambiarlos y la casilla de la derecha para marcar la serie. Vuelve a tocarla para desmarcarla. Para omitir una serie, mantén pulsada la casilla.",
  },
  {
    titulo: "Descanso entre series",
    texto:
      "Al marcar una serie arranca el descanso. Con −15 y +15 lo acortas o lo alargas, y con «Saltar» lo quitas.",
  },
  {
    titulo: "RIR objetivo y RIR registrado",
    texto:
      "El objetivo es lo que te propone tu entrenador. Marca las repeticiones que crees que aún podías hacer con la misma técnica, aunque sean distintas del objetivo. Puedes dejarlo en blanco. Según el ejercicio, verás el selector en cada serie, al final o en ninguna.",
  },
  {
    titulo: "Cómo se ajusta tu sesión",
    texto:
      "Tu entrenador revisa lo que registras: series, repeticiones, kilos, RIR y los avisos de molestias. Con eso decide si sube la carga, la mantiene o baja el volumen. Si llegas cansado o con molestias, díselo con el aviso de molestia o con una nota: se recortan series de accesorios y los ejercicios principales se mantienen.",
  },
  {
    titulo: "Cómo se mide cada serie",
    texto: `Cada serie indica su unidad junto al objetivo: ${ejemplo("repeticiones")} son repeticiones, ${ejemplo("tiempo")} son segundos y ${ejemplo("distancia")} son metros, por ejemplo al transportar un peso. Registra lo que hayas hecho en esa misma unidad y, si el ejercicio lleva carga, también los kilos.`,
  },
  {
    titulo: "Cómo subir las cargas",
    texto:
      "En la doble progresión, primero sumas repeticiones con el mismo peso. Cuando completas el rango previsto, consulta «Objetivo e historial». Si aparece «Próxima sesión», verás el aumento de carga para el siguiente entrenamiento. Al repetir kilos y repeticiones, marca el RIR que has sentido esta vez.",
  },
  {
    titulo: "Técnica y respiración",
    texto:
      "Antes que el peso, la técnica. Coge aire antes de bajar, mantén el abdomen firme y suéltalo al subir. Baja controlando, sin rebotes. Si pierdes la postura, para ahí: esa serie ya cuenta. Pulsa «Ver técnica» junto al nombre del ejercicio para leer las instrucciones. Algunas fichas también incluyen un vídeo o una animación.",
  },
  {
    titulo: "Qué contar a tu entrenador",
    texto:
      "Si notas una molestia, abre «Más opciones» y pulsa «Tengo una molestia». En la tabla encontrarás el triángulo de aviso junto al ejercicio. Para explicar un cambio de máquina o cómo te has sentido, usa «Añadir nota».",
  },
  {
    titulo: "Terminar la sesión",
    texto:
      "Pulsa «Terminar y enviar» después de la última serie o «Terminar» en la parte superior. Si quedan series pendientes, la app te pregunta antes de enviar. Para continuar más tarde, sal sin enviar. El borrador queda en este dispositivo.",
  },
  {
    titulo: "Semana de calibración",
    texto:
      "Las primeras sesiones de un bloque sirven para encontrar tus cargas. Empieza con el peso orientativo y ajústalo para terminar cada serie con el RIR indicado. Donde pone «Calibrar», busca el peso con el que llegas al rango con técnica limpia: será tu referencia.",
  },
  {
    titulo: "Qué llevar",
    texto:
      "Ropa cómoda y calzado estable, de suela plana para los días de pierna. Agua, una toalla y el móvil con la app para registrar. Si tu entrenador te lo ha indicado: gomas, cinturón o straps.",
  },
]

/** Pestaña «Guía»: la escala de RIR, el semáforo de molestias y los temas. */
function PracticaRir(): React.JSX.Element {
  const s = useEstilos()
  const [reserva, setReserva] = useState(2)
  return (
    <View style={s.practica}>
      <Text style={s.fuerte}>
        Has hecho 8 repeticiones. ¿Cuántas más podías hacer con la misma técnica?
      </Text>
      <ChipsRir valor={reserva} cambiar={setReserva} registro etiqueta="Practica el RIR" />
      <View style={s.respuesta} accessibilityLiveRegion="polite">
        <Aparicion key={reserva}>
          <Text style={s.ejemplo}>
            RIR {reserva === 5 ? "5+" : reserva} · {RESERVA[reserva]}
          </Text>
        </Aparicion>
      </View>
      <Text style={s.tenue}>Prueba los números. Este ejemplo no se guarda.</Text>
    </View>
  )
}

/** Cada pregunta se abre por separado para que la anterior no arrastre
 * el control que acaba de pulsarse al desaparecer. */
function TemaDeGuia({ titulo, texto }: { titulo: string; texto: string }): React.JSX.Element {
  const [abierto, mostrar] = useState(false)
  const s = useEstilos()
  return (
    <>
      <Pulsable
        style={s.tema}
        accessibilityState={{ expanded: abierto }}
        onPress={() => mostrar((v) => !v)}
      >
        <Text style={[s.fuerte, s.textos, abierto && s.seleccionado]}>{titulo}</Text>
        <FlechaDesplegable abierta={abierto} />
      </Pulsable>
      {abierto && (
        <Aparicion>
          <Text style={s.explicacion}>{texto}</Text>
        </Aparicion>
      )}
    </>
  )
}

export function Guia(): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View style={s.contenido}>
      <View style={s.grupo}>
        <Titulo>Repeticiones en reserva</Titulo>
        <Tarjeta>
          <PracticaRir />
        </Tarjeta>
      </View>
      <View style={s.grupo}>
        <Titulo>Molestias</Titulo>
        <Tarjeta>
          {SEMAFORO.map((fila, n) => (
            <Fila key={fila.titulo} primera={n === 0}>
              <View style={[s.punto, { backgroundColor: tema[fila.color] }]} />
              <View style={s.textos}>
                <Text style={s.fuerte}>{fila.titulo}</Text>
                <Text style={s.tenue}>{fila.texto}</Text>
              </View>
            </Fila>
          ))}
        </Tarjeta>
      </View>
      <View style={s.grupo}>
        <Titulo>Más</Titulo>
        <Tarjeta>
          {TEMAS_DE_LA_GUIA.map((seccion, n) => (
            <View key={seccion.titulo} style={n > 0 && s.separado}>
              <TemaDeGuia {...seccion} />
            </View>
          ))}
        </Tarjeta>
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenido: { gap: 28 },
    grupo: { gap: 14 },
    practica: { gap: 12, paddingVertical: 16 },
    respuesta: { minHeight: 40 },
    ejemplo: { color: tema.acento, fontFamily: tema.fuenteBoton, fontSize: 15, lineHeight: 20 },
    punto: { width: 8, height: 8, borderRadius: 2, marginTop: 7 },
    textos: { flex: 1, gap: 2 },
    fuerte: { color: tema.texto, fontFamily: tema.fuenteBoton, fontSize: 15 },
    tenue: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 14 },
    separado: { borderTopWidth: 1, borderTopColor: tema.borde },
    tema: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12 },
    seleccionado: { color: tema.acento },
    explicacion: {
      color: tema.textoSecundario,
      fontFamily: tema.fuenteTexto,
      fontSize: 14,
      lineHeight: 21,
      paddingBottom: 16,
    },
  }),
)
