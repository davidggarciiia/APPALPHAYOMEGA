import { View } from "react-native"
import Svg, { Circle, Path, Rect } from "react-native-svg"

/**
 * Iconos de trazo de Design.html (24 × 24, trazo 2, extremos redondeados).
 * Son decorativos: quien los usa pone el nombre accesible en el botón.
 */
export type NombreIcono =
  | "buscar"
  | "eliminar"
  | "pesoKg"
  | "suenoMin"
  | "pasos"
  | "cinturaCm"
  | "entreno"
  | "plan"
  | "nutricion"
  | "perfil"
  | "fotos"
  | "clientes"
  | "ejercicios"
  | "inicio"
  | "atras"
  | "adelante"
  | "hecho"
  | "pausa"
  | "reloj"
  | "reproducir"
  | "progreso"
  | "notificaciones"
  | "comentario"
  | "aviso"
  | "leads"
  | "telefono"
  | "descartar"

export function Icono({
  nombre,
  color,
  tamano = 24,
}: {
  nombre: NombreIcono
  color: string
  tamano?: number
}): React.JSX.Element {
  const trazo = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    fill: "none",
  } as const
  return (
    // Se oculta con la View: react-native-svg pasa las props de accesibilidad al DOM en web.
    <View aria-hidden>
      <Svg width={tamano} height={tamano} viewBox="0 0 24 24">
        {nombre === "comentario" && (
          <Path
            d="M6 4h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-8l-6 4v-5a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3ZM8 9h8m-8 4h5"
            {...trazo}
          />
        )}
        {nombre === "aviso" && <Path d="M3 12h4l3-8 4 16 3-8h4" {...trazo} />}
        {nombre === "leads" && (
          <>
            <Circle cx={10} cy={8} r={4} {...trazo} />
            <Path d="M3 20a7 7 0 0 1 14 0M19 7v6M16 10h6" {...trazo} />
          </>
        )}
        {nombre === "telefono" && (
          <Path
            d="M5 4h3.5l1.7 4.4-2.2 1.6a12 12 0 0 0 6 6l1.6-2.2L20 15.5V19a2 2 0 0 1-2.2 2A16 16 0 0 1 3 6.2 2 2 0 0 1 5 4Z"
            {...trazo}
          />
        )}
        {nombre === "descartar" && (
          <>
            <Circle cx={12} cy={12} r={9} {...trazo} />
            <Path d="m5.8 5.8 12.4 12.4" {...trazo} />
          </>
        )}
        {nombre === "buscar" && (
          <>
            <Circle cx={10} cy={10} r={6.8} {...trazo} />
            <Path d="m15.4 15.4 5 5" {...trazo} />
          </>
        )}
        {nombre === "eliminar" && (
          <>
            <Path
              d="M4.5 6.5h15m-10.5 0v-2a1 1 0 011-1h4a1 1 0 011 1v2m-9 0 .8 12.2a2 2 0 002 1.8h6.4a2 2 0 002-1.8L18 6.5M10.3 10v7m3.4-7v7"
              {...trazo}
            />
          </>
        )}
        {nombre === "reloj" && (
          <>
            <Circle cx={12} cy={12} r={9} {...trazo} />
            <Path d="M12 7v5l3 2" {...trazo} />
          </>
        )}
        {nombre === "pesoKg" && (
          <>
            <Rect x={3} y={3} width={18} height={18} rx={4} {...trazo} />
            <Path d="M7 8q5-3 10 0M12 12l2-4" {...trazo} />
          </>
        )}
        {nombre === "suenoMin" && <Path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z" {...trazo} />}
        {nombre === "pasos" && (
          <Path d="M5 6q0 5 5 6l2-3 2 4 6 3q2 1 1 3H4l-1-8 2-5ZM4 16h10" {...trazo} />
        )}
        {nombre === "cinturaCm" && (
          <Path d="m3 16 13-13 5 5L8 21Zm3-3 2 2m1-5 2 2m1-5 2 2" {...trazo} />
        )}
        {nombre === "entreno" && <Path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" {...trazo} />}
        {nombre === "plan" && (
          <>
            <Rect x={4} y={5} width={16} height={15} rx={3} {...trazo} />
            <Path d="M4 10h16M9 3v4M15 3v4" {...trazo} />
          </>
        )}
        {nombre === "nutricion" && (
          <>
            <Path d="M4 11h16a8 8 0 0 1-16 0z" {...trazo} />
            <Path d="M12 4v3M8 5l1 2M16 5l-1 2" {...trazo} />
          </>
        )}
        {nombre === "fotos" && (
          <>
            <Path
              d="M5 6h2l2-3h6l2 3h2a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"
              {...trazo}
            />
            <Circle cx={12} cy={13} r={4} {...trazo} />
          </>
        )}
        {nombre === "perfil" && (
          <>
            <Circle cx={12} cy={8} r={4} {...trazo} />
            <Path d="M4 20a8 8 0 0 1 16 0" {...trazo} />
          </>
        )}
        {nombre === "clientes" && (
          <>
            <Circle cx={9} cy={8} r={3.5} {...trazo} />
            <Path
              d="M3 19a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a6 6 0 0 1 3 5.5"
              {...trazo}
            />
          </>
        )}
        {nombre === "ejercicios" && (
          <>
            <Rect x={4} y={4} width={16} height={16} rx={3} {...trazo} />
            <Path d="M8 9h8M8 13h8M8 17h5" {...trazo} />
          </>
        )}
        {nombre === "inicio" && (
          <Path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" {...trazo} />
        )}
        {nombre === "atras" && <Path d="M15 5l-7 7 7 7" {...trazo} />}
        {nombre === "adelante" && <Path d="M9 5l7 7-7 7" {...trazo} />}
        {nombre === "hecho" && <Path d="M5 12.5l4.5 4.5L19 7.5" {...trazo} />}
        {nombre === "pausa" && (
          <>
            <Rect x={6} y={5} width={4} height={14} rx={1} fill={color} />
            <Rect x={14} y={5} width={4} height={14} rx={1} fill={color} />
          </>
        )}
        {nombre === "reproducir" && <Path d="M8 5.5v13l11-6.5z" fill={color} />}
        {nombre === "progreso" && <Path d="M4 20h16M5 15l4-4 3 3 7-7M15 7h4v4" {...trazo} />}
        {nombre === "notificaciones" && (
          <Path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3zM10 21h4M12 2v2" {...trazo} />
        )}
      </Svg>
    </View>
  )
}
