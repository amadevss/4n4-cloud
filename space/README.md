---
title: 4n4 n8n
emoji: 🔁
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 5678
pinned: false
short_description: Plantilla de n8n para 4n4 Cloud (Supabase + HF)
---

# 4n4 n8n · Plantilla de 4n4 Cloud

Este Space es la **plantilla de 4n4 Cloud**: corre [n8n](https://n8n.io) con la base de datos en **tu propio proyecto de Supabase** (esquema `n8n`) y precarga los flujos de ejemplo de la capacitación.

**Instálalo desde la app de 4n4 Cloud.** La app hace todo por ti: crea tu proyecto de Supabase, duplica este Space en tu cuenta de Hugging Face, configura los secretos y te deja n8n listo para entrar con tu correo y contraseña.

Si abres la plantilla sin configurar, verás una página informativa en lugar de n8n.

## Configuración manual (solo si no usas la app)

1. Duplica este Space en tu cuenta (menú ⋮ → *Duplicate this Space*).
2. En **Settings → Variables and secrets** agrega lo siguiente y reinicia el Space.

### Secretos

| Nombre | Descripción |
|---|---|
| `DB_POSTGRESDB_HOST` | Host del pooler de Supabase (modo sesión) |
| `DB_POSTGRESDB_PORT` | `5432` (modo sesión) |
| `DB_POSTGRESDB_USER` | Usuario del pooler, p. ej. `postgres.<ref>` |
| `DB_POSTGRESDB_PASSWORD` | Contraseña de la base de datos |
| `DB_POSTGRESDB_DATABASE` | `postgres` |
| `N8N_ENCRYPTION_KEY` | Clave aleatoria larga. Guárdala: sin ella no se pueden leer tus credenciales |
| `N8N_INSTANCE_OWNER_EMAIL` | Correo con el que entrarás a n8n |
| `N8N_INSTANCE_OWNER_PASSWORD_HASH` | Hash **bcrypt** de tu contraseña (no la contraseña en texto) |
| `N8N_INSTANCE_OWNER_FIRST_NAME` | Nombre |
| `N8N_INSTANCE_OWNER_LAST_NAME` | Apellido |
| `N4_OPENAI_API_KEY` | Opcional. Crea la credencial "OpenAI (4n4)" |
| `N4_ANTHROPIC_API_KEY` | Opcional. Crea la credencial "Anthropic (4n4)" |
| `N4_GEMINI_API_KEY` | Opcional. Crea la credencial "Gemini (4n4)" |

Antes de arrancar, crea el esquema en Supabase: `create schema if not exists n8n;`

### Variables

| Nombre | Valor |
|---|---|
| `N4_APP_URL` | URL de la app de 4n4 Cloud (permite mostrar n8n dentro de la app). Puede quedar vacía |
| `N4_WORKFLOW_PACK` | Paquete de flujos a precargar (`kgf`) |
| `N4_PRECARGA` | `1` para importar los ejemplos que falten al arrancar, `0` para no importar |
| `GENERIC_TIMEZONE` | `America/Tijuana` |

Los flujos de ejemplo se importan **inactivos** y solo si aún no existen (no se sobrescriben tus cambios). Las credenciales de las claves opcionales se crean o actualizan en cada arranque.

---

Ing. Bryan Oliveros Pérez · @ingbryanoliveros · bryanoliveros.com
