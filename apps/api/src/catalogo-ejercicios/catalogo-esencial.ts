/**
 * La selección que se ve al buscar. El resto de la biblioteca queda retirado, no borrado:
 * sigue en los planes que ya lo usan y el entrenador lo repone desde Ejercicios → Retirados.
 *
 * Criterio: los movimientos de un gimnasio normal, uno por material cuando cambia de verdad
 * el ejercicio. Fuera variantes numeradas, duplicados «hombre/mujer», posturas de circo y
 * versiones sobre fitball o bosu.
 * La elevación de piernas colgado se conserva con el nombre que especifica
 * piernas rectas. El curl tumbado con mancuerna queda fuera hasta que se
 * corrijan las instrucciones sobre la posición de la carga.
 */
const POR_GRUPO = {
  pecho: `
    Press de banca con barra
    Press de banca con mancuernas
    Press de banca en multipower
    Press de banca con banda elástica
    Press de banca inclinado con barra
    Press inclinado con mancuernas
    Press de banca inclinado en multipower
    Press de banca declinado con barra
    Press de banca declinado con mancuernas
    Press de pecho en máquina
    Press inclinado en máquina
    Press de pecho declinado en máquina
    Press de pecho sentado en polea
    Aperturas con mancuernas
    Aperturas inclinadas con mancuernas
    Aperturas en máquina contractora
    Aperturas en polea
    Aperturas bajas en polea
    Cruces para pectoral superior en polea
    Pullover con mancuerna
    Press Svend
    Fondos de pecho
    Flexiones
    Flexiones inclinadas
    Flexiones declinadas
    Flexiones en pared
    Flexiones en suspensión
    Flexiones con palmada
    Flexiones con toque de hombro`,
  espalda: `
    Dominadas
    Dominadas supinas
    Dominadas con agarre ancho
    Dominadas con agarre neutro
    Dominadas con lastre
    Dominadas asistidas en máquina
    Dominadas asistidas con banda elástica
    Dominadas escapulares
    Muscle-up
    Jalón al pecho en polea con barra
    Jalón al pecho en polea con agarre en V
    Jalón al pecho neutro de anchura media
    Jalón al pecho en máquina
    Jalón con agarre supino en polea
    Jalón a un brazo en polea
    Jalón con brazos rectos en polea
    Jalón con brazos rectos en polea con cuerda
    Pullover en polea
    Pullover en máquina
    Remo inclinado con barra
    Remo inclinado con agarre supino con barra
    Remo Pendlay con barra
    Remo inclinado con mancuernas
    Remo inclinado a un brazo con mancuerna
    Remo en banco inclinado con mancuernas
    Remo inclinado en multipower
    Remo en T
    Remo en barra T en máquina
    Remo sentado en polea
    Remo sentado con agarre ancho en polea
    Remo unilateral en polea
    Remo sentado en máquina
    Remo unilateral en máquina
    Remo alto en máquina
    Remo a un brazo con kettlebell
    Remo con banda
    Remo invertido
    Remo en suspensión
    Remo en ergómetro
    Encogimientos de hombros con barra
    Encogimientos de hombros con mancuernas
    Encogimientos de hombros en máquina
    Elevación en Y en banco inclinado con mancuernas
    Hiperextensiones
    Extensión de espalda en máquina
    Band pull-apart
    Flexiones escapulares en cuadrupedia
    Flexiones escapulares en plancha
    Flexión y extensión torácica en banco
    Extensión torácica sobre foam roller
    Rotaciones torácicas en cuadrupedia
    Perro boca arriba`,
  hombros: `
    Press militar de pie con barra
    Press de hombros sentado con barra
    Press de hombros con mancuernas
    Press de hombros sentado con mancuernas
    Press de hombros a un brazo con mancuerna
    Press Arnold con mancuernas
    Push press con mancuernas
    Press de hombros en máquina
    Press de hombros sentado en máquina
    Press militar sentado en multipower
    Press de hombros con kettlebell
    Press de hombros con banda elástica
    Elevaciones laterales con mancuernas
    Elevaciones laterales sentado con mancuernas
    Elevaciones laterales en polea
    Elevación lateral unilateral en polea
    Elevación lateral cruzada en polea
    Elevación lateral en máquina
    Elevación frontal con mancuerna
    Elevación frontal con mancuernas
    Elevación frontal con barra
    Elevación frontal con disco
    Elevación frontal en polea
    Pájaros con mancuernas
    Pájaros en máquina contractora
    Pájaros en polea
    Pájaros en cruce de poleas
    Elevaciones laterales posteriores en banco inclinado con mancuernas
    Face pull en polea
    Face pull con rotación externa
    Remo al mentón con barra
    Remo al mentón con mancuernas
    Remo al mentón en polea
    Rotación externa con goma
    Rotación externa de hombro de pie en polea
    Rotación interna de hombro sentado en polea
    Pasadas con goma
    Círculos de brazos
    Thruster con barra
    Thruster con kettlebells
    Arrancada a un brazo con kettlebell
    Ondas con cuerda
    Cuerdas de batalla`,
  triceps: `
    Extensión de tríceps en polea
    Extensión de tríceps en polea con cuerda
    Extensión de tríceps en polea con agarre en V
    Extensión de tríceps en polea con agarre inverso
    Extensión de tríceps a un brazo en polea
    Extensión de tríceps unilateral con cuerda
    Extensión de tríceps sobre la cabeza con cuerda
    Extensión de tríceps sobre la cabeza unilateral en polea
    Extensión de tríceps sobre la cabeza con mancuerna bilateral
    Extensión de tríceps sobre la cabeza con mancuerna unilateral
    Extensión de tríceps tumbado con mancuernas
    Extensión de tríceps en máquina
    Press francés tumbado con barra
    Press francés de pie con barra Z
    Press de banca con agarre cerrado con barra
    Press cerrado en multipower
    Patada de tríceps con mancuerna
    Patada de tríceps en polea
    Fondos de tríceps
    Fondos de tríceps con lastre
    Fondos de tríceps en banco
    Fondos asistidos en máquina
    Fondos sentado en máquina
    Flexiones con agarre cerrado
    Flexiones diamante
    Empujes de tríceps con goma`,
  biceps: `
    Curl con barra
    Curl con barra Z
    Curl de bíceps con mancuernas
    Curl de bíceps alterno con mancuernas
    Curl inclinado con mancuernas
    Curl concentrado con mancuerna
    Curl boca abajo en banco inclinado con mancuernas
    Curl araña con barra Z
    Curl Zottman con mancuernas
    Curl martillo con mancuernas
    Curl martillo cruzado con mancuernas
    Curl martillo en polea
    Curl martillo en polea con cuerda
    Curl predicador con barra
    Curl predicador con mancuerna
    Curl predicador en máquina
    Curl predicador en polea
    Curl de bíceps en máquina
    Curl en polea
    Curl en polea alta
    Curl a un brazo en polea
    Curl inverso con barra
    Curl inverso en polea
    Curl de bíceps con goma
    Drag curl con barra`,
  antebrazos: `
    Curl de muñeca con barra
    Curl de muñeca inverso con barra
    Curl de muñeca sobre banco con mancuernas
    Curl de muñeca inverso con mancuernas
    Curl de muñeca de pie por detrás con barra
    Curl de muñeca en polea
    Enrollador de muñeca con lastre
    Farmer carry
    Círculos de muñeca`,
  gluteos: `
    Hip thrust con barra
    Puente de glúteos con barra
    Puente de glúteos bajo en el suelo
    Puente de glúteos con marcha
    Puente a una pierna con la otra extendida
    Patada de glúteo en polea
    Extensión de cadera de pie en polea
    Pull through en polea con cuerda
    Hiperextensión inversa en máquina
    Abducción de cadera en máquina
    Abducción de cadera en puente lateral
    Abducción lateral de cadera
    Caminata lateral con minibanda
    Monster walk con minibanda
    Peso muerto con barra
    Peso muerto sumo con barra
    Peso muerto con barra hexagonal
    Peso muerto con mancuernas
    Peso muerto en multipower
    Peso muerto rumano con mancuernas
    Peso muerto a una pierna con mancuerna
    Rack pull con barra
    Swing con kettlebell
    Sentadilla con barra baja
    Sentadilla con mancuernas
    Sentadilla al banco con mancuernas
    Sentadilla en multipower
    Sentadilla con banda elástica
    Sentadilla goblet con kettlebell
    Sentadilla de reverencia
    Sentadilla a una pierna
    Sentadilla con salto
    Sentadilla isométrica en pared con marcha
    Prensa de piernas a 45°
    Prensa de piernas a 45° a una pierna
    Prensa de piernas a 45° con pies separados
    Zancadas con barra
    Zancadas con mancuernas
    Zancadas atrás con mancuernas
    Zancadas caminando
    Zancada con salto
    Step-up con mancuernas
    Step-up con barra
    Rotaciones de cadera 90/90 dinámicas
    Balanceo frontal de pierna
    Balanceo lateral de pierna
    Abrazo de rodillas al pecho`,
  isquiotibiales: `
    Peso muerto rumano con barra
    Peso muerto con piernas rectas con barra
    Peso muerto con piernas rígidas en máquina
    Bisagra de cadera con mancuernas
    Buenos días con barra
    Curl femoral tumbado en máquina
    Curl femoral sentado en máquina
    Curl femoral de rodillas en máquina
    Curl femoral inverso autoasistido en el suelo
    Glute-ham raise
    Cargada de potencia con barra`,
  cuadriceps: `
    Sentadilla trasera con barra
    Sentadilla frontal con barra
    Sentadilla al banco con barra
    Sentadilla sobre la cabeza con barra
    Sentadilla hack en máquina
    Sentadilla goblet con mancuerna
    Sentadilla búlgara con mancuernas
    Sentadilla búlgara con barra
    Sentadilla dividida
    Sentadilla dividida a una pierna en multipower
    Sentadilla dividida en suspensión
    Sentadilla sissy
    Sentadilla con salto y mancuernas
    Sentadilla profunda asistida con desplazamiento
    Prensa de piernas
    Extensión de cuádriceps en máquina
    Extensión de cuádriceps con banda elástica
    Zancadas atrás con barra
    Subidas al cajón con peso
    Marcha con barra
    Marcha con kettlebell
    Levantamiento de kettlebell
    Cargada y press con barra
    Paseo del granjero con mancuernas
    Bicicleta estática
    Sprint en bicicleta de aire
    Caminar en cinta
    Correr en cinta
    Elíptica en intervalos
    Escaladora`,
  gemelos: `
    Elevación de gemelos de pie
    Elevación de gemelos sentado
    Elevación de gemelos en prensa
    Elevación de talones de pie en máquina
    Elevación de talones de pie en multipower
    Elevación de talones de pie con barra
    Elevación de talones de pie con mancuernas
    Elevación de talones de pie en un escalón
    Elevación de talones a una pierna en el suelo
    Elevación de talones tipo burro en máquina
    Elevación de puntas en multipower
    Movilidad de tobillo hacia la pared
    Círculos de tobillo`,
  abdomen: `
    Plancha RKC
    Plancha frontal con lastre
    Plancha frontal con giro
    Plancha lateral estática
    Plancha lateral con bajada y subida de cadera
    Toques de hombro
    Dead bug
    Curl-up abdominal
    Basculación pélvica
    Pallof press en polea
    Pallof press con banda
    Rueda abdominal
    Rollout abdominal con barra
    Crunch en el suelo
    Crunch en máquina
    Crunch de rodillas en polea
    Crunch declinado
    Crunch inverso
    Crunch con lastre
    Crunch sobre fitball
    Bicycle crunch
    Sit-ups con peso
    Sentada en V en el suelo
    L-sit en el suelo
    Elevación de piernas desde el suelo
    Elevación de piernas rectas colgado
    Elevación de rodillas colgado asistida
    Elevación vertical de piernas en paralelas
    Encogimientos de rodillas sentado en banco
    Encogimiento de rodillas sobre fitball (pull-in)
    Tijeras
    Toques de talón alternos
    Mountain climber cruzado
    Inchworm
    Giro ruso
    Giro ruso con lastre
    Giro en polea
    Levantamiento diagonal de pie en polea
    Inclinación lateral en polea
    Flexión lateral de tronco con mancuerna
    Slam por encima de la cabeza con balón medicinal`,
  estiramientos: `
    El mejor estiramiento del mundo
    Estiramiento de pectoral en apoyo
    Estiramiento de dorsal con apoyo
    Estiramiento de dorsales de rodillas
    Estiramiento de la parte alta de la espalda
    Estiramiento de espalda con rodillo de espuma
    Estiramiento de columna
    Estiramiento lumbar sentado
    Estiramiento lateral de pie
    Estiramiento de tríceps sobre la cabeza
    Estiramiento de deltoides posterior cruzado
    Estiramiento de cuádriceps de pie
    Estiramiento de isquiotibiales con talón apoyado
    Estiramiento de glúteos tumbado
    Estiramiento del piriforme sentado
    Estiramiento del corredor
    Estiramiento de rana con balanceo
    Estiramiento de gemelos en pared`,
}

export const CATALOGO_ESENCIAL: readonly string[] = Object.values(POR_GRUPO).flatMap((lista) =>
  lista
    .split("\n")
    .map((nombre) => nombre.trim())
    .filter(Boolean),
)
