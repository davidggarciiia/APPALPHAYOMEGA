import type { EjercicioEnRutina, SesionEnRutina } from "@alpha-omega/shared"
import { modoDeRir } from "../../entrenamiento/sesion/campos-serie"
import { filaDeEjercicio, seccionesDeSesion, type RutinaPdf, type Tecnica } from "./modelo"
import {
  ALTO,
  CAJA,
  FIN,
  LIMITE,
  MARGEN,
  Pagina,
  borde,
  bronce,
  lineas,
  numero,
  oro,
  type Recursos,
} from "./pagina"

type Abrir = (
  continuacion: boolean,
  alto?: number,
  ejercicios?: string[],
) => Promise<{ p: Pagina; y: number }>

export function comoHacerlo(ficha: Tecnica): string[] {
  const { pasos } = ficha
  // La figura interactiva del catálogo no se incluye en el PDF.
  const instrucciones = ficha.instrucciones
    .replace(/(^|[.!?])\s*La figura (?:lo |la )?(?:enseña|muestra) [^.]*\./g, "$1")
    .trim()
  const plano = (texto: string): string => texto.trim().replace(/\s+/g, " ")
  return [
    ...(plano(instrucciones) === plano(pasos.join(" ")) ? [] : [instrucciones]),
    ...pasos.map((v, i) => `${i + 1}. ${v}`),
    ...ficha.consejos.map((c) => c.titulo + " · " + c.texto),
  ]
}

function grupo(
  e: EjercicioEnRutina,
  sesion: SesionEnRutina,
  ficha: Tecnica,
  nombre: string,
): string {
  if (e.seccion === "calentamiento") return "Calentamiento"
  if (e.seccion === "final")
    return /estiramiento/i.test(nombre) ? "Estiramientos" : "Vuelta a la calma"
  if (e.seccion === "circuito") return sesion.circuito?.nombre || "Circuito"
  if (ficha.grupoPrincipal === "abdomen") return "Core"
  if (!e.compuesto && sesion.ejercicios.some((v) => v.compuesto)) return "Accesorios"
  return "Parte principal"
}

// En cada sesión hay como máximo 40 ejercicios. Comparar los cortes posibles
// permite repartir las fichas y evitar una última página casi vacía.
type Tramo = { inicio: number; cantidad: number; alto: number }
export function distribuir(alturas: number[], limite: number): Tramo[] {
  const cortes: Tramo[] = []
  const coste: number[] = []
  coste[alturas.length] = 0
  for (let i = alturas.length - 1; i >= 0; i--) {
    coste[i] = Infinity
    let alto = 0
    for (let j = i; j < alturas.length; j++) {
      alto += alturas[j]!
      if (j > i && alto > limite) break
      const espacio = Math.max(0, limite - alto)
      const valor = limite ** 2 + espacio ** 2 + coste[j + 1]!
      if (valor < coste[i]!) {
        cortes[i] = { inicio: i, cantidad: j - i + 1, alto }
        coste[i] = valor
      }
    }
  }
  const paginas: Tramo[] = []
  for (let i = 0; i < alturas.length;) {
    const tramo = cortes[i]!
    paginas.push(tramo)
    i += tramo.cantidad
  }
  return paginas
}

