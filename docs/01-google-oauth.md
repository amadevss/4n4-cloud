# 1. Inicio de sesión con Google (Google Cloud OAuth)

4n4 Cloud usa **Auth.js** con Google para saber quién eres. No guarda usuarios en ninguna base de datos: la sesión vive en una cookie cifrada.

Al terminar tendrás: `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` (y generarás `AUTH_SECRET`).

> Necesitas saber la URL pública de tu app (`N4_APP_URL`). Si todavía no la tienes, usa primero `http://localhost:3000` y regresa a agregar la de producción al terminar [04-vercel.md](04-vercel.md).

---

## Paso 1. Crea (o elige) un proyecto de Google Cloud

1. Entra a <https://console.cloud.google.com/> con la cuenta de Google que administrará la app.
2. Arriba a la izquierda, en el selector de proyectos, clic en **Proyecto nuevo**.
3. Nombre: `4n4 Cloud` → **Crear**. Espera unos segundos y asegúrate de que quede seleccionado.

No necesitas activar facturación ni ninguna API para el inicio de sesión.

## Paso 2. Configura la pantalla de consentimiento (Google Auth Platform)

Google renombró la antigua "Pantalla de consentimiento de OAuth" como **Google Auth Platform**. Menú ☰ → **APIs y servicios** → **Pantalla de consentimiento de OAuth** (te lleva a Google Auth Platform). Si es la primera vez, clic en **Comenzar**.

1. **Información de la app (Desarrollo de la marca / Branding)**
   - Nombre de la app: `4n4 Cloud`
   - Correo de asistencia del usuario: tu correo.
2. **Público (Audience)**
   - **Externo** si cualquiera con Gmail podrá entrar (lo normal).
   - **Interno** solo si usas Google Workspace y todos los usuarios son de tu dominio.
3. **Información de contacto**: tu correo → acepta la política de datos de usuario → **Crear**.
4. En **Desarrollo de la marca** (Branding) completa, si quieres que se vea profesional:
   - Página principal: `N4_APP_URL`
   - Política de privacidad: `N4_APP_URL/privacidad`
   - Dominios autorizados: tu dominio propio (p. ej. `bryanoliveros.com`). Un subdominio `*.vercel.app` normalmente no se puede registrar aquí (verificar); en modo Prueba no es indispensable.
5. **Acceso a los datos (Data access)**: no agregues permisos extra. Auth.js solo pide `openid`, `email` y `profile`, que son permisos básicos y **no requieren verificación de Google**.

## Paso 3. Crea el cliente OAuth (tipo "Aplicación web")

1. En Google Auth Platform → **Clientes** → **Crear cliente**.
2. Tipo de aplicación: **Aplicación web**. Nombre: `4n4 Cloud web`.
3. **Orígenes autorizados de JavaScript** (opcional): `N4_APP_URL` (p. ej. `https://4n4.bryanoliveros.com`) y `http://localhost:3000`.
4. **URI de redireccionamiento autorizados** — agrega exactamente (sin "/" final):

   ```
   ${N4_APP_URL}/api/auth/callback/google
   http://localhost:3000/api/auth/callback/google
   ```

   Ejemplo real: `https://4n4.bryanoliveros.com/api/auth/callback/google`
5. **Crear**. Copia el **ID de cliente** y el **Secreto del cliente**:

   ```env
   AUTH_GOOGLE_ID=123456789-xxxx.apps.googleusercontent.com
   AUTH_GOOGLE_SECRET=GOCSPX-xxxxxxxx
   ```

   > Google ya no muestra el secreto completo después; si lo pierdes, crea uno nuevo en el mismo cliente.

## Paso 4. Genera `AUTH_SECRET`

En la carpeta del proyecto:

```bash
npx auth secret
```

Copia el valor a `.env.local` (desarrollo) y a Vercel (producción). Es el mismo secreto que cifra las cookies `n4_hf`, `n4_sb`, `n4_claves` y `n4_tmp`; si lo cambias, todos tendrán que volver a iniciar sesión y reconectar Hugging Face y Supabase.

## Paso 5. Modo "Prueba" vs "En producción"

En Google Auth Platform → **Público**:

| Estado | Quién puede entrar | Cuándo usarlo |
|---|---|---|
| **Prueba** (Testing) | Solo los correos que agregues en **Usuarios de prueba** (máximo 100). Los demás ven "Acceso bloqueado". | Mientras pruebas o para un grupo cerrado (p. ej. un despacho). |
| **En producción** | Cualquier cuenta de Google. | Cuando abras la app a más personas. Con solo `openid email profile` no hay revisión de Google (verificar en tu consola: si te pide verificación de marca, es por el logo/dominio, no por los permisos). |

Para pasar a producción: **Público** → **Publicar app** → Confirmar.

> Además del modo de Google, puedes limitar quién entra con `N4_CORREOS_PERMITIDOS` (p. ej. `@tudespacho.com,ana@gmail.com`).

## Comprobación

1. `npm run dev` y abre `http://localhost:3000`.
2. **Entrar con Google** → elige tu cuenta → debes volver al panel.
3. Si ves `redirect_uri_mismatch`: la URI del paso 3 no coincide **letra por letra** (revisa `http` vs `https`, el puerto y que no haya "/" al final). Los cambios pueden tardar unos minutos en aplicarse.
