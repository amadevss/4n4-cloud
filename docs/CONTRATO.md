# 4n4 Cloud — Contrato técnico (fuente de verdad)

Todos los textos visibles al usuario van en **español de México**. Marca: **4n4 Cloud**.
Créditos: "Ing. Bryan Oliveros Pérez · @ingbryanoliveros · bryanoliveros.com".

## Cambio de motor (dic 2026)

Hugging Face dejó de permitir Spaces Docker gratuitos (requieren PRO). **n8n ahora corre en Render** (plan Free: 512 MB RAM, se duerme tras 15 min sin tráfico, ~1 min en despertar, 750 h/mes por workspace). La base de datos sigue en el **Supabase del usuario**. Ya no hay OAuth de Hugging Face.

## Principio: sin base de datos propia

| Dónde | Qué |
|---|---|
| Cookie de Auth.js (JWT) | Sesión de Google |
| Cookie `n4_render` (JWE, httpOnly) | API key de Render que el usuario pega en el panel + ownerId/nombre del workspace |
| Cookie `n4_sb` (JWE, httpOnly) | access/refresh token OAuth de Supabase + expiración |
| Cookie `n4_claves` (JWE, httpOnly) | Claves opcionales (openai/anthropic/gemini) |
| Cookie `n4_tmp` (JWE, httpOnly, 1 h) | dbPass mientras se crea el proyecto Supabase |
| localStorage `4n4:estado:v1` | `EstadoDispositivo` (sin secretos) |
| Supabase del usuario, tabla `n4.estado` | `instancia`, `avances`, `secretos` (dbPass, encryptionKey), `bootstrap`, `latido` |
| Servicio Render del usuario (variables de entorno) | Configuración de n8n + claves opcionales |

Sincronización dispositivo ↔ `n4.estado`: por clave, gana la más reciente. La fila `secretos` NUNCA viaja al navegador.

## Variables de entorno de la app (Vercel)

| Variable | Obligatoria | Uso |
|---|---|---|
| `AUTH_SECRET` | sí | Auth.js y cifrado JWE de cookies |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | sí | Login con Google |
| `SUPABASE_OAUTH_CLIENT_ID`, `SUPABASE_OAUTH_CLIENT_SECRET` | sí | App OAuth de Supabase (Organizations: Read; Projects: Read+Write; Database: Read+Write) |
| `N4_APP_URL` | sí | URL pública de la app sin "/" final |
| `N4_REPO_URL` | no (`https://github.com/amadevss/4n4-cloud`) | Repo público desde el que Render construye `motor-n8n/` |
| `N4_REPO_RAMA` | no (`main`) | Rama |
| `N4_RENDER_REGION` | no (`oregon`) | Región del servicio |
| `N4_WORKFLOW_PACK` | no (`kgf`) | Paquete de flujos |
| `N4_SUPABASE_REGION` | no (`us-west-1`) | Región del proyecto Supabase |
| `N4_CORREOS_PERMITIDOS` | no | Correos o `@dominio` permitidos |

## Conexiones

- **Render (sin OAuth):** `POST /api/conectar/render` body `{apiKey}` → valida con `GET https://api.render.com/v1/owners` (Bearer). Si hay varios workspaces usa el primero de tipo `user` o acepta `{ownerId}` opcional. Guarda cookie `n4_render`. `POST /api/desconectar/render` borra la cookie. La API key se crea en Render → *Account Settings → API Keys*.
- **Supabase (OAuth, sin cambios):** `GET /api/conectar/supabase` → callback `/api/conectar/supabase/callback`.

## API del panel (sesión Google requerida; JSON `{ok:true,...}` o `RespuestaError`)

