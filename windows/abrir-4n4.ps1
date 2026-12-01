# =====================================================================
#  4n4 Cloud - Abrir n8n local
#  Ing. Bryan Oliveros Perez · @ingbryanoliveros · bryanoliveros.com
#
#  1. Configura n8n para guardar todo en %LOCALAPPDATA%\4n4\datos.
#  2. La PRIMERA vez importa los flujos de ejemplo ANTES de arrancar n8n
#     (ver nota abajo) y deja la marca datos\.4n4-importado.
#  3. Arranca n8n en esta ventana y abre el navegador en http://localhost:5678
#
#  Nota tecnica sobre la importacion (n8n 2.49, SQLite):
#   - "n8n import:workflow" corre las migraciones de la base de datos. Una de ellas
#     crea un usuario "propietario" provisional (sin correo) con su proyecto personal.
#   - Los flujos importados quedan en ese proyecto. Cuando abres n8n por primera vez
#     y llenas la pantalla "Configura tu cuenta de propietario", n8n completa ESE
#     mismo usuario, asi que los flujos aparecen en tu lista.
#   - Importar con n8n apagado evita bloqueos de SQLite (SQLITE_BUSY).
# =====================================================================

$ErrorActionPreference = 'Stop'
$ProgressPreference    = 'SilentlyContinue'

$Base    = Join-Path $env:LOCALAPPDATA '4n4'
$NodeDir = Join-Path $Base 'node'
$Node    = Join-Path $NodeDir 'node.exe'
$N8n     = Join-Path $Base 'app\node_modules\n8n\bin\n8n'
$Datos   = Join-Path $Base 'datos'
$Flujos  = Join-Path $Base 'flujos\kgf'
$Marca   = Join-Path $Datos '.4n4-importado'
$Puerto  = 5678
$Url     = "http://localhost:$Puerto"       # lo que abre el navegador
$UrlLocal = "http://127.0.0.1:$Puerto"      # para revisar si ya responde (evita esperar a IPv6)

$Host.UI.RawUI.WindowTitle = '4n4 - n8n (no cierres esta ventana)'

if (-not (Test-Path $Node) -or -not (Test-Path $N8n)) {
  Write-Host 'No encuentro la instalacion de 4n4.' -ForegroundColor Red
  Write-Host 'Ejecuta primero "Instalar 4n4.bat" (viene en el ZIP que descargaste).'
  exit 1
}

# ---------------- Variables de entorno de n8n ----------------
$env:Path                         = "$NodeDir;$env:Path"
$env:N8N_USER_FOLDER              = $Datos            # n8n crea datos\.n8n (base SQLite, llave de cifrado)
$env:GENERIC_TIMEZONE             = 'America/Tijuana'
$env:TZ                           = 'America/Tijuana'
$env:N8N_DIAGNOSTICS_ENABLED      = 'false'
$env:N8N_PERSONALIZATION_ENABLED  = 'false'
$env:N8N_VERSION_NOTIFICATIONS_ENABLED = 'false'      # la version la controla el instalador de 4n4
$env:N8N_PORT                     = "$Puerto"
$env:N8N_HOST                     = 'localhost'
$env:N8N_LISTEN_ADDRESS           = '127.0.0.1'       # solo esta computadora (no se expone a la red de la oficina)
New-Item -ItemType Directory -Force -Path $Datos | Out-Null

# ---------------- Ya estaba abierto? ----------------
function Esta-EnLinea {
  try {
    $r = Invoke-WebRequest -Uri "$UrlLocal/healthz" -UseBasicParsing -TimeoutSec 2
    return ($r.StatusCode -eq 200)
  } catch { return $false }
}
if (Esta-EnLinea) {
  Write-Host 'n8n ya esta abierto. Abro tu navegador...' -ForegroundColor Green
  Start-Process $Url
  Start-Sleep -Seconds 3
  exit 0
}

# ---------------- Importar flujos de ejemplo (solo la primera vez) ----------------
if (-not (Test-Path $Marca) -and (Test-Path $Flujos) -and (Get-ChildItem $Flujos -Filter *.json)) {
  Write-Host ''
  Write-Host '==> Primera vez: cargando los flujos de ejemplo (1 a 2 minutos)...' -ForegroundColor Cyan
  $ErrorActionPreference = 'Continue'   # n8n escribe su bitacora en stderr
  & $Node $N8n import:workflow --separate "--input=$Flujos"
  $codigo = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  if ($codigo -eq 0) {
    Set-Content -Path $Marca -Value (Get-Date -Format o) -Encoding ASCII
    Write-Host '    [OK] Flujos de ejemplo cargados' -ForegroundColor Green
  } else {
    Write-Host '    [!] No se pudieron cargar los ejemplos; lo intentare la proxima vez.' -ForegroundColor Yellow
    Write-Host '        Tambien puedes importarlos a mano en n8n: menu ... > Import from File,' -ForegroundColor Yellow
    Write-Host "        desde la carpeta $Flujos" -ForegroundColor Yellow
  }
}

# ---------------- Abrir el navegador cuando n8n este listo ----------------
# Un proceso aparte revisa cada 2 s (maximo 3 min) y abre el navegador.
# Se revisa /rest/settings y no solo /healthz: en n8n 2.49 /healthz responde "ok"
# unos segundos ANTES de que la interfaz y la API esten listas.
$null = Start-Job -ArgumentList $Url, $UrlLocal -ScriptBlock {
  param($u, $local)
  for ($i = 0; $i -lt 90; $i++) {
    try {
      $r = Invoke-WebRequest -Uri "$local/rest/settings" -UseBasicParsing -TimeoutSec 2
      if ($r.StatusCode -eq 200) { Start-Process $u; return }
    } catch { }
    Start-Sleep -Seconds 2
  }
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Magenta
Write-Host '   4n4 Cloud - n8n en tu computadora'                         -ForegroundColor Magenta
Write-Host ''
Write-Host '   NO CIERRES ESTA VENTANA MIENTRAS USES n8n.'                -ForegroundColor Yellow
Write-Host "   Tu navegador se abrira solo en $Url"
Write-Host '   Para apagar n8n: cierra esta ventana (o presiona Ctrl+C).'
Write-Host '   La primera vez n8n te pedira crear tu cuenta de propietario:'
Write-Host '   es local, solo vive en esta computadora.'
Write-Host '============================================================' -ForegroundColor Magenta
Write-Host ''

$ErrorActionPreference = 'Continue'
& $Node $N8n start
Write-Host ''
Write-Host 'n8n se detuvo. Ya puedes cerrar esta ventana.' -ForegroundColor Yellow
Get-Job | Remove-Job -Force -ErrorAction SilentlyContinue
