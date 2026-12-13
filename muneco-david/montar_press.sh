#!/usr/bin/env bash
# Monta press-banca.mp4 (18 s, 720x1280, 24 fps) a partir de frames_press/A_####.png y B_####.png
# 6 tramos de 3 s (una repetición cada uno): A A B B A A, con rótulos por tramo.
set -e
cd "$(dirname "$0")"
mkdir -p textos
F=/Windows/Fonts/impact.ttf
ORO=0xF2B31C

# tramo | titular | línea 1 | línea 2
ROTULOS=(
"1|1 · COLOCACIÓN|Escápulas atrás y abajo|Pies firmes en el suelo"
"2|2 · AGARRE|Algo más ancho que los hombros|Muñecas rectas sobre los codos"
"3|3 · BAJADA|Barra al pecho, controlada|Codos a unos 45° del cuerpo"
"4|4 · EMPUJE|Sube hasta extender los brazos|Glúteos pegados al banco"
"5|RESPIRA|Coge aire al bajar|Suéltalo al subir"
)

txt() { # nombre, texto, tamaño, color, y, inicio, fin
  printf '%s' "$2" > "textos/$1.txt"
  printf ",drawtext=fontfile=%s:textfile=textos/%s.txt:fontsize=%s:fontcolor=%s:borderw=5:bordercolor=black:x=(w-text_w)/2:y=%s:enable='between(t,%s,%s)'" \
    "$F" "$1" "$3" "$4" "$5" "$6" "$7"
}

G="[0:v]split=4[a1][a2][a3][a4];[1:v]split=2[b1][b2];[a1][a2][b1][b2][a3][a4]concat=n=6:v=1[v];[v]format=yuv420p"
G+=",drawbox=y=0:h=110:color=black@0.55:t=fill,drawbox=y=1010:h=270:color=black@0.55:t=fill:enable='gte(t,3)'"
G+=$(txt marca "ALPHA Ω OMEGA TRAINING" 34 $ORO 40 0 18)
G+=$(txt titulo "PRESS BANCA" 120 $ORO 150 0 2.9)
G+=$(txt sub "TÉCNICA PASO A PASO" 46 white 285 0 2.9)
for r in "${ROTULOS[@]}"; do
  IFS='|' read -r n t l1 l2 <<< "$r"
  i=$((n * 3)); f=$((n * 3 + 3))
  G+=$(txt "t$n" "$t" 70 $ORO 1030 $i $f)
  G+=$(txt "a$n" "$l1" 40 white 1125 $i $f)
  G+=$(txt "b$n" "$l2" 40 white 1180 $i $f)
done

ffmpeg -y -loglevel error -framerate 24 -i frames_press/A_%04d.png -framerate 24 -i frames_press/B_%04d.png \
  -filter_complex "$G" -r 24 -c:v libx264 -crf 19 -pix_fmt yuv420p -movflags +faststart press-banca.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 press-banca.mp4
