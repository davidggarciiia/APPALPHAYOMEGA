#!/usr/bin/env bash
# Tutoriales de ejercicios con el muñeco de David.
#   ./tutorial.sh prueba <slug>   1 fotograma por plano, ya con rótulos y flechas -> salida/<slug>/prueba/hoja.png
#   ./tutorial.sh final  <slug>   render completo -> tutoriales/<slug>.mp4
set -e
cd "$(dirname "$0")"
MODO=$1; SLUG=$2
[ -f "ejercicios/$SLUG.py" ] || { echo "No existe ejercicios/$SLUG.py"; exit 1; }
BLENDER="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"
S="salida/$SLUG"
mkdir -p "$S/public" tutoriales
cp -r video/public/Anton-Regular.ttf video/public/Archivo-Bold.ttf video/public/Archivo-SemiBold.ttf video/public/logotipo.png video/public/logo "$S/public/"
remotion() { (cd video && npx remotion "$@" --public-dir="../$S/public" --props="../$S/props.json" \
  --browser-executable="$CHROME" --chrome-mode=chrome-for-testing --log=error 2>&1 | grep -vE "^\s+at " | grep -iE "error|cannot|failed" | head -8) || true; }

if [ "$MODO" = prueba ]; then
  rm -f "$S"/prueba/*.png
  MODO=prueba "$BLENDER" --background --python "ejercicios/$SLUG.py" 2>&1 | grep -E "ANCLAS|HECHO|Error|Traceback|File \"|EXCEPTION" || true
  [ -f "$S/props.json" ] || { echo "Falta ejercicios/$SLUG.json (textos): solo hay fotogramas 3D en $S/prueba/"; exit 0; }
  VISTAS=()
  for f in "$S"/prueba/*_[0-9][0-9][0-9][0-9].png; do
    n=$(basename "$f" .png); num=$((10#${n##*_}))
    remotion still Tutorial "../$S/prueba/vista_$n.png" --frame=$((num - 1))
    [ -f "$S/prueba/vista_$n.png" ] && VISTAS+=(-i "$S/prueba/vista_$n.png")
  done
  k=$(( ${#VISTAS[@]} / 2 ))
  [ "$k" -gt 0 ] && ffmpeg -y -loglevel error "${VISTAS[@]}" -filter_complex "xstack=inputs=$k:grid=2x$(( (k + 1) / 2 )):fill=black,scale=1920:-1" "$S/prueba/hoja.png" 2>/dev/null \
    || ffmpeg -y -loglevel error "${VISTAS[@]}" -filter_complex "vstack=inputs=$k,scale=960:-1" "$S/prueba/hoja.png"
  echo "Vista previa: $S/prueba/hoja.png (y vista_*.png a tamaño real)"
elif [ "$MODO" = final ]; then
  rm -rf "$S/public/frames"
  for i in 1 2 3 4 5 6 7 8; do   # Blender se cae a veces a mitad: se reanuda donde iba
    "$BLENDER" --background --python "ejercicios/$SLUG.py" 2>&1 | grep -E "HECHO|Traceback|File \"|EXCEPTION" || true
    n=$(ls "$S/public/frames/$SLUG" 2>/dev/null | wc -l); t=$(node -e "console.log(require('./$S/anclas.json').total)" 2>/dev/null || echo 99999)
    echo "pasada $i: $n/$t fotogramas"; [ "$n" -ge "$t" ] && break
    u=$(ls "$S/public/frames/$SLUG" | tail -1); [ -n "$u" ] && rm -f "$S/public/frames/$SLUG/$u"
  done
  remotion render Tutorial "../tutoriales/$SLUG.mp4" --crf=18
  ffprobe -v error -show_entries format=duration,size -of csv=p=0 "tutoriales/$SLUG.mp4"
else
  echo "Uso: ./tutorial.sh prueba|final <slug>"; exit 1
fi