/** Las fichas complementan la pauta. El orden siempre es el del entrenamiento. */
export async function tecnicaDeSesion(
  datos: RutinaPdf,
  sesion: SesionEnRutina,
  f: Recursos,
  abrir: Abrir,
): Promise<Pagina | null> {
  const x = MARGEN + 187
  const ancho = FIN - x
  const ejercicios = seccionesDeSesion(sesion).flatMap((s) => s.ejercicios)
  const fichas = ejercicios.flatMap((e, i) => {
    const ficha = datos.fichas?.[e.ejercicioId]
    if (!ficha) return []
    const [nombre, pauta] = filaDeEjercicio(e, datos.nombres, sesion.circuito?.vueltas).celdas
    const categoria = grupo(e, sesion, ficha, nombre!)
    const como = comoHacerlo(ficha).flatMap((v) => lineas(v, f.texto, 10.5, ancho))
    const evita = lineas(ficha.evita ?? "", f.texto, 10.5, ancho - 62)
    return [
      {
        orden: numero(i + 1),
        categoria: lineas(categoria.toUpperCase(), f.fuerte, 8.5, 120),
        nombre: lineas(nombre!, f.fuerte, 15, 170),
        pauta: lineas(pauta!, f.titulo, 16, 149),
        como,
        evita,
      },
    ]
  })
  if (!fichas.length) return null
  const alturas = fichas.map(({ categoria, nombre, pauta, como, evita }) => {
    const izq =
      Math.max(40, 10 * categoria.length + 10) + 18 * nombre.length + 17 * pauta.length + 32
    const der = 24 + 14 * como.length + (evita.length ? 18 + 14 * evita.length : 0)
    return Math.max(izq, der) + 19
  })
  const hueco = LIMITE - 182
  const paginas = distribuir(alturas, hueco)
  let primera: Pagina | null = null
  for (const pagina of paginas) {
    // Cuando el texto es breve la fotografía gana espacio en lugar de dejar un hueco al pie.
    const extra = Math.max(0, hueco - pagina.alto)
    const tramo = fichas.slice(pagina.inicio, pagina.inicio + pagina.cantidad)
    const actividad = tramo.map((ficha) => ficha.nombre.join(" "))
    let { p, y } = await abrir(primera !== null, Math.min(290, 166 + extra * 0.73), actividad)
    primera ??= p
    const aire = Math.min(42, (extra * 0.22) / pagina.cantidad)
    for (const ficha of tramo) {
      const { como, evita, nombre, categoria, pauta } = ficha
      const altoOrden = Math.max(40, 10 * categoria.length + 10)
      const altoIzq = altoOrden + 18 * nombre.length + 17 * pauta.length + 32

      let paso = 0,
        aviso = 0
      do {
        if (paso || aviso) ({ p, y } = await abrir(true, undefined, [ficha.nombre.join(" ")]))
        const arriba = y
        p.texto(ficha.orden, MARGEN, y + 31, f.titulo, 35, bronce)
        categoria.forEach((v, j) =>
          p.texto(
            v,
            MARGEN + 49,
            y + 23 + (j - (categoria.length - 1) / 2) * 10,
            f.fuerte,
            8.5,
            bronce,
          ),
        )
        const base = y + altoOrden
        nombre.forEach((v, j) => p.texto(v, MARGEN, base + 14 + j * 18, f.fuerte, 15))
        const top = base + 18 * nombre.length + 9
        const anchoPauta = Math.max(...pauta.map((v) => f.titulo.widthOfTextAtSize(v, 16))) + 20
        p.rect(MARGEN, top, anchoPauta, 10 + 17 * pauta.length, oro)
        pauta.forEach((v, j) => p.texto(v, MARGEN + 10, top + 19 + 17 * j, f.titulo, 16))
        if (paso < como.length) {
          p.texto("CÓMO HACERLO", x, y + 18, f.fuerte, 9.5, bronce)
          y += 24
          while (paso < como.length && y + 14 <= LIMITE) {
            p.texto(como[paso++]!, x, y + 12, f.texto, 10.5)
            y += 14
          }
        }
        if (paso === como.length && aviso < evita.length && y + 32 <= LIMITE) {
          y += 8
          const n = Math.min(evita.length - aviso, Math.floor((LIMITE - y - 10) / 14))
          p.rect(x, y, ancho, 10 + n * 14, oro, 0.21)
          p.rect(x, y, 3, 10 + n * 14, oro)
          p.texto("EVITA", x + 12, y + 16, f.fuerte, 9.5, bronce)
          for (let i = 0; i < n; i++)
            p.texto(evita[aviso++]!, x + 54, y + 16 + 14 * i, f.texto, 10.5)
          y += 10 + 14 * n
        }
        y = Math.max(y, arriba + altoIzq) + 10
        if (y < LIMITE) p.rect(MARGEN, y, CAJA, 0.65, borde)
        y += 9 + aire
      } while (paso < como.length || aviso < evita.length)
    }
  }
  return primera
}

