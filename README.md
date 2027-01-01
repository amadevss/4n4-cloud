# 4n4 Cloud

**n8n gratis, en tus propias cuentas, en un clic.**
Panel e instalador que deja a cada persona su propio [n8n](https://n8n.io) corriendo en **su** cuenta de Render (web service gratuito) con la base de datos en **su** proyecto de Supabase, y con los flujos de ejemplo de la capacitación ya cargados. Pensado para usuarios no técnicos (p. ej. contadores de un despacho).

Ing. Bryan Oliveros Pérez · @ingbryanoliveros · [bryanoliveros.com](https://bryanoliveros.com)

> 4n4 Cloud no está afiliado a n8n GmbH. Lee [docs/06-privacidad-y-licencias.md](docs/06-privacidad-y-licencias.md) antes de ofrecerlo como servicio.

---

## Cómo funciona

```mermaid
flowchart LR
  U[Usuario<br/>navegador] -- Google login --> A[4n4 Cloud<br/>Next.js en Vercel<br/>sin base de datos]
  A -- API key del usuario --> R[(Render<br/>cuenta del usuario)]
  A -- OAuth Management API --> SB[(Supabase<br/>cuenta del usuario)]
  R --> S[Web service 4n4-n8n<br/>plan Free · n8nio/n8n:2.49.9]
  G[Repo público GitHub<br/>motor-n8n/] -. build Docker .-> S
  S -- Postgres pooler 5432<br/>esquema n8n --> SB
  U -- iframe / pestaña nueva --> S
```

1. El usuario entra con Google, pega su **API key de Render** y conecta Supabase (OAuth).
2. La app crea (o reutiliza) el proyecto `4n4-n8n` en Supabase y prepara los esquemas `n8n` y `n4`.
3. Crea en Render el web service `4n4-n8n` (plan Free, Docker) que se construye desde `motor-n8n/` de este repo público, con las variables (base de datos, llave de cifrado, cuenta de propietario).
4. El motor importa los flujos del paquete (`kgf`) **antes** de arrancar n8n, luego arranca n8n y hace un latido cada 10 min para que Render no lo duerma.
5. El panel muestra estado, métricas, claves de IA opcionales, avances y respaldo.

> Antes se usaban Spaces Docker de Hugging Face; HF dejó de permitirlos en el plan gratuito (requieren PRO), por eso el motor corre ahora en Render.

### Sin base de datos propia

4n4 Cloud **no guarda nada** en un servidor del administrador:

- Tokens, API key de Render y claves → cookies **cifradas** (JWE con `AUTH_SECRET`) en el navegador del usuario.
- Estado no secreto → `localStorage`.
- Flujos, credenciales y una copia del estado → **Supabase del usuario** (`n8n.*`, `n4.estado`).
- Configuración de n8n → variables del **servicio de Render del usuario**.

Si la app desaparece, cada n8n sigue funcionando en su cuenta. Detalle en [docs/CONTRATO.md](docs/CONTRATO.md).

### Alternativa local para Windows

`public/descargas/4n4-windows.zip`: instalador sin permisos de administrador que pone Node.js portable + n8n en `%LOCALAPPDATA%\4n4`, con los mismos flujos de ejemplo y un acceso "Abrir 4n4" en el Escritorio. Ver [windows/LEEME.txt](windows/LEEME.txt).

---

## Estructura

```
app/                 Páginas (/, /panel, /instalar, /n8n, /descargas, /privacidad) y API (app/api/*)
components/          Interfaz
lib/                 Tipos compartidos (tipos.ts), paquetes de flujos (paquetes.ts), utilidades
auth.ts, proxy.ts    Auth.js (Google) y proxy de Next 16
public/descargas/    4n4-windows.zip (generado, se sube al repo)
motor-n8n/           Imagen Docker del motor que Render construye (n8n + arranque + flujos)
  workflows/kgf/     Flujos de ejemplo con IDs fijos (deben coincidir con lib/paquetes.ts)
windows/             Instalador local para Windows (.bat + PowerShell)
scripts/             empaquetar-windows.mjs
docs/                Contrato técnico y guías de despliegue
```

## Desarrollo local

Requisitos: Node.js 20.9+ (recomendado 24 LTS) y cuentas de Google Cloud, Render y Supabase.

```bash
npm install
cp .env.example .env.local      # llena los valores (ver docs/01..03)
npx auth secret                 # genera AUTH_SECRET
npm run dev                     # http://localhost:3000
```

En desarrollo `N4_APP_URL=http://localhost:3000` y registra también las URIs `http://localhost:3000/...` en cada proveedor. Ojo: el n8n del usuario solo permite mostrarse dentro de un iframe de `N4_APP_URL`; si el servicio se creó desde producción, ábrelo en pestaña nueva cuando pruebes en local.

### Actualizar los modelos de IA

Los ejemplos 03–06 de nuevas instalaciones usan `gpt-6-luna`. Si ya instalaste 4n4 Cloud en Render o Windows, sigue la [guía de actualización de modelos](docs/08-actualizar-modelos-ia.md) para cambiar el nodo en tus flujos conservando tus datos y modificaciones.

Regenerar el ZIP de Windows tras cambiar `windows/` o `motor-n8n/workflows/`:

```bash
node scripts/empaquetar-windows.mjs
python3 scripts/verificar-modelos-ejemplos.py
```

## Despliegue (resumen)

1. **Google OAuth** → `AUTH_GOOGLE_ID/SECRET` — [docs/01-google-oauth.md](docs/01-google-oauth.md)
2. **Render** (sin OAuth: cada usuario pega su API key; opcionales `N4_REPO_URL`, `N4_REPO_RAMA`, `N4_RENDER_REGION`) — [docs/02-render.md](docs/02-render.md)
3. **Supabase OAuth** → `SUPABASE_OAUTH_CLIENT_ID/SECRET` — [docs/03-supabase-oauth.md](docs/03-supabase-oauth.md)
4. **Vercel**: variables, dominio y URIs de redirección finales — [docs/04-vercel.md](docs/04-vercel.md)
5. Lo que ve el usuario y solución de problemas — [docs/05-flujo-del-usuario.md](docs/05-flujo-del-usuario.md)
6. Privacidad, licencia de n8n y marcas — [docs/06-privacidad-y-licencias.md](docs/06-privacidad-y-licencias.md)
7. Qué falta probar con cuentas reales — [docs/07-pendientes-de-prueba.md](docs/07-pendientes-de-prueba.md)

URIs de redirección a registrar (sin "/" final en `N4_APP_URL`):

```
${N4_APP_URL}/api/auth/callback/google
${N4_APP_URL}/api/conectar/supabase/callback
```

## Agregar un paquete de flujos para otro cliente

1. Crea `motor-n8n/workflows/<paquete>/*.json` con `id` fijo de 16 caracteres en cada flujo.
2. Agrega el paquete en `lib/paquetes.ts` con los mismos IDs.
3. Haz push al repo público (Render construye desde ahí) y usa `N4_WORKFLOW_PACK=<paquete>`. Los servicios ya creados reciben los flujos en su siguiente deploy (p. ej. **Restaurar ejemplos**).
4. Para el ZIP de Windows: `node scripts/empaquetar-windows.mjs <paquete>` (el instalador usa la carpeta `flujos\kgf`; ajusta `$PAQUETE` en `windows/*.ps1` si cambias de paquete).
