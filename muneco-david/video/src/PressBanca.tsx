import React from "react";
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import datos from "./anclas.json";
import { marca, progreso } from "./marca";

type Punto = [number, number];
type Ancla = keyof typeof datos.anclas;

const ancla = (nombre: Ancla, frame: number): Punto => {
  const serie = datos.anclas[nombre] as number[][];
  const p = serie[Math.max(0, Math.min(serie.length - 1, frame))];
  return [p[0], p[1]];
};

const plano = (nombre: string) => datos.planos.find((p) => p.nombre === nombre)!;

/* ---------- capas fijas ---------- */

const Fondo: React.FC = () => {
  const frame = useCurrentFrame();
  const n = String(Math.min(datos.total, frame + 1)).padStart(4, "0");
  return <Img src={staticFile(`frames/f_${n}.png`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
};

const Velos: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(180deg, ${marca.fondo} 0%, ${marca.fondo}E6 9%, ${marca.fondo}00 30%, ${marca.fondo}00 66%, ${marca.fondo}D9 82%, ${marca.fondo} 100%)`,
    }}
  />
);

const Cabecera: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Img
      src={staticFile("logotipo.png")}
      style={{
        position: "absolute",
        left: 390,
        top: 120,
        width: 300,
        opacity: progreso(frame, 4, 22) * 0.92,
        translate: `0px ${interpolate(progreso(frame, 4, 22), [0, 1], [-20, 0])}px`,
      }}
    />
  );
};

/* ---------- texto de marca ---------- */

/** Línea en Anton que sube desde detrás de una máscara. */
const LineaTitulo: React.FC<{ texto: string; tam: number; desde: number; oro?: boolean; fin?: number }> = ({
  texto,
  tam,
  desde,
  oro,
  fin,
}) => {
  const frame = useCurrentFrame();
  const p = progreso(frame, desde, desde + 14);
  const sale = fin === undefined ? 0 : progreso(frame, fin - 7, fin);
  return (
    <div style={{ overflow: "hidden", lineHeight: 1.08, paddingTop: tam * 0.06 }}>
      <div
        style={{
          fontFamily: marca.titulo,
          fontSize: tam,
          textTransform: "uppercase",
          letterSpacing: tam * 0.012,
          translate: `0px ${(1 - p) * 105 - sale * 105}%`,
          ...(oro
            ? { backgroundImage: marca.degradadoOro, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" }
            : { color: marca.texto }),
        }}
      >
        {texto}
      </div>
    </div>
  );
};

const Subrayado: React.FC<{ ancho: number; desde: number; fin?: number }> = ({ ancho, desde, fin }) => {
  const frame = useCurrentFrame();
  const p = progreso(frame, desde, desde + 16);
  const sale = fin === undefined ? 0 : progreso(frame, fin - 7, fin);
  return (
    <div
      style={{
        height: 8,
        width: ancho * p,
        marginLeft: ancho * sale,
        maxWidth: ancho * (1 - sale),
        borderRadius: 4,
        backgroundImage: marca.degradadoOro,
      }}
    />
  );
};

/* ---------- flechas y etiquetas ---------- */

type Llamada = {
  texto: string[];
  ancla: Ancla;
  /** Punto del que sale la flecha (borde de la etiqueta). */
  origen: Punto;
  /** Dónde queda la etiqueta respecto al origen. */
  lado: "izq" | "der" | "arriba" | "abajo";
  desde: number;
  curva?: number;
  sinFlecha?: boolean;
};

const Etiqueta: React.FC<{ llamada: Llamada; fin: number }> = ({ llamada, fin }) => {
  const frame = useCurrentFrame();
  const p = progreso(frame, llamada.desde, llamada.desde + 12);
  const sale = progreso(frame, fin - 7, fin);
  const [x, y] = llamada.origen;
  const colocacion: React.CSSProperties =
    llamada.lado === "der"
      ? { left: x, top: y, translate: "0px -50%" }
      : llamada.lado === "izq"
        ? { left: x, top: y, translate: "-100% -50%" }
        : llamada.lado === "arriba"
          ? { left: x, top: y, translate: "-50% -100%" }
          : { left: x, top: y, translate: "-50% 0px" };
  return (
    <div style={{ position: "absolute", ...colocacion, opacity: 1 - sale }}>
      <div
        style={{
          clipPath: `inset(0 ${(1 - p) * 100}% 0 0 round 16px)`,
          background: `${marca.fondo}E6`,
          border: `2px solid ${marca.oro}`,
          borderRadius: 16,
          padding: "16px 24px 14px",
          fontFamily: marca.cuerpo,
          fontWeight: 700,
          fontSize: 38,
          lineHeight: 1.14,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: marca.texto,
          whiteSpace: "nowrap",
          textAlign: llamada.lado === "izq" ? "right" : llamada.lado === "der" ? "left" : "center",
        }}
      >
        {llamada.texto.map((t, i) => (
          <div key={t} style={i === 0 ? { color: marca.oroClaro } : undefined}>
            {t}
          </div>
        ))}
      </div>
    </div>
  );
};

const Flecha: React.FC<{ llamada: Llamada; fin: number; frameGlobal: number }> = ({ llamada, fin, frameGlobal }) => {
  const frame = useCurrentFrame();
  const destino = ancla(llamada.ancla, frameGlobal);
  const [x0, y0] = llamada.origen;
  const dx = destino[0] - x0;
  const dy = destino[1] - y0;
  const largo = Math.hypot(dx, dy) || 1;
  const c = llamada.curva ?? 0.18;
  const cx = x0 + dx / 2 - (dy / largo) * largo * c;
  const cy = y0 + dy / 2 + (dx / largo) * largo * c;
  // la punta se queda a 34 px del punto para no taparlo
  const tx = destino[0] - cx;
  const ty = destino[1] - cy;
  const tl = Math.hypot(tx, ty) || 1;
  const x1 = destino[0] - (tx / tl) * 34;
  const y1 = destino[1] - (ty / tl) * 34;
  const ang = (Math.atan2(ty, tx) * 180) / Math.PI;

  const p = progreso(frame, llamada.desde + 6, llamada.desde + 22);
  const punta = progreso(frame, llamada.desde + 18, llamada.desde + 26);
  const sale = progreso(frame, fin - 7, fin);
  const pulso = ((frame - llamada.desde) % 30) / 30;
  const trazo = `M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}`;
  return (
    <g opacity={1 - sale}>
      <path d={trazo} pathLength={1} fill="none" stroke={marca.fondo} strokeWidth={13} strokeLinecap="round" strokeDasharray={1} strokeDashoffset={1 - p} />
      <path d={trazo} pathLength={1} fill="none" stroke="url(#oro)" strokeWidth={6} strokeLinecap="round" strokeDasharray={1} strokeDashoffset={1 - p} />
      <g transform={`translate(${x1} ${y1}) rotate(${ang}) scale(${punta})`}>
        <path d="M 14 0 L -18 -15 L -10 0 L -18 15 Z" fill={marca.oro} stroke={marca.fondo} strokeWidth={3} strokeLinejoin="round" />
      </g>
      {punta > 0 ? (
        <>
          <circle cx={destino[0]} cy={destino[1]} r={16 + pulso * 26} fill="none" stroke={marca.oro} strokeWidth={4} opacity={(1 - pulso) * punta} />
          <circle cx={destino[0]} cy={destino[1]} r={9 * punta} fill={marca.oro} stroke={marca.fondo} strokeWidth={3} />
        </>
      ) : null}
    </g>
  );
};

/** Cota entre las dos manos (anchura del agarre). */
const Cota: React.FC<{ desde: number; fin: number; frameGlobal: number; subir: number }> = ({ desde, fin, frameGlobal, subir }) => {
  const frame = useCurrentFrame();
  const a = ancla("manoR", frameGlobal);
  const b = ancla("mano", frameGlobal);
  const y = Math.min(a[1], b[1]) - subir;
  const medio = (a[0] + b[0]) / 2;
  const mitad = (Math.abs(b[0] - a[0]) / 2) * progreso(frame, desde, desde + 16);
  const sale = progreso(frame, fin - 7, fin);
  const marcas = [medio - mitad, medio + mitad];
  return (
    <g opacity={(1 - sale) * progreso(frame, desde, desde + 4)}>
      <line x1={marcas[0]} y1={y} x2={marcas[1]} y2={y} stroke={marca.fondo} strokeWidth={13} strokeLinecap="round" />
      <line x1={marcas[0]} y1={y} x2={marcas[1]} y2={y} stroke="url(#oro)" strokeWidth={6} strokeLinecap="round" />
      {marcas.map((x) => (
        <g key={x}>
          <line x1={x} y1={y - 26} x2={x} y2={y + subir - 30} stroke={marca.fondo} strokeWidth={11} strokeLinecap="round" />
          <line x1={x} y1={y - 26} x2={x} y2={y + subir - 30} stroke={marca.oro} strokeWidth={5} strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
};

const Lienzo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
    <defs>
      <linearGradient id="oro" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFF09A" />
        <stop offset="0.4" stopColor="#FFCF52" />
        <stop offset="1" stopColor="#E99A1F" />
      </linearGradient>
    </defs>
    {children}
  </svg>
);

/* ---------- planos ---------- */

const Intro: React.FC<{ frames: number }> = ({ frames }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: 270, display: "flex", flexDirection: "column", alignItems: "center" }}>
    <LineaTitulo texto="Press banca" tam={196} desde={6} oro fin={frames} />
    <Subrayado ancho={640} desde={16} fin={frames} />
    <div style={{ height: 22 }} />
    <Rotulo texto="Técnica paso a paso" desde={22} fin={frames} />
  </div>
);

const Rotulo: React.FC<{ texto: string; desde: number; fin: number }> = ({ texto, desde, fin }) => {
  const frame = useCurrentFrame();
  const p = progreso(frame, desde, desde + 14);
  const sale = progreso(frame, fin - 7, fin);
  return (
    <div
      style={{
        fontFamily: marca.cuerpo,
        fontWeight: 600,
        fontSize: 40,
        textTransform: "uppercase",
        color: marca.texto,
        letterSpacing: interpolate(p, [0, 1], [22, 9]),
        opacity: p * (1 - sale),
      }}
    >
      {texto}
    </div>
  );
};

const Paso: React.FC<{ numero: number; titulo: string; frames: number; inicio: number; llamadas: Llamada[]; cota?: boolean }> = ({
  numero,
  titulo,
  frames,
  inicio,
  llamadas,
  cota,
}) => {
  const frame = useCurrentFrame();
  const g = inicio + frame;
  const aro = progreso(frame, 2, 20);
  const sale = progreso(frame, frames - 7, frames);
  return (
    <>
      <Lienzo>
        {cota ? <Cota desde={8} fin={frames} frameGlobal={g} subir={245} /> : null}
        {llamadas.filter((l) => !l.sinFlecha).map((l) => (
          <Flecha key={l.ancla} llamada={l} fin={frames} frameGlobal={g} />
        ))}
      </Lienzo>
      {llamadas.map((l) => (
        <Etiqueta key={l.ancla} llamada={l} fin={frames} />
      ))}
      {/* número dentro del aro del emblema + título */}
      <div style={{ position: "absolute", left: 70, top: 1470, display: "flex", alignItems: "center", gap: 30 }}>
        <div style={{ position: "relative", width: 150, height: 150, opacity: 1 - sale }}>
          <svg width={150} height={150} style={{ position: "absolute", inset: 0, rotate: "-90deg" }}>
            <circle cx={75} cy={75} r={68} fill={`${marca.fondo}CC`} stroke={marca.oro} strokeWidth={6} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - aro} strokeLinecap="round" />
            <circle cx={75} cy={75} r={57} fill="none" stroke={marca.oro} strokeWidth={1.5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progreso(frame, 8, 26)} />
          </svg>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: marca.titulo,
              fontSize: 84,
              color: marca.oro,
              scale: String(interpolate(progreso(frame, 8, 20), [0, 1], [0.4, 1])),
              opacity: progreso(frame, 8, 16),
            }}
          >
            {numero}
          </div>
        </div>
        <div>
          <LineaTitulo texto={titulo} tam={124} desde={6} fin={frames} />
          <Subrayado ancho={300} desde={14} fin={frames} />
        </div>
      </div>
      {/* progreso de los 4 pasos */}
      <div style={{ position: "absolute", left: 70, right: 70, top: 1668, display: "flex", gap: 14, opacity: 1 - sale }}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: `${marca.texto}33`, overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                width: `${i < numero ? 100 : i === numero ? (frame / frames) * 100 : 0}%`,
                backgroundImage: marca.degradadoOro,
              }}
            />
          </div>
        ))}
      </div>
    </>
  );
};

const Cierre: React.FC<{ frames: number }> = ({ frames }) => {
  const frame = useCurrentFrame();
  const INICIO_LOGO = 38;
  const velo = progreso(frame, INICIO_LOGO - 8, INICIO_LOGO + 4);
  const n = Math.max(1, Math.min(29, frame - INICIO_LOGO + 1));
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: 290, display: "flex", flexDirection: "column", alignItems: "center", opacity: 1 - velo }}>
        <LineaTitulo texto="Respira" tam={170} desde={4} oro />
        <Subrayado ancho={420} desde={12} />
        <div style={{ height: 26 }} />
        <Rotulo texto="Aire al bajar · suelta al subir" desde={16} fin={frames + 99} />
      </div>
      <AbsoluteFill style={{ background: marca.fondo, opacity: velo * 0.96 }} />
      {frame >= INICIO_LOGO ? (
        <Img
          src={staticFile(`logo/l_${String(n).padStart(3, "0")}.png`)}
          style={{ position: "absolute", left: 190, top: 500, width: 700, height: 700, mixBlendMode: "screen", filter: "contrast(1.2) brightness(0.95)", maskImage: "radial-gradient(circle, black 40%, transparent 47%)" }}
        />
      ) : null}
      <Img
        src={staticFile("logotipo.png")}
        style={{
          position: "absolute",
          left: 240,
          top: 1230,
          width: 600,
          opacity: progreso(frame, INICIO_LOGO + 14, INICIO_LOGO + 28),
          translate: `0px ${interpolate(progreso(frame, INICIO_LOGO + 14, INICIO_LOGO + 28), [0, 1], [30, 0])}px`,
        }}
      />
    </>
  );
};

/* ---------- vídeo ---------- */

const LLAMADAS: Record<string, Llamada[]> = {
  colocacion: [
    { texto: ["Escápulas", "atrás y abajo"], ancla: "hombro", origen: [850, 1250], lado: "abajo", desde: 10, curva: 0.1 },
    { texto: ["Pies firmes", "en el suelo"], ancla: "pie", origen: [250, 830], lado: "arriba", desde: 34, curva: 0.12 },
  ],
  agarre: [
    { texto: ["Agarre algo más ancho", "que los hombros"], ancla: "barra", origen: [540, 600], lado: "arriba", desde: 10, sinFlecha: true },
    { texto: ["Muñeca", "sobre el codo"], ancla: "codo", origen: [840, 1290], lado: "abajo", desde: 36, curva: 0.14 },
  ],
  bajada: [
    { texto: ["Barra al pecho,", "controlada"], ancla: "barra", origen: [330, 540], lado: "arriba", desde: 10, curva: 0.14 },
    { texto: ["Codos a 45°", "del cuerpo"], ancla: "codoR", origen: [840, 1360], lado: "abajo", desde: 36, curva: 0.14 },
  ],
  empuje: [
    { texto: ["Empuja", "en vertical"], ancla: "barra", origen: [360, 480], lado: "arriba", desde: 10, curva: 0.12 },
    { texto: ["Glúteos pegados", "al banco"], ancla: "cadera", origen: [600, 1330], lado: "abajo", desde: 36, curva: -0.12 },
  ],
};

const PASOS = [
  { nombre: "colocacion", titulo: "Colocación" },
  { nombre: "agarre", titulo: "Agarre", cota: true },
  { nombre: "bajada", titulo: "Bajada" },
  { nombre: "empuje", titulo: "Empuje" },
];

export const PressBanca: React.FC = () => {
  const intro = plano("intro");
  const cierre = plano("cierre");
  return (
    <AbsoluteFill style={{ background: marca.fondo }}>
      <Fondo />
      <Velos />
      <Sequence from={intro.inicio} durationInFrames={intro.frames} name="Intro">
        <Intro frames={intro.frames} />
      </Sequence>
      {PASOS.map((p, i) => {
        const pl = plano(p.nombre);
        return (
          <Sequence key={p.nombre} from={pl.inicio} durationInFrames={pl.frames} name={p.titulo}>
            <Paso numero={i + 1} titulo={p.titulo} frames={pl.frames} inicio={pl.inicio} llamadas={LLAMADAS[p.nombre]} cota={p.cota} />
          </Sequence>
        );
      })}
      <Sequence from={cierre.inicio} durationInFrames={cierre.frames} name="Cierre">
        <Cierre frames={cierre.frames} />
      </Sequence>
      <Sequence durationInFrames={cierre.inicio + 34} name="Cabecera">
        <Cabecera />
      </Sequence>
    </AbsoluteFill>
  );
};
