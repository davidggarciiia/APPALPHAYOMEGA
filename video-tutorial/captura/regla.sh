#!/bin/bash
# regla.sh salida toma:cuadro ...: cuadros a 390 px de ancho con rayas cada 100 px CSS, para medir encuadres
cd "$(dirname "$0")/.."; o=$1; shift; i=(); f=""; n=0
for p in "$@"; do t=${p%%:*}; q=${p##*:}; a=$(node -p "String(require('./public/capturas/$t/toma.json').mapa[$q]).padStart(4,'0')"); i+=(-i public/capturas/$t/$a.jpg); f+="[$n]scale=390:-1,pad=396:844:0:0:gray,drawgrid=w=1000:h=100:t=1:c=red@0.8[v$n];"; n=$((n+1)); done
s=""; for k in $(seq 0 $((n-1))); do s+="[v$k]"; done
ffmpeg -v error -y "${i[@]}" -filter_complex "$f${s}hstack=$n" pruebas/$o.jpg