export function enlaceTecnica(origen: Pagina, destino: Pagina, f: Recursos): void {
  origen.texto(
    "VER TÉCNICA    /    " + numero(destino.numero),
    MARGEN + 186,
    ALTO - 26,
    f.fuerte,
    8.5,
    bronce,
  )
  origen.enlace(destino, MARGEN + 175, ALTO - 47, 111, 40)
}

export async function esfuerzoYRegistro(
  datos: RutinaPdf,
  f: Recursos,
  abrir: Abrir,
): Promise<Pagina | null> {
  const ejercicios = datos.patron.sesiones.flatMap((s) => s.ejercicios)
  const conRir = ejercicios.some((e) => e.rir || modoDeRir(e) !== "desactivado")
  const calibrar = ejercicios.some((e) => e.calibrar)
  const subida = ejercicios.some((e) => e.subidaKg)
  const rango = ejercicios.some((e) =>
    e.series.some(
      (s) =>
        s.tipoMedicion === "repeticiones" && (s.repeticionesMax ?? s.repeticiones) > s.repeticiones,
    ),
  )
  if (!datos.plan && !conRir && !calibrar && !subida && !rango) return null
  const pagina = await abrir(false)
  const { p } = pagina
  let y = pagina.y
  const titulo = (texto: string): void => {
    p.texto(texto, MARGEN, y + 25, f.titulo, 19)
    p.rect(MARGEN, y + 36, CAJA, 1, oro)
    y += 43
  }
  const parrafo = (texto: string): void => {
    const t = lineas(texto, f.texto, 11.5, CAJA)
    t.forEach((v, i) => p.texto(v, MARGEN, y + 12 + i * 16, f.texto, 11.5))
    y += t.length * 16 + 8
  }
  const escala = (max: number, inicio: string, fin: string): void => {
    const paso = CAJA / (max + 1)
    for (let i = 0; i <= max; i++) {
      p.rect(MARGEN + paso * i, y + 3, paso - 2, 30, oro, 0.18 + (0.82 * i) / max)
      const n = max === 5 && i === 5 ? "5+" : String(i)
      p.texto(
        n,
        MARGEN + paso * (i + 0.5) - f.fuerte.widthOfTextAtSize(n, 12) / 2,
        y + 22,
        f.fuerte,
        12,
      )
    }
    p.texto(inicio, MARGEN, y + 48, f.fuerte, 9, bronce)
    p.texto(fin, FIN, y + 48, f.fuerte, 9, bronce, true)
    y += 62
  }
  if (conRir) {
    titulo("RIR  /  REPETICIONES EN RESERVA")
    parrafo(
      "Si al acabar la serie te quedaban dos repeticiones más con buena técnica, anota un 2. En «RIR final» apunta un único valor al terminar el ejercicio.",
    )
    escala(5, "Sin repeticiones en reserva", "Cinco o más en reserva")
  }
  titulo("RPE  /  ESFUERZO DE LA SESIÓN")
  parrafo(
    "Al cerrar la sesión en la app, indica cuánto te ha costado en conjunto y con cuánta energía terminas.",
  )
  escala(10, "Sin esfuerzo", "Esfuerzo máximo")
  if (calibrar || subida || rango) {
    titulo("PROGRESIÓN")
    if (calibrar)
      parrafo(
        "En los ejercicios marcados con «Calibrar», registra la carga que te permite cumplir la pauta con buena técnica.",
      )
    if (rango)
      parrafo(
        "Si tienes un rango de repeticiones, anota las que completas en cada serie para saber cuándo alcanzas el límite superior en todas ellas.",
      )
    if (subida)
      parrafo("«Subida» indica cuántos kilos añadir cuando corresponda aumentar la carga.")
  }
  titulo("REGISTRO Y COMUNICACIÓN")
  parrafo(
    "Registra el trabajo real de cada serie. Si cambias de ejercicio o te cuesta mantener la técnica, deja una nota para tu entrenador.",
  )
  parrafo(
    "Si notas una molestia, abre «Más opciones» en el registro guiado. Indica dónde la notas, cuándo apareció y con qué intensidad.",
  )
  return p
}
