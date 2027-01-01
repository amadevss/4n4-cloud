#!/bin/sh
# 4n4 Cloud — arranque del motor de n8n en Render (POSIX sh; la imagen solo trae busybox sh).
#
# Orden (secuencial, por la memoria del plan Free de 512 MB):
#   1. Sin base de datos → página informativa (modo plantilla).
#   2. Calcula URLs públicas y CSP.
#   3. Si N4_PRECARGA != 0 o N4_SYNC_CREDENCIALES != 0: bootstrap.mjs corre el CLI de n8n
#      (listar → importar flujos faltantes → importar credenciales) ANTES del servidor.
#      Mientras tanto sirve una página "Preparando…" en $PORT (healthz = 503).
#   4. Latido en segundo plano (cada 10 min GET https://<host>/healthz).
#   5. exec del entrypoint oficial (/docker-entrypoint.sh → exec n8n). tini es PID 1.

log() { echo "[4n4] $*"; }

N4_DIR=/opt/n4

# ── Puerto: Render indica el puerto con PORT; n8n escucha en N8N_PORT ──
case "${PORT:-}" in
  ''|*[!0-9]*) PORT=5678 ;;
esac
export PORT
export N8N_PORT="$PORT"

# ── Plantilla sin base de datos: página informativa en lugar de fallar ──
if [ -z "${DB_POSTGRESDB_HOST:-}" ]; then
  log "No hay datos de base de datos (DB_POSTGRESDB_HOST). Sirvo la página informativa de la plantilla."
  exec node "$N4_DIR/plantilla.mjs"
fi

# ── Host público: Render inyecta RENDER_EXTERNAL_HOSTNAME y RENDER_EXTERNAL_URL ──
HOST_PUBLICO="${RENDER_EXTERNAL_HOSTNAME:-}"
if [ -z "$HOST_PUBLICO" ] && [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  HOST_PUBLICO="${RENDER_EXTERNAL_URL#*://}"
  HOST_PUBLICO="${HOST_PUBLICO%%/*}"
fi
if [ -z "$HOST_PUBLICO" ] && [ -n "${SPACE_HOST:-}" ]; then
  HOST_PUBLICO="$SPACE_HOST"
fi
case "$HOST_PUBLICO" in
  *[!A-Za-z0-9.:-]*)
    log "El host público \"$HOST_PUBLICO\" no es válido; lo ignoro."
    HOST_PUBLICO=""
    ;;
esac

if [ -n "$HOST_PUBLICO" ]; then
  export N8N_HOST="$HOST_PUBLICO"
  export N8N_PROTOCOL=https
  export N8N_EDITOR_BASE_URL="https://$HOST_PUBLICO/"
  # n8n 2.x lee N8N_WEBHOOK_URL (WEBHOOK_URL está obsoleta y solo es respaldo).
  export N8N_WEBHOOK_URL="https://$HOST_PUBLICO/"
else
  log "Sin RENDER_EXTERNAL_HOSTNAME (¿ejecución local?): uso http://localhost:$PORT/ y cookies no seguras."
  export N8N_HOST=localhost
  export N8N_PROTOCOL=http
  export N8N_EDITOR_BASE_URL="http://localhost:$PORT/"
  export N8N_WEBHOOK_URL="http://localhost:$PORT/"
  export N8N_SECURE_COOKIE=false
  export N8N_SAMESITE_COOKIE=lax
fi

# ── Zona horaria: TZ sigue a GENERIC_TIMEZONE si la app la cambia ──
if [ -n "${GENERIC_TIMEZONE:-}" ]; then
  export TZ="$GENERIC_TIMEZONE"
fi

# ── CSP: permitir que la app de 4n4 Cloud muestre n8n en un iframe ──
# Formato verificado en @n8n/config (content-security-policy.js): JSON de directivas
# {"directiva": ["valor", ...]}; 'self' va entre comillas simples; los valores no
# pueden llevar ";" ni ",".
APP_URL="${N4_APP_URL:-}"
while [ -n "$APP_URL" ] && [ "${APP_URL%/}" != "$APP_URL" ]; do
  APP_URL="${APP_URL%/}"
