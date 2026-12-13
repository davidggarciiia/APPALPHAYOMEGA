import React from "react";
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { marca, progreso } from "./marca";

/* Tutorial corto y horizontal (1920x1080) de un ejercicio.
   Las props salen de muneco-david/salida/<slug>/props.json (anclas del render + textos del ejercicio). */

type Punto = [number, number];

export type Llamada = {
  /** 1 o 2 líneas cortas; la primera va en dorado. */
  texto: string[];
  /** Nombre del ancla (articulación u objeto) a la que apunta la flecha. */
  ancla: string;
  /** Punto de la pantalla del que sale la flecha: el borde de la etiqueta. */
  origen: Punto;
  /** Dónde queda la etiqueta respecto al origen. */
  lado: "izq" | "der" | "arriba" | "abajo";
  /** Fotograma (dentro del plano) en que aparece. */
  desde: number;
  curva?: number;
  sinFlecha?: boolean;
};

export type PropsTutorial = {
  slug: string;
  fps: number;
  total: number;
  planos: { nombre: string; inicio: number; frames: number }[];
  anclas: Record<string, number[][]>;
  textos: {
    titulo: string;
    grupo: string;
    planos: Record<string, { titulo: string; llamadas: Llamada[] }>;
  };
};

const W = 1920;
const H = 1080;

/* ---------- capas fijas ---------- */

