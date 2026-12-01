# =====================================================================
#  4n4 Cloud - Instalador local para Windows (sin permisos de administrador)
#  Ing. Bryan Oliveros Perez · @ingbryanoliveros · bryanoliveros.com
#
#  Que hace:
#    1. Descarga Node.js portable (LTS, x64) desde nodejs.org y verifica su SHA256.
#    2. Instala n8n (version fija) en %LOCALAPPDATA%\4n4\app con el npm portable.
#    3. Copia los flujos de ejemplo y los scripts "Abrir" / "Desinstalar".
#    4. Crea el acceso directo "Abrir 4n4" en el Escritorio.
#
#  Todo queda en %LOCALAPPDATA%\4n4 (solo para este usuario de Windows).
#  Volver a ejecutarlo = actualizar. NUNCA toca la carpeta "datos" (tus flujos).
# =====================================================================

$ErrorActionPreference = 'Stop'
$ProgressPreference    = 'SilentlyContinue'   # acelera Invoke-WebRequest en PowerShell 5.1

# ---------------- Configuracion ----------------
$N8N_VERSION        = '2.49.9'      # n8n 2.49.x pide Node >= 24 (npm view n8n@2.49.9 engines)
$NODE_MAJOR         = 24            # Linea LTS probada con n8n 2.49 (tiene binarios de isolated-vm para Windows x64)
$NODE_FALLBACK      = 'v24.20.0'    # Si no se puede leer index.json, se usa esta version
$NODE_FALLBACK_SHA  = '6cac9ffbca8f6a47091e4b5c772e0606049c3871cb67d900c0cedde630e545ba'  # node-v24.20.0-win-x64.zip
$PAQUETE            = 'kgf'

$Base     = Join-Path $env:LOCALAPPDATA '4n4'
$NodeDir  = Join-Path $Base 'node'
$AppDir   = Join-Path $Base 'app'
$Datos    = Join-Path $Base 'datos'
$Flujos   = Join-Path $Base "flujos\$PAQUETE"
$Cache    = Join-Path $Base 'cache'
$Origen   = $PSScriptRoot

# ---------------- Utilidades de mensajes ----------------
function Paso($texto)  { Write-Host ''; Write-Host "==> $texto" -ForegroundColor Cyan }
function Bien($texto)  { Write-Host "    [OK] $texto" -ForegroundColor Green }
function Info($texto)  { Write-Host "    $texto" }
function Aviso($texto) { Write-Host "    [!] $texto" -ForegroundColor Yellow }
function Falla($texto) {
  Write-Host ''
  Write-Host "    [X] $texto" -ForegroundColor Red
  Write-Host '    Si el problema sigue, toma captura de esta ventana y enviala a tu instructor.' -ForegroundColor Red
  exit 1
}

# TLS 1.2 y proxy del sistema (redes de oficina)
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
try { [System.Net.WebRequest]::DefaultWebProxy.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials } catch { }

Clear-Host
Write-Host '============================================================' -ForegroundColor Magenta
Write-Host '   4n4 Cloud - Instalador de n8n en tu computadora'           -ForegroundColor Magenta
Write-Host '   Ing. Bryan Oliveros Perez · bryanoliveros.com'             -ForegroundColor Magenta
Write-Host '============================================================' -ForegroundColor Magenta
Info "Se instalara en: $Base"
Info 'No necesitas permisos de administrador. Tarda de 5 a 15 minutos segun tu internet.'

# ---------------- 0. Cerrar n8n si estaba abierto ----------------
$abiertos = Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($NodeDir, [StringComparison]::OrdinalIgnoreCase) }
if ($abiertos) {
  Paso 'n8n esta abierto; lo cierro para poder actualizar'
  $abiertos | Stop-Process -Force
  Start-Sleep -Seconds 2
  Bien 'n8n cerrado'
}

New-Item -ItemType Directory -Force -Path $Base, $Datos, $Cache | Out-Null

# ---------------- 1. Node.js portable ----------------
Paso 'Buscando la version LTS mas reciente de Node.js'
$version = $null
try {
  $indice = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing -TimeoutSec 30
  $candidata = $indice | Where-Object {
    $_.lts -and ($_.files -contains 'win-x64-zip') -and ([int]($_.version.TrimStart('v').Split('.')[0]) -eq $NODE_MAJOR)
  } | Select-Object -First 1
  if ($candidata) { $version = $candidata.version }
} catch {
  Aviso "No pude leer la lista de versiones de nodejs.org ($($_.Exception.Message))."
}
if (-not $version) {
  $version = $NODE_FALLBACK
  Aviso "Usare la version de respaldo $version."
}
Bien "Node.js $version"

