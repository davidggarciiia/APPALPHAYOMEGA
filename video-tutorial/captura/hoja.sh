#!/bin/bash
# hoja.sh toma [cada] [columnas]: contacto de una toma
cd "$(dirname "$0")/.."; for t in $1; do ffmpeg -v error -y -framerate 30 -i public/capturas/$t/%04d.jpg -vf "select='not(mod(n,${2:-4}))',scale=230:-1,tile=${3:-9}x${4:-2}" -frames:v 1 pruebas/hoja-$t.jpg; echo pruebas/hoja-$t.jpg; done
