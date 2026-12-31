# Presentación del 1 de enero de 2027 · lista de tareas

Límite: 08:00. Rama `mejoras/app-2026-12-27`. Se marca al comprobarlo, no al escribirlo.

## Lo que pidió David

1. [x] Mejorar toda la app: rendimiento, experiencia y diseño, contando con la copia de Codex.
2. [x] Últimos detalles y animaciones.
3. [x] Formulario como el de Instagram, más completo y con los mínimos toques (`/unete`).
4. [x] Apartado de leads para el entrenador.
5. [ ] App publicada y gratuita en Android (APK) e iPhone (desde el navegador).
6. [ ] Servidor MCP: entrenador y nutricionista lo gestionan todo desde su IA.
7. [ ] Vídeo tutorial narrado con Remotion que lo enseñe todo.

## Servidor MCP

- [x] Contratos, migración y SPEC-ia.md.
- [x] Acceso con la cuenta: OAuth, página de entrada, tokens propios, desconexión (19 pruebas).
- [x] Herramientas de clientes, ejercicios, planes, rutinas y sesiones.
- [x] Herramientas de dietas, seguimiento, leads, citas y bonos.
- [x] Pantalla «Conecta tu IA» en el perfil.
- [x] Revisión de seguridad (1 grave y 6 menores, corregidos).
- [x] Prueba con una IA de verdad contra la API local, como entrenador y como nutricionista.
- [ ] Corregir lo que encontró.
- [ ] La misma prueba contra la API publicada.
- [x] ADR 0008.

## Vídeo tutorial

- [ ] Guion, capturas reales de la app y montaje.
- [ ] Voz de ElevenLabs si hay clave; si no, voz generada en este ordenador.
- [ ] Capítulo de la IA, cuando la pantalla esté terminada.

## Publicación

- [x] Vídeos de ejercicios comprimidos para el almacenamiento gratuito.
- [x] Organización «Alpha & Omega» en Supabase (gratis).
- [ ] David: entrar en Supabase, generar la contraseña de la base y crear el proyecto.
- [ ] Conexión, certificado y S3 (David crea las dos claves).
- [ ] David: clave de Render y cuenta del entrenador (`SEED_ENTRENADOR_*`).
- [ ] `api.mjs comprobar` → `base` → `medios` → `servicio` → `demo`.
- [ ] Web con la API real en https://alphayomega.expo.app
- [ ] APK definitivo con descarga permanente dentro de la web.
- [ ] Actualización por internet con lo último (reanudar sesión, «Conecta tu IA»).
- [ ] Por la mañana: repetir `demo` para que «hoy» sea el día 1.
- [ ] Si a las 06:30 faltan claves: API desde el portátil con túnel, diciendo que no es producción.

## Comprobar en producción

- [ ] Entrar con las tres cuentas, sesión completa, foto, vídeo de ejercicio, lead desde `/unete`.
- [ ] Descarga del APK e instalación en iPhone desde `/descargar`.
- [ ] Conexión de una IA.

## Cierre

- [ ] Código en GitHub, vault y memoria al día.
- [ ] Resumen para David con lo que falta por decidir.
