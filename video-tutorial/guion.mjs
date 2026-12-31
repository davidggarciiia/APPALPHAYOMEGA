/**
 * Guion narrado. Una línea = una escena.
 *   [marca]   pone nombre al instante de la palabra que sigue; las escenas se mueven con esas marcas.
 *   {A|B}     el subtítulo enseña A y la voz lee B (siglas, marcas, direcciones).
 * Tras cambiar algo: node voz.mjs   (solo regenera las líneas que cambian).
 */
export const CAPITULOS = [
  { id: "inicio", n: "", titulo: "" },
  { id: "instalar", n: "1", titulo: "Instálala" },
  { id: "cliente", n: "2", titulo: "Tu cliente" },
  { id: "entrenador", n: "3", titulo: "Tú, el entrenador" },
  { id: "nutricion", n: "4", titulo: "Tu nutricionista" },
  { id: "leads", n: "5", titulo: "Clientes nuevos" },
  { id: "ia", n: "6", titulo: "Conecta tu IA" },
  { id: "cierre", n: "", titulo: "" },
]

export const GUION = [
  // --- Apertura
  { id: "abre", cap: "inicio", texto: "Esto es {Alpha & Omega|Alfa y Omega}, [tu]tu app. En unos minutos vas a verla entera: lo que ve tu [cliente]cliente, lo que ves [ves]tú, y lo que ve tu [nutri]nutricionista." },

  // --- 1 Instalar
  { id: "qr", cap: "instalar", texto: "Primero, instálala. [qr]Apunta con la cámara a este código. O entra en [web]{alphayomega.expo.app/descargar|alfa y omega, punto expo, punto app, barra descargar}." },
  { id: "android", cap: "instalar", texto: "En Android, [uno]descargas el archivo, [dos]das permiso una sola vez, y [tres]tocas instalar." },
  { id: "iphone", cap: "instalar", texto: "En iPhone va desde Safari: [uno]tocas compartir, y [dos]añadir a pantalla de inicio. El icono [tres]se queda junto a tus otras apps." },

  // --- 2 El cliente
  { id: "hoy", cap: "cliente", texto: "Esto es lo que ve Lucía, tu clienta. Abre la app y [toca]ya sabe qué le toca hoy: pierna y glúteo. [baja]Debajo tiene su semana, y apunta su [registro]peso, sus pasos y su sueño." },
  { id: "empieza", cap: "cliente", texto: "[empezar]Toca empezar, y la app la lleva ejercicio a ejercicio." },
  { id: "tecnica", cap: "cliente", texto: "Aquí [nota]está tu nota. Y si duda, [video]abre la técnica y ve el ejercicio en vídeo." },
  { id: "serie", cap: "cliente", texto: "[peso]Ajusta el peso, [reps]y las repeticiones. [registra]Registra la serie. El [descanso]descanso empieza a contar solo. Y si bate su [marca]mejor marca, se entera al momento." },
  { id: "envia", cap: "cliente", texto: "Al acabar, [enviar]lo envía. Y te [llega]llega a ti." },
  { id: "plan", cap: "cliente", texto: "[plan]En Plan tiene toda la semana. Y [rutina]la rutina de cada día." },
  { id: "comidas", cap: "cliente", texto: "[nutri]En Nutrición ve lo que toca comer hoy, y [marca]marca cada comida con un toque." },
  { id: "compra", cap: "cliente", texto: "[compra]Elige sus platos, y la app le [lista]prepara la lista de la compra." },
  { id: "progreso", cap: "cliente", texto: "[prog]En Progreso se ve el cambio. [fotos]Las fotos de antes y de ahora. [peso]El peso. Y [medidas]cada medida." },
  { id: "avisos", cap: "cliente", texto: "Y cuando tú le comentas un entreno, [aviso]le aparece aquí, en sus notificaciones." },

  // --- 3 El entrenador
  { id: "panel", cap: "entrenador", texto: "Ahora, tu lado. Nada más entrar ves [semana]cómo va la semana, y [atencion]quién te necesita primero. [marcos]Marcos tiene una molestia. [marta]Marta no tiene plan. Y [nerea]Nerea lleva dos semanas sin enviar nada." },
  { id: "ficha", cap: "entrenador", texto: "[abre]Entras en un cliente y lo tienes todo junto: [semana]su semana, [series]sus mejores series, y si está progresando." },
  { id: "plantilla", cap: "entrenador", texto: "Para hacer un plan no empiezas de cero. [crear]Tocas crear plan. [plantilla]Abres tus rutinas. Y [elige]eliges una. Se rellena entera." },
  { id: "publica", cap: "entrenador", texto: "[ajusta]Cambias lo que quieras, [publicar]publicas, y tu cliente [listo]ya lo tiene en su móvil." },
  { id: "revisa", cap: "entrenador", texto: "Cuando Lucía envía su entreno, [aviso]te avisa aquí. [abre]Lo abres y comparas [compara]lo que pusiste con lo que hizo." },
  { id: "comenta", cap: "entrenador", texto: "Y [comenta]le contestas ahí mismo, [escribe]en el propio ejercicio." },
  { id: "biblioteca", cap: "entrenador", texto: "También tienes [mil]{1.383|mil trescientos ochenta y tres} ejercicios. [busca]Busca uno. Y [tecnica]tienes su vídeo y la técnica, paso a paso." },

  // --- 4 La nutricionista
  { id: "nutri", cap: "nutricion", texto: "Tu nutricionista entra con su propia cuenta. [lista]Solo ve a los clientes que tú le asignas, y [sin]quién sigue sin dieta." },
  { id: "dieta", cap: "nutricion", texto: "[escribe]Escribe la dieta por días: [dias]de entreno y de descanso. [comidas]Comida a comida. Cuando [pub]la publica, tu cliente [ve]la ve en su móvil." },

  // --- 5 Leads
  { id: "formulario", cap: "leads", texto: "¿Y los clientes nuevos? Este formulario es para tu Instagram, o para donde quieras. [toca]Marcan lo que les interesa. [nombre]Su nombre. [tel]Su teléfono. Y [envia]listo." },
  { id: "lead", cap: "leads", texto: "[llega]Al momento los tienes en la app. [wa]Tocas {WhatsApp|guásap}, y se abre [chat]la conversación con el saludo ya escrito." },

  // --- 6 La IA
  { id: "conecta", cap: "ia", texto: "Y lo último: también puedes [ia]pedírselo a una inteligencia artificial. En tu [perfil]perfil, [abre]abres {Conecta tu IA.|Conecta tu i a.} Y [copia]copias esta dirección." },
  { id: "acceso", cap: "ia", texto: "La [pega]pegas en {Claude|Clod}. [entra]Entras con tu cuenta en nuestra página. Y [listo]ya está conectado. Sirve [gratis]cualquier cuenta de {Claude|Clod}, también la gratuita." },
  { id: "pide", cap: "ia", texto: "Y le hablas normal: [pide]prepárale a Marta un plan de tres días con mi rutina de fuerza. [resumen]Te enseña un resumen. Y [pregunta]antes de publicar, te pregunta. [tu]Tú decides." },

  // --- Cierre
  { id: "cierra", cap: "cierre", texto: "Y ya está. [web]Descárgala, entra con tu cuenta y pruébala. {Alpha & Omega|Alfa y Omega}: [lema]tu plan, semana a semana." },
]

/** Texto que lee la voz y palabras del subtítulo con las marcas en su sitio. */
export function trocea(texto) {
  const palabras = [] // { v: visible, d: dicho, marcas: [] }
  let marcas = []
  const re = /\[([a-z0-9]+)\]|\{([^|}]+)\|([^}]+)\}([.,:;?!»)]*)|(\S+?)(?=\[|\{|\s|$)/gu
  for (const m of texto.matchAll(re)) {
    if (m[1]) { marcas.push(m[1]); continue }
    if (m[2]) palabras.push({ v: m[2] + (m[4] ?? ""), d: m[3] + (m[4] ?? ""), marcas })
    else palabras.push({ v: m[5], d: m[5], marcas })
    marcas = []
  }
  return { dicho: palabras.map((p) => p.d).join(" "), palabras }
}
