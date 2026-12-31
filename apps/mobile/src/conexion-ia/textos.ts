import type { ConexionIa, Ia } from "@alpha-omega/shared"

import { tiempoRelativo } from "../lib/tiempo-relativo"

export type RolConIa = "entrenador" | "nutricionista"

export const NOMBRE_IA: Record<Ia, string> = {
  claude: "Claude",
  chatgpt: "ChatGPT",
  local: "IA de tu ordenador",
}

export const PRESENTACION =
  "Tu IA entra en tu cuenta y hace el trabajo por ti. Solo tienes que pedírselo:"

export const EJEMPLOS: Record<RolConIa, readonly string[]> = {
  entrenador: [
    "Crea un plan de fuerza de 3 días para Lucía",
    "¿Quién no ha entrenado esta semana?",
    "¿Qué leads nuevos tengo hoy?",
  ],
  nutricionista: [
    "Escribe una dieta de 2.000 kcal para Lucía",
    "¿Qué clientes están sin dieta?",
    "¿Cómo va el peso de Lucía este mes?",
  ],
}

export const PRIVACIDAD =
  "Lo que le pidas que mire, también los datos de tus clientes, llega a la empresa de esa IA: Anthropic (Claude) u OpenAI (ChatGPT). Las fotos, nunca."

type Guia = {
  valor: "claude" | "chatgpt"
  texto: string
  /** Página oficial donde empieza la conexión. */
  enlace: string
  condicion: { titulo: string; texto: string; limita?: boolean }
  /** Entre dobles asteriscos, el nombre literal de los botones de esa web. */
  pasos: readonly string[]
}

/**
 * Los nombres de los botones salen de las páginas de ayuda en español de cada empresa, leídas el
 * 31-12-2026. Si cambian allí, se cambian aquí:
 * - https://support.claude.com/es/articles/11175166
 * - https://claude.com/docs/connectors/custom/add-unlisted
 * - https://help.openai.com/es-es/articles/12584461
 */
export const GUIAS: readonly Guia[] = [
  {
    valor: "claude",
    texto: "Claude",
    enlace: "https://claude.ai/customize/connectors",
    condicion: {
      titulo: "Recomendada: sirve cualquier cuenta",
      texto:
        "La gratuita admite una sola conexión de este tipo. Se hace una vez en la web y luego funciona también en el móvil.",
    },
    pasos: [
      "Abre los conectores de Claude.",
      "Pulsa **Añadir** y luego **Añadir conector personalizado**.",
      "Pega tu dirección, pulsa **Continuar** y después **Agregar**.",
      "Pulsa **Conectar** y entra con tu correo y tu contraseña de esta app. Al volver aquí la verás conectada.",
    ],
  },
  {
    valor: "chatgpt",
    texto: "ChatGPT",
    enlace: "https://chatgpt.com/plugins",
    condicion: {
      titulo: "Hoy no se puede con una cuenta personal",
      texto:
        "Solo funciona en cuentas Business, Enterprise o Edu. En Business la conecta quien administra la cuenta. Si no es tu caso, usa Claude.",
      limita: true,
    },
    pasos: [
      "En el ordenador, abre los complementos de ChatGPT.",
      "Pulsa **+** y luego **Añadir servidor MCP personalizado**.",
      "Ponle un nombre, pega tu dirección y, en autenticación, elige **OAuth**. Acepta el aviso y pulsa **Crear como complemento**.",
      "Instálalo y entra con tu correo y tu contraseña de esta app. En un chat nuevo, escribe **@** y su nombre.",
    ],
  },
]

const dia = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
})

export function resumenDeConexion(
  { conectadaEn, usadaEn }: Pick<ConexionIa, "conectadaEn" | "usadaEn">,
  ahora: number,
): string {
  return `Conectada el ${dia.format(new Date(conectadaEn))}\nUsada ${tiempoRelativo(usadaEn, ahora)}`
}
