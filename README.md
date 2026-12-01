# 4n4 Cloud

**n8n gratis, en tus propias cuentas, en un clic.**
Panel e instalador que deja a cada persona su propio [n8n](https://n8n.io) corriendo en **su** cuenta de Hugging Face (Space Docker gratuito) con la base de datos en **su** proyecto de Supabase, y con los flujos de ejemplo de la capacitación ya cargados. Pensado para usuarios no técnicos (p. ej. contadores de un despacho).

Ing. Bryan Oliveros Pérez · @ingbryanoliveros · [bryanoliveros.com](https://bryanoliveros.com)

> 4n4 Cloud no está afiliado a n8n GmbH. Lee [docs/06-privacidad-y-licencias.md](docs/06-privacidad-y-licencias.md) antes de ofrecerlo como servicio.

---

## Cómo funciona

```mermaid
flowchart LR
  U[Usuario<br/>navegador] -- Google login --> A[4n4 Cloud<br/>Next.js en Vercel<br/>sin base de datos]
  A -- OAuth manage-repos --> HF[(Hugging Face<br/>cuenta del usuario)]
  A -- OAuth Management API --> SB[(Supabase<br/>cuenta del usuario)]
  HF --> S[Space usuario/4n4-n8n<br/>n8nio/n8n:2.49.9]
  S -- Postgres pooler 5432<br/>esquema n8n --> SB
  A -. duplica .-> T[Space plantilla pública<br/>N4_TEMPLATE_SPACE]
  T -. copia .-> S
  U -- iframe / pestaña nueva --> S
```

1. El usuario entra con Google y conecta Hugging Face y Supabase (OAuth).
2. La app crea (o reutiliza) el proyecto `4n4-n8n` en Supabase y prepara los esquemas `n8n` y `n4`.
3. Duplica el Space plantilla en `usuario/4n4-n8n` con los secretos (base de datos, llave de cifrado, cuenta de propietario).
4. El Space arranca n8n, importa los flujos del paquete (`kgf`) y hace un latido cada 6 h para no dormirse.
5. El panel muestra estado, métricas, claves de IA opcionales, avances y respaldo.

### Sin base de datos propia

4n4 Cloud **no guarda nada** en un servidor del administrador:

- Tokens y claves → cookies **cifradas** (JWE con `AUTH_SECRET`) en el navegador del usuario.
- Estado no secreto → `localStorage`.
- Flujos, credenciales y una copia del estado → **Supabase del usuario** (`n8n.*`, `n4.estado`).
- Configuración de n8n → secretos del **Space del usuario**.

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
space/               Imagen Docker del Space plantilla (n8n + arranque + flujos)
  workflows/kgf/     Flujos de ejemplo con IDs fijos (deben coincidir con lib/paquetes.ts)
windows/             Instalador local para Windows (.bat + PowerShell)
scripts/             empaquetar-windows.mjs
docs/                Contrato técnico y guías de despliegue
```

## Desarrollo local

Requisitos: Node.js 20.9+ (recomendado 24 LTS) y cuentas de Google Cloud, Hugging Face y Supabase.

```bash
npm install
cp .env.example .env.local      # llena los valores (ver docs/01..03)
npx auth secret                 # genera AUTH_SECRET
npm run dev                     # http://localhost:3000
```

En desarrollo `N4_APP_URL=http://localhost:3000` y registra también las URIs `http://localhost:3000/...` en cada proveedor. Ojo: el n8n del Space solo permite mostrarse dentro de un iframe de `N4_APP_URL`; si el Space se creó desde producción, ábrelo en pestaña nueva cuando pruebes en local.

Regenerar el ZIP de Windows tras cambiar `windows/` o `space/workflows/`:

```bash
node scripts/empaquetar-windows.mjs
```

## Despliegue (resumen)

1. **Google OAuth** → `AUTH_GOOGLE_ID/SECRET` — [docs/01-google-oauth.md](docs/01-google-oauth.md)
2. **Hugging Face OAuth + Space plantilla** → `HF_CLIENT_ID/SECRET`, `N4_TEMPLATE_SPACE` — [docs/02-huggingface-oauth.md](docs/02-huggingface-oauth.md)
3. **Supabase OAuth** → `SUPABASE_OAUTH_CLIENT_ID/SECRET` — [docs/03-supabase-oauth.md](docs/03-supabase-oauth.md)
4. **Vercel**: variables, dominio y URIs de redirección finales — [docs/04-vercel.md](docs/04-vercel.md)
5. Lo que ve el usuario y solución de problemas — [docs/05-flujo-del-usuario.md](docs/05-flujo-del-usuario.md)
6. Privacidad, licencia de n8n y marcas — [docs/06-privacidad-y-licencias.md](docs/06-privacidad-y-licencias.md)

URIs de redirección a registrar (sin "/" final en `N4_APP_URL`):

```
${N4_APP_URL}/api/auth/callback/google
${N4_APP_URL}/api/conectar/hf/callback
${N4_APP_URL}/api/conectar/supabase/callback
```

## Agregar un paquete de flujos para otro cliente

1. Crea `space/workflows/<paquete>/*.json` con `id` fijo de 16 caracteres en cada flujo.
2. Agrega el paquete en `lib/paquetes.ts` con los mismos IDs.
3. Vuelve a publicar el Space plantilla y usa `N4_WORKFLOW_PACK=<paquete>`.
4. Para el ZIP de Windows: `node scripts/empaquetar-windows.mjs <paquete>` (el instalador usa la carpeta `flujos\kgf`; ajusta `$PAQUETE` en `windows/*.ps1` si cambias de paquete).
