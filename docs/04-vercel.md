# 4. Publicar la app en Vercel

4n4 Cloud es una app Next.js **sin base de datos**: en Vercel solo necesitas el código y las variables de entorno.

Orden recomendado (las URIs de redirección dependen de la URL final):

1. Publica en Vercel con variables provisionales → obtienes la URL.
2. Ajusta `N4_APP_URL` y registra las URIs de redirección en Google y Supabase.
3. Vuelve a desplegar.

---

## Paso 1. Sube el código

**Opción A — Desde GitHub (recomendada)**

1. Sube el repositorio a GitHub. Debe ser **público** si los servicios de Render de los usuarios se construyen desde él (`N4_REPO_URL`); si prefieres un repo privado para la app, publica `motor-n8n/` en otro repo público y apunta `N4_REPO_URL` a ese.
2. En <https://vercel.com/new> → **Import Git Repository** → elige el repo.
3. Framework: **Next.js** (se detecta solo). Root Directory: la raíz. Build command y Output: por defecto.
4. Antes de **Deploy**, abre **Environment Variables** (paso 2).

**Opción B — Sin GitHub (CLI)**

El panel de Vercel no acepta subir un ZIP; usa la CLI desde la carpeta del proyecto:

```bash
npx vercel login
npx vercel          # primer despliegue (preview); responde las preguntas
npx vercel --prod   # despliegue de producción
```

`.vercelignore` evita subir `motor-n8n/`, `windows/`, `docs/` y `scripts/`, que Vercel no necesita.

## Paso 2. Variables de entorno

Vercel → tu proyecto → **Settings** → **Environment Variables**. Agrega cada una para **Production** (y **Preview** si usarás previews). La lista completa con explicación está en [`.env.example`](../.env.example).

| Variable | Valor |
|---|---|
| `AUTH_SECRET` | resultado de `npx auth secret` |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | [01-google-oauth.md](01-google-oauth.md) |
| `SUPABASE_OAUTH_CLIENT_ID`, `SUPABASE_OAUTH_CLIENT_SECRET` | [03-supabase-oauth.md](03-supabase-oauth.md) |
| `N4_APP_URL` | `https://tu-dominio` **sin "/" final** |
| `N4_REPO_URL` | opcional, `https://github.com/amadevss/4n4-cloud` (repo **público** con `motor-n8n/`) |
| `N4_REPO_RAMA` | opcional, `main` |
| `N4_RENDER_REGION` | opcional, `oregon` |
| `N4_WORKFLOW_PACK` | opcional, `kgf` |
| `N4_SUPABASE_REGION` | opcional, `us-west-1` |
| `N4_CORREOS_PERMITIDOS` | opcional, p. ej. `@tudespacho.com` |

> Tip: en esa pantalla puedes pegar el contenido completo de tu `.env.local`; Vercel separa las variables solo.
> Vercel no reconstruye al cambiar variables: después de editarlas ve a **Deployments** → ⋯ → **Redeploy**.

Auth.js detecta Vercel automáticamente (no necesitas `AUTH_URL` ni `AUTH_TRUST_HOST`; verificar si usas otro hosting).

## Paso 3. Dominio

- Sin dominio propio: Vercel te da `https://<proyecto>.vercel.app`. Úsala como `N4_APP_URL`.
- Con dominio: **Settings** → **Domains** → **Add** → p. ej. `4n4.bryanoliveros.com`. Vercel te indica el registro DNS (normalmente un `CNAME` a `cname.vercel-dns.com`, verificar el valor que te muestre). Espera a que aparezca **Valid Configuration**.

Usa **una sola** URL como `N4_APP_URL`. Si entras por otra (p. ej. el `.vercel.app` cuando ya tienes dominio), OAuth fallará por URI distinta y el n8n embebido no cargará (la CSP `frame-ancestors` solo permite `N4_APP_URL`). Puedes configurar en **Domains** que el `.vercel.app` redirija al dominio.

## Paso 4. Registra las URIs de redirección finales

Con la `N4_APP_URL` definitiva, agrega en cada proveedor:

| Proveedor | URI |
|---|---|
| Google | `${N4_APP_URL}/api/auth/callback/google` |
| Supabase | `${N4_APP_URL}/api/conectar/supabase/callback` |

Y en Supabase actualiza también la *Website URL*. Render no necesita URIs: usa la API key de cada usuario ([02-render.md](02-render.md)).

> Si cambias `N4_APP_URL` después de que ya hay usuarios instalados, sus servicios de Render conservan la variable `N4_APP_URL` anterior (se usa en la CSP para poder mostrarse dentro del panel). Actualízala en cada servicio (Render → *Environment* → guardar y desplegar) o pide a los usuarios abrir n8n en pestaña nueva.

## Paso 5. Prueba de humo

1. Entra a `N4_APP_URL` → **Entrar con Google**.
2. Conecta Render (pega una API key de prueba) y Supabase.
3. Ejecuta **Instalar** con una cuenta de prueba (tarda ~5–12 min entre Supabase, el build de Render y el primer arranque).
4. Entra a n8n desde el panel con el correo de Google y la contraseña elegida; deben aparecer los 7 flujos.
5. Descarga el instalador local: `N4_APP_URL/descargas/4n4-windows.zip`.

## Actualizar el instalador de Windows

El ZIP `public/descargas/4n4-windows.zip` se **genera** y se sube al repositorio:

```bash
node scripts/empaquetar-windows.mjs     # o: npm run empaquetar:windows
git add public/descargas/4n4-windows.zip && git commit -m "Actualiza instalador Windows"
```