$archivoVersion = Join-Path $NodeDir '4n4-version.txt'
$versionActual  = if (Test-Path $archivoVersion) { (Get-Content $archivoVersion -Raw).Trim() } else { '' }

if ($versionActual -eq $version -and (Test-Path (Join-Path $NodeDir 'node.exe'))) {
  Bien 'Node.js ya estaba instalado y al dia'
} else {
  $nombreZip = "node-$version-win-x64.zip"
  $urlBase   = "https://nodejs.org/dist/$version"
  $tmpZip    = Join-Path $env:TEMP $nombreZip

  Paso "Descargando Node.js ($nombreZip, ~35 MB)"
  try {
    Invoke-WebRequest -Uri "$urlBase/$nombreZip" -OutFile $tmpZip -UseBasicParsing
  } catch {
    Falla "No se pudo descargar Node.js. Revisa tu internet. Detalle: $($_.Exception.Message)"
  }

  Paso 'Verificando que la descarga no este danada (SHA256)'
  $esperado = $null
  try {
    $sumas = (Invoke-WebRequest -Uri "$urlBase/SHASUMS256.txt" -UseBasicParsing).Content
    foreach ($linea in ($sumas -split "`n")) {
      $partes = $linea.Trim() -split '\s+'
      if ($partes.Count -eq 2 -and $partes[1] -eq $nombreZip) { $esperado = $partes[0].ToLower() }
    }
  } catch { }
  if (-not $esperado -and $version -eq $NODE_FALLBACK) { $esperado = $NODE_FALLBACK_SHA }
  if (-not $esperado) { Falla 'No pude obtener la huella SHA256 oficial de Node.js. Intenta de nuevo mas tarde.' }
  $real = (Get-FileHash -Path $tmpZip -Algorithm SHA256).Hash.ToLower()
  if ($real -ne $esperado) {
    Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
    Falla 'La descarga de Node.js no coincide con la huella oficial. Vuelve a ejecutar el instalador.'
  }
  Bien 'Descarga verificada'

  Paso 'Descomprimiendo Node.js'
  $tmpDir = Join-Path $env:TEMP "4n4-node-$([guid]::NewGuid().ToString('N'))"
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::ExtractToDirectory($tmpZip, $tmpDir)
  $interior = Join-Path $tmpDir "node-$version-win-x64"
  if (Test-Path $NodeDir) { Remove-Item $NodeDir -Recurse -Force }
  Move-Item $interior $NodeDir
  Set-Content -Path $archivoVersion -Value $version -Encoding ASCII
  Remove-Item $tmpZip, $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
  Bien "Node.js listo en $NodeDir"
}

# A partir de aqui usamos SOLO el Node/npm portable
$env:Path             = "$NodeDir;$env:Path"
$env:npm_config_cache = $Cache
$env:npm_config_update_notifier = 'false'
$env:npm_config_fund  = 'false'
$env:npm_config_audit = 'false'
$Node = Join-Path $NodeDir 'node.exe'
$Npm  = Join-Path $NodeDir 'npm.cmd'

# ---------------- 2. n8n ----------------
$n8nPkg = Join-Path $AppDir 'node_modules\n8n\package.json'
$n8nActual = ''
if (Test-Path $n8nPkg) { $n8nActual = (Get-Content $n8nPkg -Raw | ConvertFrom-Json).version }

if ($n8nActual -eq $N8N_VERSION) {
  Paso "n8n $N8N_VERSION ya estaba instalado"
  Bien 'Sin cambios'
} else {
  Paso "Instalando n8n $N8N_VERSION (es la parte mas tardada, paciencia)"
  New-Item -ItemType Directory -Force -Path $AppDir | Out-Null
  $pkgJson = Join-Path $AppDir 'package.json'
  if (-not (Test-Path $pkgJson)) {
    Set-Content -Path $pkgJson -Encoding ASCII -Value '{ "name": "4n4-local", "private": true }'
  }
  Push-Location $AppDir
  $ErrorActionPreference = 'Continue'   # npm escribe avisos en stderr; no deben detener el script
  try {
    & $Npm install "n8n@$N8N_VERSION" --save-exact --no-audit --no-fund --loglevel=error
    $codigo = $LASTEXITCODE
  } finally {
    Pop-Location
    $ErrorActionPreference = 'Stop'
  }
  if ($codigo -ne 0 -or -not (Test-Path $n8nPkg)) {
    Falla 'npm no pudo instalar n8n. Revisa tu internet (o el antivirus/proxy de la oficina) y vuelve a intentar.'
  }
  Bien "n8n $N8N_VERSION instalado"
}

