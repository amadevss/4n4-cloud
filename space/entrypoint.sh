#!/bin/sh
# 4n4 Cloud — arranque del Space (POSIX sh).
# tini es PID 1 (ENTRYPOINT de la imagen); al final hacemos exec del entrypoint
# oficial (/docker-entrypoint.sh → exec n8n), así n8n recibe las señales de tini
# igual que en la imagen oficial.

log() { echo "[4n4] $*"; }

N4_DIR=/opt/n4

# ── Plantilla sin base de datos: página informativa en lugar de fallar ──
if [ -z "${DB_POSTGRESDB_HOST:-}" ]; then
  log "No hay secretos de base de datos (DB_POSTGRESDB_HOST). Este es el Space plantilla: sirvo la página informativa."
  exec node "$N4_DIR/plantilla.mjs"
fi

# ── URLs públicas a partir de SPACE_HOST (lo inyecta Hugging Face) ──
if [ -n "${SPACE_HOST:-}" ]; then
  export N8N_HOST="$SPACE_HOST"
  export N8N_PROTOCOL=https
  export N8N_EDITOR_BASE_URL="https://$SPACE_HOST/"
  # n8n 2.x lee N8N_WEBHOOK_URL (WEBHOOK_URL está obsoleta y solo es respaldo de producción).
  export N8N_WEBHOOK_URL="https://$SPACE_HOST/"
else
  log "SPACE_HOST vacío (¿ejecución local?): uso http://localhost:${N8N_PORT:-5678}/ y cookies no seguras."
  export N8N_HOST=localhost
  export N8N_PROTOCOL=http
  export N8N_EDITOR_BASE_URL="http://localhost:${N8N_PORT:-5678}/"
  export N8N_WEBHOOK_URL="http://localhost:${N8N_PORT:-5678}/"
  export N8N_SECURE_COOKIE=false
  export N8N_SAMESITE_COOKIE=lax
fi

# ── Zona horaria: TZ sigue a GENERIC_TIMEZONE si la variable del Space la cambia ──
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

log "Iniciando n8n en ${N8N_EDITOR_BASE_URL} (paquete: ${N4_WORKFLOW_PACK:-kgf}, precarga: ${N4_PRECARGA:-1})."

# ── Bootstrap en segundo plano (espera a n8n, importa flujos/credenciales, latido) ──
node "$N4_DIR/bootstrap.mjs" &

# ── n8n en primer plano, igual que la imagen oficial ──
exec /docker-entrypoint.sh