const Fondo: React.FC<{ slug: string; total: number }> = ({ slug, total }) => {
  const frame = useCurrentFrame();
  const n = String(Math.min(total, frame + 1)).padStart(4, "0");
  return <Img src={staticFile(`frames/${slug}/f_${n}.png`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
};

const Velos: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(180deg, ${marca.fondo}E6 0%, ${marca.fondo}00 20%, ${marca.fondo}00 70%, ${marca.fondo}E0 90%, ${marca.fondo} 100%)`,
    }}
  />
);

const Cabecera: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Img
      src={staticFile("logotipo.png")}
      style={{ position: "absolute", left: 80, top: 44, width: 250, opacity: progreso(frame, 3, 18) * 0.92 }}
    />
  );
};

/* ---------- texto de marca ---------- */

const LineaTitulo: React.FC<{ texto: string; tam: number; desde: number; oro?: boolean; fin?: number }> = ({ texto, tam, desde, oro, fin }) => {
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
          whiteSpace: "nowrap",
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
    <div style={{ height: 7, width: ancho * p * (1 - sale), marginLeft: ancho * sale, borderRadius: 4, backgroundImage: marca.degradadoOro }} />
  );
};

const Rotulo: React.FC<{ texto: string; desde: number; fin: number }> = ({ texto, desde, fin }) => {
  const frame = useCurrentFrame();
  const p = progreso(frame, desde, desde + 14);
  const sale = progreso(frame, fin - 7, fin);
  return (
    <div
      style={{
        fontFamily: marca.cuerpo,
        fontWeight: 600,
        fontSize: 34,
        textTransform: "uppercase",
        color: marca.texto,
        letterSpacing: interpolate(p, [0, 1], [20, 8]),
        opacity: p * (1 - sale),
        whiteSpace: "nowrap",
      }}
    >
      {texto}
    </div>
  );
};

/* ---------- flechas y etiquetas ---------- */

const Etiqueta: React.FC<{ llamada: Llamada; fin: number }> = ({ llamada, fin }) => {
  const frame = useCurrentFrame();
  const p = progreso(frame, llamada.desde, llamada.desde + 12);
  const sale = progreso(frame, fin - 7, fin);
  const [x, y] = llamada.origen;
  const mover = { der: "0px -50%", izq: "-100% -50%", arriba: "-50% -100%", abajo: "-50% 0px" }[llamada.lado];
  return (
    <div style={{ position: "absolute", left: x, top: y, translate: mover, opacity: 1 - sale }}>
      <div
        style={{
          clipPath: `inset(0 ${(1 - p) * 100}% 0 0 round 14px)`,
          background: `${marca.fondo}E6`,
          border: `2px solid ${marca.oro}`,
          borderRadius: 14,
          padding: "13px 20px 11px",
          fontFamily: marca.cuerpo,
          fontWeight: 700,
          fontSize: 32,
          lineHeight: 1.14,
          letterSpacing: 0.5,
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

const Flecha: React.FC<{ llamada: Llamada; fin: number; destino: Punto }> = ({ llamada, fin, destino }) => {
  const frame = useCurrentFrame();
  const [x0, y0] = llamada.origen;
  const dx = destino[0] - x0;
  const dy = destino[1] - y0;
  const largo = Math.hypot(dx, dy) || 1;
  const c = llamada.curva ?? 0.14;
  const cx = x0 + dx / 2 - (dy / largo) * largo * c;
  const cy = y0 + dy / 2 + (dx / largo) * largo * c;
  const tx = destino[0] - cx;
  const ty = destino[1] - cy;
  const tl = Math.hypot(tx, ty) || 1;
  const x1 = destino[0] - (tx / tl) * 30; // la punta se queda a 30 px del punto para no taparlo
  const y1 = destino[1] - (ty / tl) * 30;
  const ang = (Math.atan2(ty, tx) * 180) / Math.PI;
  const p = progreso(frame, llamada.desde + 6, llamada.desde + 22);
  const punta = progreso(frame, llamada.desde + 18, llamada.desde + 26);
  const sale = progreso(frame, fin - 7, fin);
  const pulso = (((frame - llamada.desde) % 30) + 30) % 30 / 30;
  const trazo = `M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}`;
  return (
    <g opacity={1 - sale}>
      <path d={trazo} pathLength={1} fill="none" stroke={marca.fondo} strokeWidth={12} strokeLinecap="round" strokeDasharray={1} strokeDashoffset={1 - p} />
      <path d={trazo} pathLength={1} fill="none" stroke="url(#oro)" strokeWidth={5} strokeLinecap="round" strokeDasharray={1} strokeDashoffset={1 - p} />
      <g transform={`translate(${x1} ${y1}) rotate(${ang}) scale(${punta})`}>
        <path d="M 13 0 L -16 -13 L -9 0 L -16 13 Z" fill={marca.oro} stroke={marca.fondo} strokeWidth={3} strokeLinejoin="round" />
      </g>
      {punta > 0 ? (
        <>
          <circle cx={destino[0]} cy={destino[1]} r={14 + pulso * 24} fill="none" stroke={marca.oro} strokeWidth={4} opacity={(1 - pulso) * punta} />
          <circle cx={destino[0]} cy={destino[1]} r={8 * punta} fill={marca.oro} stroke={marca.fondo} strokeWidth={3} />
        </>
      ) : null}
    </g>
  );
};

/* ---------- planos ---------- */

/** Parte el nombre en 1 o 2 líneas equilibradas y elige un tamaño que quepa en `ancho`. */
const repartir = (titulo: string, ancho: number, max: number) => {
  const palabras = titulo.split(" ");
  let lineas = [titulo];
  if (titulo.length > 14 && palabras.length > 1) {
    let mejor = 1;
    let dif = Infinity;
    for (let i = 1; i < palabras.length; i++) {
      const d = Math.abs(palabras.slice(0, i).join(" ").length - palabras.slice(i).join(" ").length);
      if (d < dif) {
        dif = d;
        mejor = i;
      }
    }
    lineas = [palabras.slice(0, mejor).join(" "), palabras.slice(mejor).join(" ")];
  }
  const largo = Math.max(...lineas.map((l) => l.length));
  return { lineas, tam: Math.min(max, Math.floor(ancho / (largo * 0.46))) };
};

const Intro: React.FC<{ titulo: string; grupo: string; frames: number }> = ({ titulo, grupo, frames }) => {
  const { lineas, tam } = repartir(titulo, 820, 170);
  return (
    <div style={{ position: "absolute", left: 90, top: 250, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
      <Rotulo texto={grupo} desde={4} fin={frames} />
      <div style={{ height: 10 }} />
      {lineas.map((l, i) => (
        <LineaTitulo key={l} texto={l} tam={tam} desde={6 + i * 4} oro fin={frames} />
      ))}
      <div style={{ height: 8 }} />
      <Subrayado ancho={420} desde={16} fin={frames} />
    </div>
  );
};

const Paso: React.FC<{
  numero: number;
  pasos: number;
  titulo: string;
  frames: number;
  inicio: number;
  llamadas: Llamada[];
  anclas: Record<string, number[][]>;
}> = ({ numero, pasos, titulo, frames, inicio, llamadas, anclas }) => {
  const frame = useCurrentFrame();
  const sale = progreso(frame, frames - 7, frames);
  const destino = (nombre: string): Punto => {
    const serie = anclas[nombre] ?? [[W / 2, H / 2]];
    const p = serie[Math.max(0, Math.min(serie.length - 1, inicio + frame))];
    return [p[0], p[1]];
  };
  return (
    <>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="oro" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFF09A" />
            <stop offset="0.4" stopColor="#FFCF52" />
            <stop offset="1" stopColor="#E99A1F" />
          </linearGradient>
        </defs>
        {llamadas
          .filter((l) => !l.sinFlecha)
          .map((l) => (
            <Flecha key={l.ancla + l.desde} llamada={l} fin={frames} destino={destino(l.ancla)} />
          ))}
      </svg>
      {llamadas.map((l) => (
        <Etiqueta key={l.ancla + l.desde} llamada={l} fin={frames} />
      ))}
      <div style={{ position: "absolute", left: 80, top: 870, display: "flex", alignItems: "center", gap: 24 }}>
        <div style={{ position: "relative", width: 112, height: 112, opacity: 1 - sale }}>
          <svg width={112} height={112} style={{ position: "absolute", inset: 0, rotate: "-90deg" }}>
            <circle cx={56} cy={56} r={51} fill={`${marca.fondo}CC`} fillOpacity={progreso(frame, 2, 12)} stroke={marca.oro} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progreso(frame, 2, 20)} strokeLinecap="round" />
            <circle cx={56} cy={56} r={43} fill="none" stroke={marca.oro} strokeWidth={1.5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progreso(frame, 8, 26)} />
          </svg>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: marca.titulo,
              fontSize: 62,
              color: marca.oro,
              scale: String(interpolate(progreso(frame, 8, 20), [0, 1], [0.4, 1])),
              opacity: progreso(frame, 8, 16),
            }}
          >
            {numero}
          </div>
        </div>
        <div>
          <LineaTitulo texto={titulo} tam={92} desde={6} fin={frames} />
          <Subrayado ancho={240} desde={14} fin={frames} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 80, right: 80, top: 1022, display: "flex", gap: 14, opacity: 1 - sale }}>
        {Array.from({ length: pasos }, (_, i) => i + 1).map((i) => (
          <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: `${marca.texto}33`, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${i < numero ? 100 : i === numero ? (frame / frames) * 100 : 0}%`, backgroundImage: marca.degradadoOro }} />
          </div>
        ))}
      </div>
    </>
  );
};

