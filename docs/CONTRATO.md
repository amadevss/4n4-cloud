# 4n4 Cloud — Contrato técnico (fuente de verdad)

Todos los textos visibles al usuario van en **español de México**. Marca: **4n4 Cloud**.
Créditos: "Ing. Bryan Oliveros Pérez · @ingbryanoliveros · bryanoliveros.com".

## Principio: sin base de datos propia

4n4 Cloud es un panel/instalador **sin estado en servidor**. Nada se guarda en una BD del dueño de la app.

| Dónde | Qué |
|---|---|
| Cookie de Auth.js (JWT) | Sesión de Google |
| Cookie `n4_hf` (JWE cifrado con AUTH_SECRET, httpOnly) | Token OAuth de Hugging Face + username |
| Cookie `n4_sb` (JWE, httpOnly) | access/refresh token OAuth de Supabase + expiración |
| Cookie `n4_claves` (JWE, httpOnly) | Claves opcionales (openai/anthropic/gemini). Opcionales. |
| Cookie `n4_tmp` (JWE, httpOnly, 1 h) | dbPass mientras se crea el proyecto Supabase (antes de poder guardarlo en su BD) |
| localStorage `4n4:estado:v1` | `EstadoDispositivo` (sin secretos): cuentas, instancia, avances |
| Supabase del usuario, tabla `n4.estado` | Copia remota: `instancia`, `avances`, `secretos` (dbPass, encryptionKey), `bootstrap`, `latido` |
| Space HF del usuario (secretos/variables) | Configuración de n8n + claves opcionales |

Sincronización dispositivo ↔ `n4.estado`: por clave, gana `actualizadoEn` más reciente.
La fila `secretos` NUNCA viaja al navegador.

## Variables de entorno de la app (Vercel)

| Variable | Obligatoria | Uso |
|---|---|---|
| `AUTH_SECRET` | sí | Auth.js y cifrado JWE de cookies (`npx auth secret`) |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | sí | Login con Google |
| `HF_CLIENT_ID`, `HF_CLIENT_SECRET` | sí | App OAuth de Hugging Face (scopes: `openid profile email manage-repos`) |
| `SUPABASE_OAUTH_CLIENT_ID`, `SUPABASE_OAUTH_CLIENT_SECRET` | sí | App OAuth de Supabase (Organizations: Read; Projects: Read+Write; Database: Read+Write) |
| `N4_APP_URL` | sí | URL pública de la app, sin "/" final (redirects OAuth y CSP frame-ancestors) |
| `N4_TEMPLATE_SPACE` | sí | Space plantilla pública, p. ej. `bryanoliveros/4n4-n8n-plantilla` |
| `N4_WORKFLOW_PACK` | no (`kgf`) | Paquete de flujos a precargar |
| `N4_SUPABASE_REGION` | no (`us-west-1`) | Región del proyecto nuevo |
| `N4_CORREOS_PERMITIDOS` | no | Lista separada por comas de correos o `@dominio.com` que pueden entrar. Vacío = cualquiera |

## Rutas OAuth

- `GET /api/conectar/hf` → redirige a `https://huggingface.co/oauth/authorize` (PKCE S256 + state en cookie temporal). Callback: `GET /api/conectar/hf/callback` → token en `https://huggingface.co/oauth/token` → guarda cookie `n4_hf` → redirige a `/panel?conectado=hf`.
- `GET /api/conectar/supabase` → `https://api.supabase.com/v1/oauth/authorize` (response_type=code, PKCE, state). Callback `GET /api/conectar/supabase/callback` → `POST https://api.supabase.com/v1/oauth/token` (Basic auth client_id:secret, form-urlencoded) → cookie `n4_sb` → `/panel?conectado=supabase`. Refrescar con `grant_type=refresh_token` cuando falten <2 min.
- `POST /api/desconectar/hf`, `POST /api/desconectar/supabase` → borran cookie.
- Redirect URIs a registrar: `${N4_APP_URL}/api/conectar/hf/callback`, `${N4_APP_URL}/api/conectar/supabase/callback`, `${N4_APP_URL}/api/auth/callback/google`.

## API del panel (todas requieren sesión Google; responden JSON `{ok:true,...}` o `RespuestaError`)

