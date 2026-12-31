# Vídeo tutorial de la app

Remotion, con pantallas reales de la app y datos de ejemplo. Resultado: `salida/tutorial-alpha-omega.mp4`
(1920 × 1080, unos 4 minutos) y `salida/portada.png`. Ni las capturas, ni la voz, ni el vídeo van a Git.

## Cambiar algo

- **La voz:** con `ELEVENLABS_API_KEY` en `.env.produccion`, `npm run todo`. Sin clave usa Supertonic 3,
  que funciona en el propio ordenador. El camino de ElevenLabs no se ha probado con una clave real.
- **El texto:** `guion.mjs` y después `npm run todo`. Solo se vuelven a grabar las frases cambiadas.
- **Solo el montaje:** `npm run render`, unos 10 minutos.
- **Las pantallas:** `captura/`. Necesita la API y la web en marcha con la demostración recién cargada.

## Licencias

- **Voz:** Supertonic 3 (BigScience OpenRAIL-M). Permite uso comercial y obliga a decir que la voz es
  generada; el cierre del vídeo lo dice.
- **ElevenLabs:** su plan gratuito es solo para uso personal y con atribución. Para el negocio hace
  falta un plan de pago.
- **Música y efectos:** creados desde cero en `sonido/cama.py`.
- **Letra Archivo:** SIL Open Font License.
- **Remotion:** gratis para particulares y empresas de hasta tres personas; más allá, licencia de empresa.
