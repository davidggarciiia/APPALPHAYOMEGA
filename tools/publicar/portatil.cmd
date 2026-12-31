@echo off
rem Doble clic para volver a servir la app desde este ordenador. Antes hay que tener Docker abierto.
title Alpha y Omega - no cerrar esta ventana
cd /d "%~dp0..\.."
node tools\publicar\portatil.mjs servir --apk .tmp\portatil\alpha-omega.apk
echo.
echo Ya se puede cerrar esta ventana.
pause
