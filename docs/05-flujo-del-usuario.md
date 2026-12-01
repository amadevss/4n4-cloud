# 5. Lo que ve el usuario (guía para la clase) y solución de problemas

Guía para el instructor: qué pantallas verán los participantes (contadores, sin conocimientos técnicos) y cómo resolver lo que suele fallar.

## Antes de la sesión

Cada participante necesita:

- Una cuenta de **Google** (Gmail o Workspace).
- Una cuenta de **Render** (<https://dashboard.render.com/register>, mejor "con GitHub") y una **API key** creada en *Account Settings → API Keys* (se muestra una sola vez: que la guarden). Pasos en [02-render.md](02-render.md).
- Que **no** tengan otros servicios Free encendidos en ese workspace de Render (las 750 h/mes alcanzan para uno solo).
- Una cuenta de **Supabase** (<https://supabase.com/dashboard/sign-up>; puede entrar "con GitHub" o con correo). Que tenga **menos de 2 proyectos activos**.
- Navegador **Chrome o Edge** de escritorio (Safari: ver problemas).
- Opcional: una clave de API de OpenAI para los flujos 03–06.

Tip: pide que creen las cuentas de Render y Supabase (y la API key de Render) un día antes; la confirmación por correo a veces tarda.

## El recorrido (≈ 15 minutos)

1. **Entrar** — `N4_APP_URL` → **Entrar con Google**.
2. **Conectar cuentas** — en el panel:
   - **Conectar Render** → pegar la API key → **Conectar**.
   - **Conectar Supabase** → elegir organización → **Authorize**.
   - Ambas tarjetas quedan en verde.
3. **Instalar n8n** — **Instalar**:
   - Elige una **contraseña para n8n** (mínimo 8 caracteres, 1 número y 1 mayúscula). El usuario de n8n será su correo de Google.
   - El asistente avanza solo: *Creando base de datos* (1–3 min) → *Preparando base de datos* → *Creando tu n8n* (Render construye la imagen, 3–8 min) → *Arrancando n8n* (1–4 min la primera vez: crea tablas e importa los flujos).
   - Pueden cerrar la pestaña: al volver, el panel retoma donde iba.
4. **Usar n8n** — **Abrir n8n**: se muestra dentro del panel (o en pestaña nueva). Iniciar sesión con correo y la contraseña del paso 3. Ahí están los **7 flujos de ejemplo**.
5. **Claves de IA (opcional)** — en el panel → **Claves**, pegar la clave de OpenAI. Los flujos de IA ya quedan conectados a la credencial "OpenAI (4n4)".
6. **Avances** — en el panel cada flujo tiene su reto; marcar "completado" se guarda en el dispositivo y en su propio Supabase.

### Alternativa local (Windows)

Para quien no pueda usar la nube: **Descargas** → `4n4-windows.zip` → extraer → **Instalar 4n4.bat** → acceso **Abrir 4n4** en el Escritorio. Instrucciones en `windows/LEEME.txt`. La primera vez n8n pide crear la cuenta de propietario local; los 7 flujos ya aparecen.

---

## Solución de problemas

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| n8n tarda en abrir o aparece la pantalla de carga de Render | El servicio Free se durmió (15 min sin tráfico; el latido normalmente lo evita) | Espera ~1 min o Panel → **Despertar**. |
| Servicio *Suspended* en Render | Se acabaron las 750 h del mes del workspace (p. ej. hay otros servicios Free) | Panel → **Despertar**; si fue por horas, apagar los otros servicios Free o esperar al mes siguiente. |
| n8n se reinicia solo o en Render → *Events* aparece **Out of memory** | Pasó de 512 MB (agentes de IA, archivos grandes, varias ejecuciones a la vez) | Ejecutar un flujo de IA a la vez. Si se repite, ver [02-render.md](02-render.md#problemas-frecuentes). |
| Error de base de datos / n8n no arranca tras días sin uso | El proyecto de Supabase se **pausó** (1 semana sin actividad) | Panel → **Despertar** (restaura Supabase y luego despierta el servicio). Restaurar tarda 1–3 min. |
| "Ya tienes 2 proyectos activos" (`limite_proyectos`) | Límite del plan gratuito de Supabase | En <https://supabase.com/dashboard> pausar o borrar un proyecto que no use, o renombrar/usar uno existente `4n4-n8n`, y reintentar. |
| n8n no se ve dentro del panel (cuadro en blanco), sobre todo en **Safari** o iPhone/iPad | El navegador bloquea cookies de terceros en el iframe | Botón **Abrir en pestaña nueva**. En Chrome, revisar que no estén bloqueadas todas las cookies de terceros. |
| "Conecta Render/Supabase de nuevo" o `token_expirado` | Se borró la cookie, se cambió de navegador o se revocó el acceso | Volver a **Conectar**. No se pierde nada: n8n y sus datos viven en sus cuentas. |
| Se cambió de computadora/navegador | El estado local vive en el navegador | Iniciar sesión y reconectar Supabase: el panel recupera la instancia desde `n4.estado`. |
| Olvidó la contraseña de n8n | — | Panel → **Cambiar contraseña de n8n** (despliega de nuevo el servicio, 3–8 min). |
| Borró un flujo de ejemplo | — | Panel → **Restaurar ejemplos** (solo agrega los que falten; no toca sus cambios). |
| El flujo de IA marca error de credencial | No hay clave de OpenAI o no tiene saldo | Panel → **Claves**; verificar saldo en la cuenta de OpenAI. |
| Deploy fallido en Render (*Build failed* / *Deploy failed*) | Falla de red al construir, BD inaccesible o falta de memoria | Panel → **Reiniciar**. Si persiste, revisar **Events** y **Logs** del servicio `4n4-n8n` en Render ([02-render.md](02-render.md)). |
| Error al conectar Supabase: *invalid redirect* | URI mal registrada (problema del administrador) | Ver [03-supabase-oauth.md](03-supabase-oauth.md). |
| Instalador Windows: "No encuentro instalar-4n4.ps1" | No extrajo el ZIP | Clic derecho → **Extraer todo** y ejecutar desde la carpeta. |
| Instalador Windows: falla la descarga | Proxy/antivirus de la oficina | Permitir `nodejs.org` y `registry.npmjs.org`, o instalar desde otra red. |

## Respaldo

Panel → **Exportar** descarga `4n4-respaldo-AAAA-MM-DD.json` con todos sus flujos. Recomiéndalo al final de cada sesión. Se importa en cualquier n8n con *Import from File*.
