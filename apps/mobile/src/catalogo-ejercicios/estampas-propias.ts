import type { ImageSourcePropType } from "react-native"
import { normalizar } from "../lib/busqueda"
import imgGatoVacaMini from "../../assets/tecnica/mini/gato-vaca.webp"
import imgGatoVaca from "../../assets/tecnica/grande/gato-vaca.webp"
import imgSentadillaConGomaYTalonesElevadosMini from "../../assets/tecnica/mini/sentadilla-con-goma-y-talones-elevados.webp"
import imgSentadillaConGomaYTalonesElevados from "../../assets/tecnica/grande/sentadilla-con-goma-y-talones-elevados.webp"
import imgPesoMuertoConGomaMini from "../../assets/tecnica/mini/peso-muerto-con-goma.webp"
import imgPesoMuertoConGoma from "../../assets/tecnica/grande/peso-muerto-con-goma.webp"
import imgFlexionesConRodillasApoyadasMini from "../../assets/tecnica/mini/flexiones-con-rodillas-apoyadas.webp"
import imgFlexionesConRodillasApoyadas from "../../assets/tecnica/grande/flexiones-con-rodillas-apoyadas.webp"
import imgPlanchaFrontalSobreAntebrazosMini from "../../assets/tecnica/mini/plancha-frontal-sobre-antebrazos.webp"
import imgPlanchaFrontalSobreAntebrazos from "../../assets/tecnica/grande/plancha-frontal-sobre-antebrazos.webp"
import imgMountainClimbersMini from "../../assets/tecnica/mini/mountain-climbers.webp"
import imgMountainClimbers from "../../assets/tecnica/grande/mountain-climbers.webp"
import imgPlanchaAltaMini from "../../assets/tecnica/mini/plancha-alta.webp"
import imgPlanchaAlta from "../../assets/tecnica/grande/plancha-alta.webp"
import imgZancadaEstaticaConPasoAtrasMini from "../../assets/tecnica/mini/zancada-estatica-con-paso-atras.webp"
import imgZancadaEstaticaConPasoAtras from "../../assets/tecnica/grande/zancada-estatica-con-paso-atras.webp"
import imgHipThrustConMinibandaEnSofaMini from "../../assets/tecnica/mini/hip-thrust-con-minibanda-en-sofa.webp"
import imgHipThrustConMinibandaEnSofa from "../../assets/tecnica/grande/hip-thrust-con-minibanda-en-sofa.webp"
import imgAbduccionDeCaderaEnCuadrupediaConBandaMini from "../../assets/tecnica/mini/abduccion-de-cadera-en-cuadrupedia-con-banda.webp"
import imgAbduccionDeCaderaEnCuadrupediaConBanda from "../../assets/tecnica/grande/abduccion-de-cadera-en-cuadrupedia-con-banda.webp"
import imgPlanchaDinamicaMini from "../../assets/tecnica/mini/plancha-dinamica.webp"
import imgPlanchaDinamica from "../../assets/tecnica/grande/plancha-dinamica.webp"
import imgElevacionesDePuntasParaTibialAnteriorMini from "../../assets/tecnica/mini/elevaciones-de-puntas-para-tibial-anterior.webp"
import imgElevacionesDePuntasParaTibialAnterior from "../../assets/tecnica/grande/elevaciones-de-puntas-para-tibial-anterior.webp"
import imgEversionDeTobilloConBandaMini from "../../assets/tecnica/mini/eversion-de-tobillo-con-banda.webp"
import imgEversionDeTobilloConBanda from "../../assets/tecnica/grande/eversion-de-tobillo-con-banda.webp"
import imgEquilibrioMonopodalAsistidoMini from "../../assets/tecnica/mini/equilibrio-monopodal-asistido.webp"
import imgEquilibrioMonopodalAsistido from "../../assets/tecnica/grande/equilibrio-monopodal-asistido.webp"
import imgSentadillaAsistidaACajonAltoMini from "../../assets/tecnica/mini/sentadilla-asistida-a-cajon-alto.webp"
import imgSentadillaAsistidaACajonAlto from "../../assets/tecnica/grande/sentadilla-asistida-a-cajon-alto.webp"
import imgExtensionDeCuadricepsUnilateralEnMaquinaMini from "../../assets/tecnica/mini/extension-de-cuadriceps-unilateral-en-maquina.webp"
import imgExtensionDeCuadricepsUnilateralEnMaquina from "../../assets/tecnica/grande/extension-de-cuadriceps-unilateral-en-maquina.webp"

// Con la actualización de Android también llegan las nuevas imágenes sin tener que instalar otro APK.
const recursos = new Map<string, readonly [ImageSourcePropType, ImageSourcePropType]>([
  [normalizar("Gato-vaca"), [imgGatoVacaMini, imgGatoVaca]],
  [
    normalizar("Sentadilla con goma y talones elevados"),
    [imgSentadillaConGomaYTalonesElevadosMini, imgSentadillaConGomaYTalonesElevados],
  ],
  [normalizar("Peso muerto con goma"), [imgPesoMuertoConGomaMini, imgPesoMuertoConGoma]],
  [
    normalizar("Flexiones con rodillas apoyadas"),
    [imgFlexionesConRodillasApoyadasMini, imgFlexionesConRodillasApoyadas],
  ],
  [
    normalizar("Plancha frontal sobre antebrazos"),
    [imgPlanchaFrontalSobreAntebrazosMini, imgPlanchaFrontalSobreAntebrazos],
  ],
  [normalizar("Mountain climbers"), [imgMountainClimbersMini, imgMountainClimbers]],
  [normalizar("Plancha alta"), [imgPlanchaAltaMini, imgPlanchaAlta]],
  [
    normalizar("Zancada estática con paso atrás"),
    [imgZancadaEstaticaConPasoAtrasMini, imgZancadaEstaticaConPasoAtras],
  ],
  [
    normalizar("Hip thrust con minibanda en sofá"),
    [imgHipThrustConMinibandaEnSofaMini, imgHipThrustConMinibandaEnSofa],
  ],
  [
    normalizar("Abducción de cadera en cuadrupedia con banda"),
    [imgAbduccionDeCaderaEnCuadrupediaConBandaMini, imgAbduccionDeCaderaEnCuadrupediaConBanda],
  ],
  [normalizar("Plancha dinámica"), [imgPlanchaDinamicaMini, imgPlanchaDinamica]],
  [
    normalizar("Elevaciones de puntas para tibial anterior"),
    [imgElevacionesDePuntasParaTibialAnteriorMini, imgElevacionesDePuntasParaTibialAnterior],
  ],
  [
    normalizar("Eversión de tobillo con banda"),
    [imgEversionDeTobilloConBandaMini, imgEversionDeTobilloConBanda],
  ],
  [
    normalizar("Equilibrio monopodal asistido"),
    [imgEquilibrioMonopodalAsistidoMini, imgEquilibrioMonopodalAsistido],
  ],
  [
    normalizar("Sentadilla asistida a cajón alto"),
    [imgSentadillaAsistidaACajonAltoMini, imgSentadillaAsistidaACajonAlto],
  ],
  [
    normalizar("Extensión de cuádriceps unilateral en máquina"),
    [imgExtensionDeCuadricepsUnilateralEnMaquinaMini, imgExtensionDeCuadricepsUnilateralEnMaquina],
  ],
])

export function estampaPropia(nombre: string, mini: boolean): ImageSourcePropType | undefined {
  return recursos.get(normalizar(nombre.trim()))?.[mini ? 0 : 1]
}