# ---------------- 3. Flujos de ejemplo y scripts ----------------
Paso 'Copiando flujos de ejemplo y accesos'
$origenFlujos = Join-Path $Origen "flujos\$PAQUETE"
if (-not (Test-Path $origenFlujos)) {
  # Si se ejecuta desde el repositorio (windows/), los flujos estan en ..\motor-n8n\workflows\<paquete>
  $origenFlujos = Join-Path $Origen "..\motor-n8n\workflows\$PAQUETE"
}
if (Test-Path $origenFlujos) {
  New-Item -ItemType Directory -Force -Path $Flujos | Out-Null
  Copy-Item -Path (Join-Path $origenFlujos '*.json') -Destination $Flujos -Force
  $n = (Get-ChildItem $Flujos -Filter *.json).Count
  Bien "$n flujos de ejemplo listos"
} else {
  Aviso 'No encontre la carpeta de flujos de ejemplo; n8n se instalara vacio.'
}

foreach ($archivo in @('Abrir 4n4.bat', 'abrir-4n4.ps1', 'Desinstalar 4n4.bat', 'desinstalar-4n4.ps1', 'LEEME.txt')) {
  $src = Join-Path $Origen $archivo
  if (Test-Path $src) {
    Copy-Item $src -Destination $Base -Force
    Unblock-File -Path (Join-Path $Base $archivo) -ErrorAction SilentlyContinue
  }
}
Set-Content -Path (Join-Path $Base '4n4-n8n-version.txt') -Value $N8N_VERSION -Encoding ASCII
Bien 'Scripts copiados'

# ---------------- 4. Accesos directos ----------------
Paso 'Creando el acceso directo "Abrir 4n4" en tu Escritorio'
try {
  $shell     = New-Object -ComObject WScript.Shell
  $escritorio = [Environment]::GetFolderPath('Desktop')   # respeta OneDrive
  $programas  = Join-Path ([Environment]::GetFolderPath('Programs')) '4n4'
  New-Item -ItemType Directory -Force -Path $programas | Out-Null

  $accesos = @(
    @{ Ruta = (Join-Path $escritorio 'Abrir 4n4.lnk');   Destino = 'Abrir 4n4.bat';       Desc = 'Abrir n8n (4n4 Cloud)' },
    @{ Ruta = (Join-Path $programas  'Abrir 4n4.lnk');   Destino = 'Abrir 4n4.bat';       Desc = 'Abrir n8n (4n4 Cloud)' },
    @{ Ruta = (Join-Path $programas  'Desinstalar 4n4.lnk'); Destino = 'Desinstalar 4n4.bat'; Desc = 'Desinstalar 4n4' }
  )
  foreach ($a in $accesos) {
    $lnk = $shell.CreateShortcut($a.Ruta)
    $lnk.TargetPath       = Join-Path $Base $a.Destino
    $lnk.WorkingDirectory = $Base
    $lnk.IconLocation     = "$Node,0"
    $lnk.Description      = $a.Desc
    $lnk.Save()
  }
  Bien 'Acceso directo creado (tambien en el menu Inicio, carpeta "4n4")'
} catch {
  Aviso "No pude crear el acceso directo: $($_.Exception.Message)"
  Info  "Puedes abrir n8n con: $Base\Abrir 4n4.bat"
}

# ---------------- Listo ----------------
Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host '   Listo. n8n quedo instalado en tu computadora.'             -ForegroundColor Green
Write-Host '   Para usarlo: doble clic en "Abrir 4n4" (Escritorio).'      -ForegroundColor Green
Write-Host '============================================================' -ForegroundColor Green
$resp = Read-Host '¿Quieres abrir n8n ahora? (S/N)'
if ($resp -match '^[sS]') {
  Start-Process -FilePath (Join-Path $Base 'Abrir 4n4.bat') -WorkingDirectory $Base
}
exit 0
