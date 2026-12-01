# 4n4 Cloud — Dockerfile "ligero" para el Space plantilla de Hugging Face.
# Solo necesitas este archivo + README.md (con sdk: docker y app_port: 5678) en el Space:
# al construir, descarga space/ desde GitHub. Para actualizar el Space: "Factory rebuild".
# Mantener los ENV sincronizados con space/Dockerfile.

ARG N8N_VERSION=2.49.9

FROM alpine/git:latest AS fuente
ARG REPO=https://github.com/amadevss/4n4-cloud.git
ARG REF=main
RUN git clone --depth 1 --branch "${REF}" "${REPO}" /src

FROM n8nio/n8n:${N8N_VERSION}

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

COPY --from=fuente --chown=node:node /src/space/workflows /opt/n4/workflows
COPY --from=fuente --chown=node:node /src/space/entrypoint.sh /src/space/bootstrap.mjs /src/space/plantilla.mjs /opt/n4/

EXPOSE 5678

ENTRYPOINT ["tini", "--", "/bin/sh", "/opt/n4/entrypoint.sh"]
