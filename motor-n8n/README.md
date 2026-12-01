# Motor de n8n de 4n4 Cloud

Imagen Docker que corre [n8n](https://n8n.io) **2.49.9** en un **web service gratuito de Render**, con la base de datos en el **proyecto de Supabase del usuario** (esquema `n8n`). Al arrancar precarga los flujos de ejemplo de la capacitación y, si hay claves de IA, crea sus credenciales.

**Lo normal es instalarlo desde la app de 4n4 Cloud**: la app crea el proyecto de Supabase, crea el servicio `4n4-n8n` en la cuenta de Render del usuario (construido desde este repositorio público), pone las variables y deja n8n listo para entrar con correo y contraseña.

> Antes corría como Space Docker de Hugging Face; HF dejó de permitir Spaces Docker en el plan gratuito (requieren PRO), por eso se cambió a Render.

## Archivos

| Archivo | Qué hace |
|---|---|
| `Dockerfile` | Parte de `n8nio/n8n:2.49.9`, fija la configuración (Postgres, cookies, CSP, poda de ejecuciones) y los ajustes de memoria para 512 MB |
| `entrypoint.sh` | Calcula URLs públicas (`RENDER_EXTERNAL_HOSTNAME`), CSP y puerto; corre la preparación; inicia el latido; arranca n8n |
| `bootstrap.mjs` | Preparación **antes** de n8n: lista flujos, importa los que faltan e importa credenciales (CLI de n8n, un proceso a la vez) |
| `plantilla.mjs` | Página informativa cuando no hay base de datos configurada |
| `workflows/<paquete>/*.json` | Flujos de ejemplo con `id` fijo (deben coincidir con `lib/paquetes.ts`) |

## Cómo arranca

1. **Sin `DB_POSTGRESDB_HOST`** → sirve la página informativa en `$PORT` (`/healthz` = 200) y nada más.
2. **Preparación** (solo si `N4_PRECARGA` ≠ `0` o `N4_SYNC_CREDENCIALES` ≠ `0`): mientras corre, `$PORT` muestra "Preparando tu n8n…" y `/healthz` responde **503**.
   - `N4_PRECARGA` ≠ `0`: `n8n list:workflow --onlyId` y `n8n import:workflow` **solo** de los flujos cuyo ID aún no existe (no sobrescribe cambios). Quedan inactivos.
   - `N4_SYNC_CREDENCIALES` ≠ `0` y hay claves: `n8n import:credentials` con IDs fijos (crea o actualiza).
   - La primera vez el CLI crea las tablas (migraciones) en una base vacía; los flujos quedan del usuario dueño, que n8n completa al arrancar con `N8N_INSTANCE_OWNER_*`.
3. **Latido**: cada 10 min `GET https://$RENDER_EXTERNAL_HOSTNAME/healthz` para que el servicio no se duerma (desactívalo con `N4_LATIDO=0`).
4. **n8n** en primer plano (entrypoint oficial; `tini` es PID 1).

Nunca corren el CLI y el servidor al mismo tiempo: en 512 MB no caben los dos.

## Variables

Las pone la app al crear o actualizar el servicio:

| Nombre | Descripción |
|---|---|
| `DB_POSTGRESDB_HOST` | Host del pooler de Supabase (modo sesión) |
| `DB_POSTGRESDB_PORT` | `5432` (modo sesión) |
| `DB_POSTGRESDB_USER` | Usuario del pooler, p. ej. `postgres.<ref>` |
| `DB_POSTGRESDB_PASSWORD` | Contraseña de la base de datos |
| `DB_POSTGRESDB_DATABASE` | `postgres` |
| `N8N_ENCRYPTION_KEY` | Clave aleatoria larga. Sin ella no se pueden leer las credenciales guardadas |
| `N8N_INSTANCE_OWNER_EMAIL` | Correo con el que se entra a n8n |
| `N8N_INSTANCE_OWNER_PASSWORD_HASH` | Hash **bcrypt** de la contraseña (no la contraseña) |
| `N8N_INSTANCE_OWNER_FIRST_NAME`, `N8N_INSTANCE_OWNER_LAST_NAME` | Nombre y apellido |
| `N4_APP_URL` | URL de la app (permite mostrar n8n dentro de la app). Puede quedar vacía |
| `N4_WORKFLOW_PACK` | Paquete de flujos (`kgf`) |
| `N4_PRECARGA` | `1` = importar los ejemplos que falten al arrancar; `0` = no |
| `N4_SYNC_CREDENCIALES` | `1` = crear/actualizar las credenciales de las claves al arrancar; `0` = no (por defecto) |
| `GENERIC_TIMEZONE` | `America/Tijuana` |
| `PORT` | `5678` |
| `N4_OPENAI_API_KEY`, `N4_ANTHROPIC_API_KEY`, `N4_GEMINI_API_KEY` | Opcionales. Crean "OpenAI (4n4)", "Anthropic (4n4)" y "Gemini (4n4)" |

Render inyecta solo `RENDER_EXTERNAL_HOSTNAME` y `RENDER_EXTERNAL_URL`; de ahí salen `N8N_HOST`, `N8N_EDITOR_BASE_URL` y `N8N_WEBHOOK_URL`. Sin ellas (ejecución local) se usa `http://localhost:$PORT/`.

Antes del primer arranque el esquema debe existir en Supabase: `create schema if not exists n8n;` (la app lo crea).

## Memoria (plan Free: 512 MB)

Fijado en el `Dockerfile`: `NODE_OPTIONS=--max-old-space-size=320` (proceso principal y CLI), `N8N_RUNNERS_MAX_OLD_SPACE_SIZE=80` (runner de JavaScript, que no hereda `NODE_OPTIONS`), `N8N_RUNNERS_MAX_CONCURRENCY=2`, `N8N_CONCURRENCY_PRODUCTION_LIMIT=3`, sin avisos de versión, banners ni paquetes de comunidad. Las ejecuciones se siguen guardando (se podan a los 7 días o al pasar de 2000).

Si Render muestra **"Out of memory"** en *Events*: baja `NODE_OPTIONS` a `--max-old-space-size=288` (variable del servicio) y evita procesar archivos grandes o muchas ejecuciones a la vez. Los nodos de IA (agentes con memoria y herramientas) son lo que más memoria usa.

## Probar en local

```bash
docker build -t 4n4-motor motor-n8n
docker run --rm -p 5678:5678 4n4-motor                       # página informativa
docker run --rm -p 5678:5678 --env-file motor.env 4n4-motor  # con las variables de arriba
```

---

Ing. Bryan Oliveros Pérez · @ingbryanoliveros · bryanoliveros.com
