# Presentación del 1 de enero de 2027 · lista de tareas

Límite: 08:00. Rama `mejoras/app-2026-12-27`. Se marca al comprobarlo, no al escribirlo.

## Lo que pidió David

1. [x] Mejorar toda la app: rendimiento, experiencia y diseño, contando con la copia de Codex.
2. [x] Últimos detalles y animaciones.
3. [x] Formulario como el de Instagram, más completo y con los mínimos toques (`/unete`).
4. [x] Apartado de leads para el entrenador.
5. [x] App publicada y gratuita en Android (APK) e iPhone (desde el navegador). La API es provisional.
6. [x] Servidor MCP: entrenador y nutricionista lo gestionan todo desde su IA.
7. [x] Vídeo tutorial narrado con Remotion que lo enseñe todo (4 min 9 s).

## Servidor MCP

- [x] Contratos, migración y SPEC-ia.md.
- [x] Acceso con la cuenta: OAuth, página de entrada, tokens propios, desconexión (19 pruebas).
- [x] Herramientas de clientes, ejercicios, planes, rutinas y sesiones.
- [x] Herramientas de dietas, seguimiento, leads, citas y bonos.
- [x] Pantalla «Conecta tu IA» en el perfil.
- [x] Revisión de seguridad (1 grave y 6 menores, corregidos).
- [x] Prueba con una IA de verdad contra la API local, como entrenador y como nutricionista.
- [x] Corregir lo que encontró.
- [x] La misma prueba contra la API publicada: diez encargos, y corregido lo que encontró.
- [x] ADR 0008.

## Vídeo tutorial

- [x] Guion, capturas reales de la app y montaje.
- [x] Voz generada en este ordenador: no hay clave de ElevenLabs, y su plan gratuito no permite uso comercial.
- [x] Capítulo de la IA.
- [ ] Escucharlo entero una vez: la voz solo se ha comprobado transcribiéndola.

## Publicación

- [x] Vídeos de ejercicios comprimidos para el almacenamiento gratuito.
- [x] Organización «Alpha & Omega» en Supabase (gratis).
- [x] David: entrar en Supabase y crear el proyecto (`alphayomega-fra`, en Irlanda).
- [x] Claves S3 puestas; figuras y vídeos subidos a Supabase y comprobados.
- [ ] David: contraseña de la base y certificado, en `.env.produccion`.
- [ ] David: clave de Render y cuenta del entrenador (`SEED_ENTRENADOR_*`).
- [ ] `api.mjs comprobar` → `base` → `medios` → `servicio` → `demo`.
- [x] Web en https://alphayomega.expo.app
- [x] APK con descarga permanente dentro de la web, firmado como el anterior.
- [x] Actualización por internet con lo último (reanudar sesión, «Conecta tu IA»).
- [x] Demostración sembrada con fecha del día 1.
- [x] Sin claves de Supabase ni Render: API provisional desde el portátil, con túnel (`portatil.mjs`).
- [ ] Pasar la API a Supabase y Render, y volver a publicar la web y la app con su dirección.

## Comprobar en producción

- [x] Por internet: las tres cuentas, foto, vídeos de ejercicios y lead desde `/unete` hasta la bandeja.
- [x] Sesión completa hasta el aviso del entrenador, con el mismo código y una copia de la base.
- [x] Descarga del APK desde `/descargar`, idéntica al archivo compilado.
- [x] Recorrido del plan: el entrenador lo publica y el cliente ve cuándo empieza.
- [x] Doce visitas nuevas a la vez desde la misma red: entran todas.
- [ ] Instalación y uso en un Android y un iPhone físicos.
- [x] Conexión con las herramientas de la IA, como entrenador y como nutricionista.
- [ ] Conexión desde una cuenta real de Claude.

## Cierre

- [x] Código en GitHub, vault y memoria al día.
- [x] Resumen para David con lo que falta por decidir.