| Método y ruta | Descripción |
|---|---|
| `GET /api/cuentas` | `CuentasResp` (whoami-v2 de HF, lista de Spaces del usuario; organizaciones y proyectos de Supabase) |
| `POST /api/instalar/supabase` body `{orgSlug?}` | Si existe proyecto llamado `4n4-n8n` en sus orgs → lo reutiliza (`{ok, ref, reutilizado:true}`). Si no, crea uno (`db_pass` aleatorio de 24+ caracteres guardado en cookie `n4_tmp`; `region_selection: {type:"specific", code: N4_SUPABASE_REGION}`). Error `limite_proyectos` si ya tiene 2 activos. |
| `GET /api/instalar/supabase?ref=` | `{ok, estado}` (status del proyecto: `ACTIVE_HEALTHY` = listo) |
| `POST /api/instalar/preparar-bd` body `{ref}` | Vía `POST /v1/projects/{ref}/database/query`: crea esquemas `n8n` y `n4`, tabla `n4.estado(clave text primary key, valor jsonb not null, actualizado_en timestamptz default now())`, guarda fila `secretos` (dbPass de cookie `n4_tmp` + encryptionKey nueva) si no existe. Si el proyecto se reutilizó y ya hay `secretos`, los conserva. |
| `POST /api/instalar/space` body `{ref, contrasena, nombre?, apellido?}` | Lee `secretos` por SQL, obtiene pooler (`GET /v1/projects/{ref}/config/database/pooler`, usar `db_host`, `db_user`, `db_name` y **puerto 5432 = modo sesión**), hashea la contraseña con bcrypt (10 rondas) y duplica `N4_TEMPLATE_SPACE` a `{hfUser}/4n4-n8n` (`POST https://huggingface.co/api/spaces/{from}/duplicate` con `{repository, visibility:"public", hardware:"cpu-basic", secrets:[...], variables:[...]}`). Si el Space ya existe, actualiza sus secretos y lo reinicia. Guarda fila `instancia`. Responde `{ok, spaceId, url}`. Contraseña: mínimo 8 caracteres, 1 número y 1 mayúscula. |
| `GET /api/instalar/space?spaceId=` | `{ok, etapa: EtapaSpace, enLinea}` (runtime en `GET https://huggingface.co/api/spaces/{id}/runtime`; `enLinea` = `GET {url}/healthz` responde 200) |
| `GET /api/instancia` | `EstadoInstanciaResp` (etapa del Space, estado Supabase y métricas n8n por SQL sobre esquema `n8n`) |
| `POST /api/instancia/despertar` | Si Supabase `INACTIVE` → `POST /v1/projects/{ref}/restore`; si Space `SLEEPING/PAUSED/STOPPED` → `POST https://huggingface.co/api/spaces/{id}/restart` |
| `POST /api/instancia/reiniciar` | Reinicia el Space |
| `POST /api/instancia/contrasena` body `{contrasena}` | Nuevo hash → secreto `N8N_INSTANCE_OWNER_PASSWORD_HASH` (HF reinicia el Space) |
| `POST /api/instancia/restaurar-ejemplos` | Pone variable `N4_PRECARGA=1` (reimporta los ejemplos que falten al reiniciar) |
| `POST /api/claves` body `{openai?, anthropic?, gemini?}` | Valores no vacíos: guarda en cookie `n4_claves` y como secreto del Space (`SECRETO_HF_POR_PROVEEDOR`). Cadena vacía = eliminar. Responde `{ok, configuradas:{openai:boolean,...}}`. Nunca devuelve valores. |
| `GET /api/claves` | `{ok, configuradas}` |
| `GET /api/estado-remoto` | `{ok, instancia?, avances?, actualizadoEn?}` desde `n4.estado` |
| `PUT /api/estado-remoto` body `{clave:"avances"|"instancia", valor, actualizadoEn}` | upsert si es más reciente |
| `GET /api/exportar` | Descarga JSON (`Content-Disposition: attachment; filename="4n4-respaldo-AAAA-MM-DD.json"`) con todos los flujos (`n8n.workflow_entity`: id, name, nodes, connections, settings, active). Para guardarlo en el dispositivo. |

API de HF útil: `GET https://huggingface.co/api/whoami-v2`, `GET https://huggingface.co/api/spaces?author={user}`, `POST /api/spaces/{id}/secrets` `{key,value}`, `DELETE /api/spaces/{id}/secrets` `{key}`, `POST /api/spaces/{id}/variables` `{key,value}`.
Tipos de la API de Supabase: `docs/referencias/supabase-management-api.d.ts`.

## Contrato del Space (space/)

Imagen base `n8nio/n8n:2.49.9` (o superior ≥ 2.17.0 por `N8N_INSTANCE_OWNER_*`). Puerto 5678.

**Secretos** que pone la app: `DB_POSTGRESDB_HOST`, `DB_POSTGRESDB_PORT`, `DB_POSTGRESDB_USER`, `DB_POSTGRESDB_PASSWORD`, `DB_POSTGRESDB_DATABASE`, `N8N_ENCRYPTION_KEY`, `N8N_INSTANCE_OWNER_EMAIL`, `N8N_INSTANCE_OWNER_PASSWORD_HASH`, `N8N_INSTANCE_OWNER_FIRST_NAME`, `N8N_INSTANCE_OWNER_LAST_NAME`, opcionales `N4_OPENAI_API_KEY`, `N4_ANTHROPIC_API_KEY`, `N4_GEMINI_API_KEY`.
**Variables**: `N4_APP_URL`, `N4_WORKFLOW_PACK`, `N4_PRECARGA` (`1`/`0`), `GENERIC_TIMEZONE` (`America/Tijuana`).

Valores fijos en la imagen: `DB_TYPE=postgresdb`, `DB_POSTGRESDB_SCHEMA=n8n`, SSL activado sin rechazar certificados, `N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true`, `N8N_SECURE_COOKIE=true`, `N8N_SAMESITE_COOKIE=none`, `N8N_PROXY_HOPS=1`, diagnósticos apagados, poda de ejecuciones (7 días).
El entrypoint calcula `N8N_HOST`, `N8N_WEBHOOK_URL` (WEBHOOK_URL está obsoleto en n8n 2.x), `N8N_EDITOR_BASE_URL` desde `SPACE_HOST` (variable que HF inyecta) y `N8N_CONTENT_SECURITY_POLICY={"frame-ancestors":["'self'","<N4_APP_URL>"]}`.

Arranque: inicia n8n → espera `/healthz` → si `N4_PRECARGA != 0`, importa solo los flujos del paquete cuyo ID fijo no exista → importa/actualiza credenciales para cada clave opcional presente (IDs fijos en `lib/paquetes.ts` `ID_CREDENCIAL`) → bucle de latido cada 6 h (GET a `https://$SPACE_HOST/healthz`).
Sin secretos de BD (el Space plantilla) → sirve una página informativa en el puerto 5678 en lugar de fallar.

IDs fijos de flujos: ver `lib/paquetes.ts`. Los nodos de OpenAI llevan `credentials: { openAiApi: { id: "n4credopenai0001", name: "OpenAI (4n4)" } }`.
