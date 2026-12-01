@echo off
rem 4n4 Cloud - Abrir n8n local (no cierres esta ventana mientras uses n8n)
rem Ing. Bryan Oliveros Perez - @ingbryanoliveros - bryanoliveros.com
setlocal
title 4n4 - n8n (no cierres esta ventana)
set "SCRIPT=%~dp0abrir-4n4.ps1"
if not exist "%SCRIPT%" set "SCRIPT=%LOCALAPPDATA%\4n4\abrir-4n4.ps1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT%"
echo.
pause
