# 2. Render: donde corre el n8n de cada usuario

El n8n de cada persona corre como un **web service gratuito de Render** en **su propia cuenta**. La base de datos sigue en **su** proyecto de Supabase.

> ¿Por qué no Hugging Face? HF dejó de permitir Spaces Docker en el plan gratuito (ahora requieren PRO), así que el motor se movió a Render.

A diferencia de Google y Supabase, **Render no usa OAuth**: no hay app que registrar ni variables de Render en Vercel. Cada usuario crea una **API key** en su cuenta y la pega en el panel de 4n4 Cloud.

---

## Parte A — Lo que hace cada usuario (≈ 5 min)

### A1. Crear la cuenta

1. Entra a <https://dashboard.render.com/register>.
2. Recomendado: **Sign in with GitHub** (también acepta Google o correo). Con GitHub no hay que confirmar correo aparte.
3. Si pide crear un *workspace*, acepta el nombre que propone. El plan del workspace es **Hobby** ($0).

No hace falta conectar ningún repositorio: Render construye el motor desde el repositorio **público** de 4n4 Cloud.
(Render puede pedir una tarjeta para verificar la cuenta en algunos casos; el servicio Free no genera cargos mientras no excedas los límites de abajo.)

### A2. Crear la API key

1. En el Dashboard, menú de tu cuenta (arriba a la derecha) → **Account Settings** → sección **API Keys** (acceso directo: <https://dashboard.render.com/u/settings?add-api-key>).
2. **Create API key**.
3. Nombre: `4n4 Cloud`.
4. Elige el **workspace** donde quieres tu n8n (la llave solo sirve para ese workspace).
5. Si te pide permisos, elige **All** (la app necesita crear el servicio, cambiar sus variables, desplegar y reiniciar).
6. **Generate API key** y **cópiala en ese momento**: Render la muestra **una sola vez**.

### A3. Pegarla en 4n4 Cloud

Panel → **Conectar Render** → pega la llave → **Conectar**. La app la valida y la guarda **cifrada** en una cookie de tu navegador (`n4_render`); nunca se guarda en un servidor.

Para revocarla: Render → Account Settings → API Keys → borrar la llave. (Tu n8n sigue funcionando; solo la app deja de poder administrarlo.)

---

## Parte B — Qué hace la app en Render

Al pulsar **Instalar** (después de crear el proyecto de Supabase), la app:

1. Crea en tu workspace un **web service** llamado `4n4-n8n`:
   - Plan **Free**, runtime **Docker**, región `N4_RENDER_REGION` (por defecto `oregon`).
   - Código: el repo público `N4_REPO_URL`, rama `N4_REPO_RAMA`; Render construye `motor-n8n/Dockerfile` con contexto `motor-n8n`.
   - *Health check* en `/healthz`; auto-deploy apagado (tu n8n no cambia aunque el repo cambie).
   - Variables: conexión a tu Supabase, llave de cifrado, tu usuario de n8n (correo + hash de la contraseña), paquete de flujos y claves de IA opcionales.
2. Render construye la imagen (3–8 min la primera vez) y arranca n8n. En el primer arranque el motor crea las tablas, importa los 7 flujos de ejemplo y, si hay claves, las credenciales. Mientras tanto la URL muestra "Preparando tu n8n…".
3. El panel consulta el estado del deploy y `https://<servicio>.onrender.com/healthz` hasta que n8n está en línea.

Cuando cambias algo desde el panel (contraseña, claves, **Restaurar ejemplos**) la app actualiza las variables y lanza un **deploy** nuevo: en Render, cambiar variables no reinicia el servicio por sí solo.

Detalles técnicos del motor: [`motor-n8n/README.md`](../motor-n8n/README.md) y [CONTRATO.md](CONTRATO.md).

---

## Límites del plan Free

| Límite | Qué significa para 4n4 |
|---|---|
| **512 MB de RAM**, CPU compartida | n8n funciona con poco margen; por defecto, una ejecución de producción y un trabajo de runner a la vez. Las demás ejecuciones de producción esperan en cola. |
| Se **duerme** tras **15 min** sin tráfico entrante; despertar tarda **~1 min** | El motor hace un **latido** cada 10 min a su propia URL para no dormirse. Si aun así duerme, abrir n8n o **Despertar** en el panel lo levanta |
| **750 horas de instancia al mes por workspace** | Un servicio encendido todo el mes usa ~720–744 h: cabe **uno**. Si tienes otros servicios Free en el mismo workspace, se acaban las horas y Render suspende **todos** los servicios Free hasta el mes siguiente |
| Disco **efímero** | Nada se guarda en el servicio: todo vive en Supabase. Reiniciar no borra tus flujos |
| Minutos de build y ancho de banda incluidos por mes (Hobby: 500 min de build y 5 GB de salida, verificar en <https://render.com/pricing>) | Cada deploy (cambio de contraseña, claves o restaurar ejemplos) reconstruye la imagen y gasta minutos de build. No despliegues de más |
| Salida SMTP (puertos 25, 465, 587) **bloqueada** | El nodo *Send Email* por SMTP no funciona; usa Gmail/Outlook por API |
| Render puede reiniciar un servicio Free cuando quiera | n8n vuelve a arrancar solo (~1–2 min) |

Fuente: <https://render.com/docs/free>.

---

## Ver qué está pasando (logs y deploys)

En <https://dashboard.render.com> → servicio **4n4-n8n**:

- **Events**: línea de tiempo de deploys, reinicios y errores (aquí aparece "Out of memory").
- **Deploys** → elige un deploy → log de **build** (construcción de la imagen) y del arranque.
- **Logs**: lo que imprime n8n en vivo. Las líneas del motor empiezan con `[4n4]`:
  - `Importando 7 de 7 flujos…` → `Flujos importados` → `Preparación terminada… arranco n8n`.
  - `Latido activo: GET https://…/healthz cada 10 minutos.`
- **Metrics**: uso de CPU y memoria (útil para ver si está cerca de 512 MB).
- **Environment**: variables del servicio (ojo: incluye secretos; no compartas capturas).

---

## Problemas frecuentes

La precarga tiene un presupuesto total de diez minutos, conserva los flujos existentes y nunca informa éxito si falla una importación. Si se agota, el editor intenta arrancar igualmente; revisa las líneas `[4n4] Preparación incompleta` y vuelve a intentar las tareas pendientes. Un timeout del chequeo de salud no demuestra por sí solo falta de memoria; revisa Events y Metrics antes de cambiar el plan. La reducción de concurrencia disminuye presión sobre Free, pero puede aumentar la espera y no garantiza disponibilidad permanente.

| Síntoma | Causa | Qué hacer |
|---|---|---|
| El build falla (`Exited with status …` en el log del deploy) | Render no pudo descargar la imagen de n8n o el repo/rama no existe | Revisa que `N4_REPO_URL` sea **público** y la rama exista. Vuelve a intentar con **Manual Deploy → Deploy latest commit** (fallas de red son comunes) |
| `Build Minutes Exhausted` | Se acabaron los minutos de build del mes | El servicio sigue corriendo con el último build; espera al mes siguiente para cambios |
| **"Out of memory"** en *Events*, o en *Logs* `JavaScript heap out of memory` / `Reached heap limit` | n8n pasó de 512 MB (típico con agentes de IA, archivos grandes o muchas ejecuciones a la vez) | Render reinicia solo. Si se repite: en **Environment** agrega `NODE_OPTIONS=--max-old-space-size=288` y despliega; evita probar varios flujos de IA a la vez; procesa archivos en partes. Si es frecuente, el plan Starter (de pago) tiene más memoria |
| `Port scan timeout reached` | n8n no abrió el puerto a tiempo | Revisa el log: normalmente es la base de datos (Supabase pausado o contraseña cambiada). **Despertar** en el panel y vuelve a desplegar |
| `HTTP health check failed` durante un deploy | n8n no terminó de arrancar en 15 min (primer arranque lento o BD inaccesible) | Revisa *Logs*: si ves errores de conexión a Postgres, despierta Supabase; luego **Manual Deploy** |
| Pantalla de carga de Render (~1 min) al abrir n8n | El servicio estaba dormido | Normal en el plan Free; espera o usa **Despertar** |
| Servicio *Suspended* | Se acabaron las 750 h del workspace o lo suspendió Render | Panel → **Despertar** (hace *resume*). Si fue por horas, hay que esperar al mes siguiente |
| `Unauthorized` al conectar Render | Llave mal copiada, revocada o de otro workspace | Crea una llave nueva (A2) y vuelve a conectar |

---

## Para el administrador

- **Repositorio público.** Render construye desde `N4_REPO_URL` (por defecto `https://github.com/amadevss/4n4-cloud`). Si usas un fork, debe ser **público** y contener `motor-n8n/`.
- **Actualizar el motor** (flujos nuevos, versión de n8n): haz push al repo. Como el auto-deploy está apagado, los servicios existentes no cambian hasta que se construya una imagen nueva. Usa **Manual Deploy → Deploy latest commit** en Render después de integrar los cambios. **Restaurar ejemplos** puede reutilizar la última imagen y solo importa los flujos faltantes; no actualiza los existentes.
- Variables de la app relacionadas: `N4_REPO_URL`, `N4_REPO_RAMA`, `N4_RENDER_REGION` (opcionales; ver [`.env.example`](../.env.example)).
