# =====================================================================
#  4n4 Cloud - Desinstalar n8n local
#  Ing. Bryan Oliveros Perez · @ingbryanoliveros · bryanoliveros.com
#
#  Borra Node.js portable, n8n, flujos de ejemplo y accesos directos.
#  La carpeta "datos" (TUS flujos, credenciales e historial) solo se borra
#  si escribes BORRAR; antes se guarda un respaldo en tu Escritorio.
# =====================================================================

$ErrorActionPreference = 'Stop'

$Base    = Join-Path $env:LOCALAPPDATA '4n4'
$NodeDir = Join-Path $Base 'node'
$Node    = Join-Path $NodeDir 'node.exe'
$N8n     = Join-Path $Base 'app\node_modules\n8n\bin\n8n'
$Datos   = Join-Path $Base 'datos'

Write-Host '============================================================' -ForegroundColor Magenta
Write-Host '   4n4 Cloud - Desinstalar n8n de esta computadora'          -ForegroundColor Magenta
Write-Host '============================================================' -ForegroundColor Magenta

if (-not (Test-Path $Base)) {
  Write-Host 'No hay nada que desinstalar: 4n4 no esta instalado.'
  exit 0
}

$ok = Read-Host '¿Seguro que quieres desinstalar 4n4? (S/N)'
if ($ok -notmatch '^[sS]') { Write-Host 'Cancelado. No se borro nada.'; exit 0 }

# 1. Cerrar n8n si esta abierto
Get-Process -Name node -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -and $_.Path.StartsWith($NodeDir, [StringComparison]::OrdinalIgnoreCase) } |
  Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# 2. Preguntar por los datos del usuario
$borrarDatos = $false
if (Test-Path $Datos) {
  Write-Host ''
  Write-Host 'La carpeta "datos" guarda TUS flujos, credenciales e historial:' -ForegroundColor Yellow
  Write-Host "   $Datos"
  Write-Host 'Si la conservas, al reinstalar 4n4 todo seguira ahi.'
  $r = Read-Host 'Escribe BORRAR para eliminarla tambien, o solo presiona Enter para conservarla'
  $borrarDatos = ($r -ceq 'BORRAR')
}

# 3. Respaldo de flujos en el Escritorio antes de borrar datos
if ($borrarDatos -and (Test-Path $Node) -and (Test-Path $N8n)) {
  $escritorio = [Environment]::GetFolderPath('Desktop')
  $respaldo   = Join-Path $escritorio ("4n4-respaldo-{0}.json" -f (Get-Date -Format 'yyyy-MM-dd'))
  Write-Host ''
  Write-Host "Guardando un respaldo de tus flujos en: $respaldo" -ForegroundColor Cyan
  $env:Path            = "$NodeDir;$env:Path"
  $env:N8N_USER_FOLDER = $Datos
  $ErrorActionPreference = 'Continue'
  & $Node $N8n export:workflow --all "--output=$respaldo"
  $ErrorActionPreference = 'Stop'
  if (-not (Test-Path $respaldo)) {
    Write-Host 'No se pudo crear el respaldo (quiza no tenias flujos).' -ForegroundColor Yellow
    $r2 = Read-Host '¿Borrar los datos de todos modos? (S/N)'
    if ($r2 -notmatch '^[sS]') { $borrarDatos = $false }
  }
}

# 4. Borrar
$aBorrar = @('node', 'app', 'cache', 'flujos', 'abrir-4n4.ps1', 'Abrir 4n4.bat', 'instalar-4n4.ps1',
             'desinstalar-4n4.ps1', 'Desinstalar 4n4.bat', 'LEEME.txt', '4n4-n8n-version.txt')
foreach ($item in $aBorrar) {
  $ruta = Join-Path $Base $item
  if (Test-Path $ruta) { Remove-Item $ruta -Recurse -Force -ErrorAction SilentlyContinue }
}
if ($borrarDatos) { Remove-Item $Datos -Recurse -Force -ErrorAction SilentlyContinue }

$escritorio = [Environment]::GetFolderPath('Desktop')
Remove-Item (Join-Path $escritorio 'Abrir 4n4.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path ([Environment]::GetFolderPath('Programs')) '4n4') -Recurse -Force -ErrorAction SilentlyContinue

# Si la carpeta quedo vacia, tambien se borra
if ((Test-Path $Base) -and -not (Get-ChildItem $Base -Force)) { Remove-Item $Base -Force }

Write-Host ''
Write-Host 'Listo. 4n4 se desinstalo.' -ForegroundColor Green
if (-not $borrarDatos -and (Test-Path $Datos)) {
  Write-Host "Tus datos siguen en: $Datos"
}
exit 0
