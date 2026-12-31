#!/bin/bash
# hojas.sh salida toma1 toma2...: una fila de nueve cuadros por toma, a partir del mapa real de tiempos
cd "$(dirname "$0")/.."; out=$1; shift; i=(); f=""; n=0
for t in "$@"; do c=$(ls public/capturas/$t/*.jpg | wc -l); k=$(( (c+8)/9 )); ffmpeg -v error -y -framerate 30 -i public/capturas/$t/%04d.jpg -vf "select='not(mod(n,$k))+eq(n,$((c-1)))',scale=218:-1,tile=9x1:padding=6:color=gray" -frames:v 1 pruebas/f-$t.jpg; i+=(-i pruebas/f-$t.jpg); f+="[$n]"; n=$((n+1)); done
[ $n -gt 1 ] && ffmpeg -v error -y "${i[@]}" -filter_complex "${f}vstack=$n" pruebas/$out.jpg || cp pruebas/f-$t.jpg pruebas/$out.jpg