done
case "$APP_URL" in
  "")
    export N8N_CONTENT_SECURITY_POLICY='{"frame-ancestors":["'"'"'self'"'"'"]}'
    ;;
  http://*|https://*)
    case "$APP_URL" in
      *[\;\,\ \"\'\\]*)
        log "N4_APP_URL tiene caracteres no válidos; solo permito 'self' en frame-ancestors."
        export N8N_CONTENT_SECURITY_POLICY='{"frame-ancestors":["'"'"'self'"'"'"]}'
        ;;
      *)
        export N8N_CONTENT_SECURITY_POLICY='{"frame-ancestors":["'"'"'self'"'"'","'"$APP_URL"'"]}'
        ;;
    esac
    ;;
  *)
    log "N4_APP_URL debe empezar con http:// o https://; solo permito 'self' en frame-ancestors."
    export N8N_CONTENT_SECURITY_POLICY='{"frame-ancestors":["'"'"'self'"'"'"]}'
    ;;
esac

PRECARGA="${N4_PRECARGA:-1}"
SYNC="${N4_SYNC_CREDENCIALES:-0}"
log "Motor 4n4: ${N8N_EDITOR_BASE_URL} (paquete: ${N4_WORKFLOW_PACK:-kgf}, precarga: $PRECARGA, credenciales: $SYNC)."

# ── 1) Preparación con el CLI de n8n, ANTES del servidor (nunca los dos a la vez) ──
if [ "$PRECARGA" != "0" ] || [ "$SYNC" != "0" ]; then
  node "$N4_DIR/bootstrap.mjs" &
  BOOT_PID=$!
  # Si Render detiene el contenedor a media preparación, terminamos el bootstrap.
  trap 'kill -TERM "$BOOT_PID" 2>/dev/null; wait "$BOOT_PID" 2>/dev/null; exit 143' TERM INT
  if ! wait "$BOOT_PID"; then
    log "Preparación incompleta; inicio n8n para conservar el acceso. Revisa los logs de precarga."
  fi
  trap - TERM INT
else
  log "N4_PRECARGA=0 y N4_SYNC_CREDENCIALES=0: no hay nada que preparar."
fi

# ── 2) Latido: evita que el servicio gratuito se duerma tras 15 min sin tráfico ──
# Un sh en segundo plano que sobrevive al exec (queda como hijo de n8n; tini limpia al salir).
# Solo despierta cada 10 min; la petición usa wget si existe, si no un node de un instante.
if [ -n "$HOST_PUBLICO" ] && [ "${N4_LATIDO:-1}" != "0" ]; then
  URL_LATIDO="https://$HOST_PUBLICO/healthz"
  log "Latido activo: GET $URL_LATIDO cada 10 minutos."
  (
    trap 'exit 0' TERM INT
    FALLOS=0
    while :; do
      sleep 600
      if command -v wget >/dev/null 2>&1; then
        wget -q -T 30 -O /dev/null "$URL_LATIDO" >/dev/null 2>&1
      else
        NODE_OPTIONS= node -e 'const c=new AbortController();setTimeout(()=>c.abort(),30000).unref();fetch(process.argv[1],{signal:c.signal}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))' "$URL_LATIDO" >/dev/null 2>&1
      fi
      if [ $? -eq 0 ]; then
        [ "$FALLOS" -gt 0 ] && echo "[4n4] Latido: $URL_LATIDO responde de nuevo."
        FALLOS=0
      else
        FALLOS=$((FALLOS + 1))
        echo "[4n4] Latido: sin respuesta correcta de $URL_LATIDO (intento $FALLOS)."
      fi
    done
  ) </dev/null &
else
  log "Sin host público (o N4_LATIDO=0): no inicio el latido."
fi

# ── 3) n8n en primer plano, igual que la imagen oficial ──
exec /docker-entrypoint.sh
