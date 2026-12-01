@echo off
rem 4n4 Cloud - Instalador local de n8n para Windows
rem Ing. Bryan Oliveros Perez - @ingbryanoliveros - bryanoliveros.com
setlocal
title Instalar 4n4
cd /d "%~dp0"
if not exist "%~dp0instalar-4n4.ps1" (
  echo.
  echo  No encuentro instalar-4n4.ps1
  echo  Primero extrae el ZIP: clic derecho sobre 4n4-windows.zip ^> "Extraer todo"
  echo  y luego da doble clic en "Instalar 4n4.bat" dentro de la carpeta extraida.
  echo.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar-4n4.ps1"
if errorlevel 1 (
  echo.
  echo  La instalacion no termino. Revisa los mensajes de arriba.
)
echo.
pause
