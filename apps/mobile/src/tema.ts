import { createContext, useContext } from "react"
import type { TextStyle } from "react-native"

const fuentes = {
  fuenteTitulo: "Inter700",
  fuenteTexto: "Inter400",
  fuenteSemi: "Inter600",
  fuenteBoton: "Inter700",
  fuentePortada: "Anton",
  fuenteDeporte: "ArchivoCondensedBlack",
}

// Muestras del fotograma original assets/video/logo-carga.png y del logotipo.
export const marca = {
  sombra: "#BC8E29",
  oro: "#D3AE50",
  luz: "#F0D27D",
  reflejo: "#FDE9BB",
  marfil: "#F1ECE0",
}

// Oro de lectura y oro de relleno tienen funciones distintas sobre marfil.
export const tema = {
  ...fuentes,
  fondo: "#08090A",
  superficie: "#161719",
  superficieAlta: "#242529",
  hundido: "#101113",
  suave: "#1B1C1F",
  borde: "#303135",
  bordeFuerte: "#797B82",
  bordeDestacado: "#786033",
  acento: marca.luz,
  boton: marca.luz,
  acentoSuave: "#2E271A",
  acentoClaro: marca.reflejo,
  sobreAcento: "#100E07",
  aviso: "#FFC075",
  naranja: "#FF9960",
  cabecera: "#101113",
  campoOscuro: "#1B1C1F",
  sobreOscuro: "#FAFAF9",
  tenueSobreOscuro: "#B7B7B9",
  bordeOscuro: "#524735",
  texto: "#FAFAF9",
  textoSecundario: "#DADADD",
  textoTenue: "#AFB0B6",
  marcador: "#A3A5AD",
  exito: "#68D7A2",
  exitoSuave: "#142D24",
  exitoFila: "#11271F",
  exitoBorde: "#377456",
  sobreExito: "#082B1A",
  error: "#FF938B",
  avisoBorde: "#85633A",
  errorSuave: "#341F21",
  errorBorde: "#A35452",
  anilloFoco: marca.luz,
  scrim: "rgba(0,0,0,.72)",
  barraAjuste: "#1A1B1E",
  esqueletoBase: "#1A1B1E",
  esqueletoBrillo: "#2B2C30",
}

export const marfil: typeof tema = {
  ...fuentes,
  fondo: "#F7F6F1",
  superficie: "#FFFFFF",
  superficieAlta: "#EEECE5",
  hundido: "#E9E7DF",
  suave: "#F4F3EF",
  borde: "#DEDDD6",
  bordeFuerte: "#85847F",
  bordeDestacado: "#BB9B50",
  acento: "#735214",
  boton: marca.luz,
  acentoSuave: "#F8EDCE",
  acentoClaro: "#FFF3D2",
  sobreAcento: "#100E07",
  aviso: "#8C480A",
  naranja: "#AD4613",
  cabecera: "#FFFEFA",
  campoOscuro: "#F4F3EF",
  sobreOscuro: "#191A1C",
  tenueSobreOscuro: "#606168",
  bordeOscuro: "#CCBA98",
  texto: "#161719",
  textoSecundario: "#414248",
  textoTenue: "#595B62",
  marcador: "#62636A",
  exito: "#116A48",
  exitoSuave: "#E1F4EA",
  exitoFila: "#EAF7F0",
  exitoBorde: "#63A887",
  sobreExito: "#FFFFFF",
  error: "#AB2F32",
  avisoBorde: "#B68743",
  errorSuave: "#FFE9E6",
  errorBorde: "#C86664",
  anilloFoco: "#735214",
  scrim: "rgba(18,18,21,.48)",
  barraAjuste: "#FFFFFF",
  esqueletoBase: "#E9E8E1",
  esqueletoBrillo: "#F6F5F1",
}

export const espacio = { 2: 2, 4: 4, 8: 8, 12: 12, 16: 16, 20: 20, 24: 24, 28: 28, 32: 32 } as const

export const radio = {
  celda: 10,
  campo: 12,
  tarjetaInterna: 14,
  tarjeta: 20,
  hoja: 28,
  pastilla: 999,
} as const

export const alto = {
  tactil: 44,
  celda: 44,
  filaSerie: 52,
  campo: 52,
  botonPrincipal: 52,
  botonSecundario: 48,
  barraSuperior: 56,
  barraPestanas: 68,
} as const

/**
 * Hasta dónde crece un texto con la letra grande del sistema. Solo lo llevan los titulares,
 * que ya parten de 34 px o más, y las pestañas, que tienen icono y no pueden ensancharse.
 * El texto de lectura no tiene tope.
 */
export const topeDeLetra = { pestana: 1.2, titular: 1.3 } as const

function definirTema(tema: typeof marfil, claro: boolean) {
  const titulo = { fontFamily: tema.fuenteTitulo, letterSpacing: -0.65 }
  const deporte = { fontFamily: tema.fuenteDeporte, textTransform: "uppercase" } as const
  const tipo = {
    hero: { ...deporte, fontSize: 52, lineHeight: 56, color: tema.acento },
    heroCompacto: { ...deporte, fontSize: 44, lineHeight: 48, color: tema.acento },
    heroGrande: { ...deporte, fontSize: 64, lineHeight: 68, color: tema.acento },
    tituloPantalla: { ...deporte, fontSize: 36, lineHeight: 38, letterSpacing: -0.75 },
    seccion: { ...titulo, fontSize: 21, lineHeight: 26, letterSpacing: -0.8 },
    titulo: { ...titulo, fontSize: 20, lineHeight: 24 },
    cuerpo: { fontFamily: tema.fuenteTexto, fontSize: 15, lineHeight: 21 },
    fila: { fontFamily: tema.fuenteBoton, fontSize: 17, lineHeight: 22 },
    secundario: {
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 18,
      color: tema.textoTenue,
    },
    micro: {
      fontFamily: tema.fuenteSemi,
      fontSize: 11,
      letterSpacing: 1.2,
      textTransform: "uppercase",
    },
    cifras: { fontVariant: ["tabular-nums"] },
    reloj: {
      ...deporte,
      fontVariant: ["tabular-nums"],
      fontSize: 28,
      lineHeight: 32,
      minWidth: 76,
    },
  } satisfies Record<string, TextStyle>

  return {
    tema,
    tipo,
    claro,
    fondoDeMarca: { backgroundColor: tema.fondo },
    fondoDeAcceso: { backgroundColor: tema.fondo },
    degradadoOro: { backgroundColor: tema.boton },
    degradadoExito: { backgroundColor: tema.exito },
    degradadoSesion: { backgroundColor: tema.naranja },
  }
}

export const oscuro = definirTema(tema, false)
export const tipo = oscuro.tipo
export const claro = definirTema(marfil, true)
export const ContextoTema = createContext(oscuro)
export function useTema(): typeof oscuro {
  return useContext(ContextoTema)
}

// Una hoja por paleta, creada al primer uso. Cambiar de modo conserva el árbol
// de navegación, el foco y el estado de cada formulario.
export function crearEstilos<T>(crear: (valores: typeof oscuro) => T) {
  const cache = new Map<typeof oscuro, T>()
  return function useEstilosDelTema(): T {
    const valores = useTema()
    if (!cache.has(valores)) cache.set(valores, crear(valores))
    return cache.get(valores)!
  }
}