| Método y ruta | Descripción |
|---|---|
| `GET /api/cuentas` | `CuentasResp` (workspace y servicios de Render; organizaciones y proyectos de Supabase) |
| `POST /api/instalar/supabase`, `GET /api/instalar/supabase?ref=`, `POST /api/instalar/preparar-bd` | Sin cambios |
| `POST /api/instalar/servicio` body `{ref, contrasena, nombre?, apellido?}` | Lee `secretos`, pooler (puerto 5432), hash bcrypt, y crea en Render un **web_service** `4n4-n8n` (plan `free`, runtime `docker`, repo `N4_REPO_URL` rama `N4_REPO_RAMA`, `dockerContext: "motor-n8n"`, `dockerfilePath: "motor-n8n/Dockerfile"`, `healthCheckPath: "/healthz"`, región `N4_RENDER_REGION`, auto-deploy apagado) con las variables del motor. Si ya existe un servicio `4n4-n8n`, actualiza sus variables y lanza un deploy. Guarda `instancia`. Responde `{ok, serviceId, url}`. |
| `GET /api/instalar/servicio?serviceId=` | `{ok, etapa: EtapaServicio, enLinea, url, precargaCompleta}` (último deploy + `GET {url}/healthz`) |
| `GET /api/instancia` | `EstadoInstanciaResp` |
| `POST /api/instancia/despertar` | Supabase `INACTIVE` → restore; servicio suspendido → resume; dormido → `GET {url}/healthz` para despertarlo |
| `POST /api/instancia/reiniciar` | `POST /v1/services/{id}/restart` |
| `POST /api/instancia/contrasena` | Cambia `N8N_INSTANCE_OWNER_PASSWORD_HASH` y despliega |
| `POST /api/instancia/restaurar-ejemplos` | `N4_PRECARGA=1` y despliega |
| `POST/GET /api/claves`, `GET/PUT /api/estado-remoto`, `GET /api/exportar` | Sin cambios de forma; las claves se guardan como variables `VARIABLE_POR_PROVEEDOR` del servicio y además `N4_SYNC_CREDENCIALES=1` |

Cambiar variables en Render NO reinicia solo: tras actualizar variables, el backend llama `POST /v1/services/{id}/deploys`.
`precargaCompleta`: cuando n8n está en línea y existen todos los IDs del paquete en `n8n.workflow_entity`, el backend pone `N4_PRECARGA=0` (sin desplegar; aplica en el próximo arranque) y marca `bootstrap.precargaCompleta`. Igual para credenciales: si existen en `n8n.credentials_entity` los IDs de `ID_CREDENCIAL` de las claves configuradas → `N4_SYNC_CREDENCIALES=0`.

## Contrato del motor (`motor-n8n/`)

Imagen base `n8nio/n8n:2.49.9`. Render indica el puerto con `PORT`; el motor fija `PORT=5678` y `N8N_PORT=5678`.

**Variables que pone la app:** `DB_POSTGRESDB_HOST`, `DB_POSTGRESDB_PORT`, `DB_POSTGRESDB_USER`, `DB_POSTGRESDB_PASSWORD`, `DB_POSTGRESDB_DATABASE`, `N8N_ENCRYPTION_KEY`, `N8N_INSTANCE_OWNER_EMAIL`, `N8N_INSTANCE_OWNER_PASSWORD_HASH`, `N8N_INSTANCE_OWNER_FIRST_NAME`, `N8N_INSTANCE_OWNER_LAST_NAME`, `N4_APP_URL`, `N4_WORKFLOW_PACK`, `N4_PRECARGA`, `N4_SYNC_CREDENCIALES`, `GENERIC_TIMEZONE`, `PORT=5678`, opcionales `N4_OPENAI_API_KEY`, `N4_ANTHROPIC_API_KEY`, `N4_GEMINI_API_KEY`.

Valores fijos en la imagen: los mismos que antes (postgres esquema `n8n`, SSL, owner por env, cookies `none`+secure, `N8N_PROXY_HOPS=1`, diagnósticos apagados, poda 7 días) + `NODE_OPTIONS=--max-old-space-size=320` (ajustable) para caber en 512 MB.
El entrypoint calcula host/URLs desde `RENDER_EXTERNAL_HOSTNAME` (o `RENDER_EXTERNAL_URL`) que Render inyecta, con respaldo `SPACE_HOST` y localhost; CSP `frame-ancestors` con `N4_APP_URL`; `N8N_WEBHOOK_URL`.

**Arranque secuencial (por la memoria):** si `N4_PRECARGA != 0` o `N4_SYNC_CREDENCIALES != 0`, ANTES de arrancar n8n corre el CLI (listar → importar flujos faltantes → importar credenciales) y luego `exec` n8n. Nunca CLI y servidor a la vez. Latido: cada 10 min `GET https://$RENDER_EXTERNAL_HOSTNAME/healthz` para que el servicio gratuito no se duerma (≈720 h/mes, dentro de las 750).

IDs fijos de flujos y credenciales: `lib/paquetes.ts`.
