# 3. Supabase: app OAuth

Supabase es la base de datos (Postgres) donde se guarda el n8n de cada usuario, **en su propia cuenta**. 4n4 Cloud usa la **Management API** de Supabase vía OAuth para crear el proyecto `4n4-n8n`, preparar los esquemas `n8n` y `n4`, y consultar su estado.

Al terminar tendrás: `SUPABASE_OAUTH_CLIENT_ID` y `SUPABASE_OAUTH_CLIENT_SECRET`.

---

## Paso 1. Crea (o elige) una organización

1. Entra a <https://supabase.com/dashboard> con tu cuenta.
2. Si no tienes organización, crea una (plan **Free** es suficiente para registrar la app OAuth). Ejemplo: `4n4 Cloud`.

> La app OAuth pertenece a **tu** organización, pero los proyectos de n8n se crean en las organizaciones **de cada usuario**. Tu organización no paga nada por ellos.

## Paso 2. Registra la app OAuth

1. Organización → **Settings** → pestaña **OAuth Apps** (acceso directo: <https://supabase.com/dashboard/org/_/apps>).
2. Clic en **Add application** (arriba a la derecha).
3. Llena:

   | Campo | Valor |
   |---|---|
   | Application name | `4n4 Cloud` |
   | Website URL | `N4_APP_URL` |
   | Icon | opcional |
   | Authorization callback URLs | `${N4_APP_URL}/api/conectar/supabase/callback` y `http://localhost:3000/api/conectar/supabase/callback` |

4. **Permisos (scopes)** — marca exactamente estos y deja el resto en *No access*:

   | Recurso | Permiso | Para qué lo usa 4n4 |
   |---|---|---|
   | **Organizations** | Read | Listar las organizaciones del usuario para elegir dónde crear el proyecto |
   | **Projects** | Read + Write | Buscar/crear `4n4-n8n`, ver su estado, leer el *pooler*, **restaurar** si está pausado |
   | **Database** | Read + Write | Ejecutar SQL (`/v1/projects/{ref}/database/query`): crear esquemas, tabla `n4.estado`, métricas de n8n y exportar flujos |

   Los nombres exactos en la pantalla pueden variar ligeramente (verificar). Si algún endpoint responde `403`, revisa que el permiso correspondiente esté en **Write**.
5. **Confirm**. Copia el **Client ID** y el **Client secret**:

   ```env
   SUPABASE_OAUTH_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   SUPABASE_OAUTH_CLIENT_SECRET=sba_xxxxxxxxxxxxxxxx
   ```

   > El secreto se muestra una sola vez. Si lo pierdes, genera otro desde la misma app.

### Cómo lo usa la app (resumen técnico)

- Autorización: `GET https://api.supabase.com/v1/oauth/authorize` con `response_type=code`, PKCE `S256` y `state`.
- Token: `POST https://api.supabase.com/v1/oauth/token` (Basic `client_id:client_secret`, `application/x-www-form-urlencoded`).
- El token de acceso dura poco; la app lo **renueva** con `grant_type=refresh_token` cuando faltan menos de 2 minutos. Ambos tokens viven solo en la cookie cifrada `n4_sb`.
- Si el usuario revoca el acceso (en su organización → OAuth Apps → *Authorized apps*), la app pedirá reconectar.

Referencia: <https://supabase.com/docs/guides/integrations/build-a-supabase-integration>

## Paso 3. Región (opcional)

Por defecto el proyecto se crea en `us-west-1` (Norte de California, la más cercana a Tijuana). Para cambiarla:

```env
N4_SUPABASE_REGION=us-west-1
```

---

## Límites del plan gratuito (importante para los usuarios)

Verificar siempre en <https://supabase.com/pricing>; a la fecha de esta guía:

- **Máximo 2 proyectos activos gratuitos** por usuario (contando todas las organizaciones donde es dueño/admin). Si ya tiene 2, 4n4 muestra el error `limite_proyectos`: debe **pausar o borrar** uno en el dashboard de Supabase, o reutilizar uno existente llamado `4n4-n8n`.
- **Pausa por inactividad**: un proyecto gratuito se pausa tras **1 semana sin actividad**. Mientras el servicio de Render esté despierto (el latido del motor cada 10 min lo mantiene así), n8n usa la base de forma periódica y el proyecto no debería pausarse (verificar en la primera semana). Si se pausa, el botón **Despertar** del panel lo restaura (`POST /v1/projects/{ref}/restore`, tarda 1–3 min).
- Un proyecto pausado por mucho tiempo (actualmente 90 días) ya no se puede restaurar desde el dashboard (verificar). Recomienda a los usuarios **Exportar** sus flujos de vez en cuando.
- Base de datos de **500 MB**: n8n poda ejecuciones de más de 7 días para no llenarla.

## Comprobación

1. Con la app corriendo, entra al panel → **Conectar Supabase**.
2. Autoriza en la organización que quieras → debes volver a `/panel?conectado=supabase`.
3. Errores comunes:
   - `redirect_uri mismatch` / *invalid redirect*: la callback no coincide exactamente.
   - `invalid_client`: ID o secreto incorrectos (o con espacios al pegarlos en Vercel).
