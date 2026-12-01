# 4n4 Cloud — plantilla de n8n para Spaces de Hugging Face (sdk: docker)
#
# Imagen oficial verificada (n8n-io/n8n, docker/images/n8n/Dockerfile @ n8n@2.49.9):
#   - Base Alpine (n8nio/base sobre dhi.io/node alpine3.24), sin apk (apk-tools se elimina).
#   - tini instalado como paquete Alpine (en el PATH), USER node (uid 1000),
#     ENTRYPOINT ["tini", "--", "/docker-entrypoint.sh"], n8n en /usr/local/bin/n8n.
# Por eso no instalamos paquetes: todo lo nuestro usa solo node y sh.

ARG N8N_VERSION=2.49.9
FROM n8nio/n8n:${N8N_VERSION}

# ── Valores fijos (ver docs/CONTRATO.md, "Contrato del Space") ──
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
    N8N_PORT=5678 \
    N8N_LISTEN_ADDRESS=0.0.0.0 \
    N8N_PROTOCOL=https \
    EXECUTIONS_DATA_PRUNE=true \
    EXECUTIONS_DATA_MAX_AGE=168 \
    GENERIC_TIMEZONE=America/Tijuana \
    TZ=America/Tijuana \
    N4_WORKFLOW_PACK=kgf \
    N4_PRECARGA=1

USER node

COPY --chown=node:node workflows /opt/n4/workflows
COPY --chown=node:node entrypoint.sh bootstrap.mjs plantilla.mjs /opt/n4/

EXPOSE 5678

# Se invoca con /bin/sh para no depender del bit de ejecución del archivo.
ENTRYPOINT ["tini", "--", "/bin/sh", "/opt/n4/entrypoint.sh"]
