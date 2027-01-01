# 4n4 Cloud — motor de n8n para un web service gratuito de Render (runtime docker).
#
# Render construye esta imagen desde el repositorio público con
#   dockerContext: "motor-n8n"   dockerfilePath: "motor-n8n/Dockerfile"
#
# Imagen oficial verificada (n8n-io/n8n, docker/images/n8n/Dockerfile @ n8n@2.49.9):
#   - Base n8nio/base (DHI Alpine 3.24, Node 26), sin apk (apk-tools se elimina) y solo
#     busybox-binsh: no contamos con wget/curl; todo lo nuestro usa sh y node.
#   - tini en el PATH, USER node (uid 1000), n8n en /usr/local/bin/n8n,
#     ENTRYPOINT ["tini", "--", "/docker-entrypoint.sh"].

ARG N8N_VERSION=2.49.9
FROM n8nio/n8n:${N8N_VERSION}

# ── Valores fijos (docs/CONTRATO.md, "Contrato del motor") ──
ENV DB_TYPE=postgresdb \
    DB_POSTGRESDB_SCHEMA=n8n \
    DB_POSTGRESDB_SSL_ENABLED=true \
    DB_POSTGRESDB_SSL_REJECT_UNAUTHORIZED=false \
    N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true \
    N8N_SECURE_COOKIE=true \
    N8N_SAMESITE_COOKIE=none \
    N8N_PROXY_HOPS=1 \
    N8N_DIAGNOSTICS_ENABLED=false \
    N8N_PERSONALIZATION_ENABLED=false \
    PORT=5678 \
    N8N_PORT=5678 \
    N8N_LISTEN_ADDRESS=0.0.0.0 \
    N8N_PROTOCOL=https \
    EXECUTIONS_DATA_PRUNE=true \
    EXECUTIONS_DATA_MAX_AGE=168 \
    GENERIC_TIMEZONE=America/Tijuana \
    TZ=America/Tijuana \
    N4_WORKFLOW_PACK=kgf \
    N4_PRECARGA=1 \
    N4_SYNC_CREDENCIALES=0

# ── Ajustes para caber en 512 MB (plan Free de Render) ──
# Nombres verificados en @n8n/config 2.47.1 y n8n@2.49.9 (dist/):
#  - NODE_OPTIONS: tope del heap de V8 del proceso principal (y del CLI de la precarga).
#    320 MB de heap + ~100 MB fuera del heap (código, buffers, isolated-vm) + el runner
#    de JS dejan margen bajo 512 MB. Si Render reporta "Out of memory", bájalo a 288.
#  - El runner de JS (proceso aparte que ejecuta los nodos Code) NO hereda NODE_OPTIONS:
#    n8n le pasa N8N_RUNNERS_MAX_OLD_SPACE_SIZE. En 2.x siempre arranca (modo internal);
#    el de Python se omite solo porque la imagen no trae python3.
#  - N8N_CONCURRENCY_PRODUCTION_LIMIT: máximo de ejecuciones de producción a la vez
#    (formularios, chat, webhooks); las demás esperan en cola en lugar de agotar la RAM.
#    Una a la vez por defecto en Free; configurar conscientemente si hay más recursos.
#  - Avisos de versión, banners dinámicos y del programa de contratación: peticiones y
#    temporizadores que no aportan nada en la capacitación.
#  - Paquetes de comunidad: el disco de Render es efímero (se perderían al reiniciar).
#  - Se siguen guardando TODAS las ejecuciones (el panel las cuenta); solo se podan a los
#    7 días o al pasar de 2000 para no llenar el Supabase gratuito.
ENV NODE_OPTIONS=--max-old-space-size=320 \
    N8N_RUNNERS_MAX_OLD_SPACE_SIZE=80 \
    N8N_RUNNERS_MAX_CONCURRENCY=1 \
    N8N_CONCURRENCY_PRODUCTION_LIMIT=1 \
    N8N_VERSION_NOTIFICATIONS_ENABLED=false \
    N8N_DYNAMIC_BANNERS_ENABLED=false \
    N8N_HIRING_BANNER_ENABLED=false \
    N8N_COMMUNITY_PACKAGES_ENABLED=false \
    N8N_PUBLIC_API_SWAGGERUI_DISABLED=true \
    EXECUTIONS_DATA_PRUNE_MAX_COUNT=2000

USER node

COPY --chown=node:node workflows /opt/n4/workflows
COPY --chown=node:node entrypoint.sh bootstrap.mjs plantilla.mjs /opt/n4/

EXPOSE 5678

# Se invoca con /bin/sh para no depender del bit de ejecución del archivo.
ENTRYPOINT ["tini", "--", "/bin/sh", "/opt/n4/entrypoint.sh"]
