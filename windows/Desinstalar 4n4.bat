@echo off
rem 4n4 Cloud - Desinstalar n8n local
rem Ing. Bryan Oliveros Perez - @ingbryanoliveros - bryanoliveros.com
rem Se copia el script a TEMP porque la carpeta de 4n4 se va a borrar.
setlocal
title Desinstalar 4n4
set "SCRIPT=%~dp0desinstalar-4n4.ps1"
if not exist "%SCRIPT%" set "SCRIPT=%LOCALAPPDATA%\4n4\desinstalar-4n4.ps1"
copy /y "%SCRIPT%" "%TEMP%\4n4-desinstalar.ps1" >nul
cd /d "%TEMP%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\4n4-desinstalar.ps1" & echo. & pause & del "%TEMP%\4n4-desinstalar.ps1" >nul 2>&1 & exit /b