/** Cierre: velo oscuro y la animación del emblema (apps/mobile/assets/video/logo-carga.mp4, 29 fotogramas). */
const Cierre: React.FC = () => {
  const frame = useCurrentFrame();
  const velo = progreso(frame, 0, 8);
  const n = Math.max(1, Math.min(29, frame - 2));
  return (
    <>
      <AbsoluteFill style={{ background: marca.fondo, opacity: velo * 0.96 }} />
      <Img
        src={staticFile(`logo/l_${String(n).padStart(3, "0")}.png`)}
        style={{
          position: "absolute",
          left: 660,
          top: 130,
          width: 600,
          height: 600,
          mixBlendMode: "screen",
          filter: "contrast(1.2) brightness(0.95)",
          maskImage: "radial-gradient(circle, black 40%, transparent 47%)",
        }}
      />
      <Img
        src={staticFile("logotipo.png")}
        style={{ position: "absolute", left: 700, top: 740, width: 520, opacity: progreso(frame, 12, 24), translate: `0px ${(1 - progreso(frame, 12, 24)) * 24}px` }}
      />
    </>
  );
};

/* ---------- vídeo ---------- */

export const Tutorial: React.FC<PropsTutorial> = ({ slug, total, planos, anclas, textos }) => {
  const pasos = planos.filter((p) => textos.planos[p.nombre]);
  const cierre = planos.find((p) => p.nombre === "cierre");
  return (
    <AbsoluteFill style={{ background: marca.fondo }}>
      <Fondo slug={slug} total={total} />
      <Velos />
      {planos.map((p) => {
        const t = textos.planos[p.nombre];
        if (p.nombre === "intro") {
          return (
            <Sequence key={p.nombre} from={p.inicio} durationInFrames={p.frames} name="Intro">
              <Intro titulo={textos.titulo} grupo={textos.grupo} frames={p.frames} />
            </Sequence>
          );
        }
        if (p.nombre === "cierre") {
          return (
            <Sequence key={p.nombre} from={p.inicio} durationInFrames={p.frames} name="Cierre">
              <Cierre />
            </Sequence>
          );
        }
        if (!t) {
          return null;
        }
        return (
          <Sequence key={p.nombre} from={p.inicio} durationInFrames={p.frames} name={t.titulo}>
            <Paso numero={pasos.indexOf(p) + 1} pasos={pasos.length} titulo={t.titulo} frames={p.frames} inicio={p.inicio} llamadas={t.llamadas} anclas={anclas} />
          </Sequence>
        );
      })}
      <Sequence durationInFrames={cierre ? cierre.inicio : total} name="Cabecera">
        <Cabecera />
      </Sequence>
    </AbsoluteFill>
  );
};
