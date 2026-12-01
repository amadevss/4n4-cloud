# Pendientes de prueba (primera instalación real)

El código compila (`tsc`, `eslint`, `next build`) y se revisó de forma independiente, pero **no se ha probado contra cuentas reales**. En la primera instalación, revisa estos puntos en orden:

## Render (motor `motor-n8n/`)
- [ ] Render construye `motor-n8n/Dockerfile` desde el repo **público** (`N4_REPO_URL`, rama `N4_REPO_RAMA`) con `dockerContext: "motor-n8n"` (log del deploy → *Build successful*). Medir cuántos minutos de build gasta cada deploy (Hobby incluye 500/mes).
- [ ] Primer arranque con Supabase vacío: en *Logs* aparecen `Consultando los flujos existentes…` → `Importando 7 de 7 flujos…` → `Preparación terminada en N s; arranco n8n` y luego n8n en línea. Anotar N (CPU compartida: puede ser lento). Confirmar que Render **no** corta el deploy por *Port scan timeout* (el motor sirve "Preparando…" en `$PORT` mientras tanto) ni por el límite de 15 min del health check.
- [ ] Al entrar con el correo y la contraseña, los 7 flujos pertenecen al usuario (no hay un segundo usuario "cascarón" en *Settings → Users*).
- [ ] **Memoria**: en *Metrics* ver la RAM en reposo y al ejecutar un flujo de IA (03–06). Si aparece *Out of memory* en *Events*, bajar `NODE_OPTIONS` a `--max-old-space-size=288` (o 256) y repetir. Revisar también que el runner de JS (nodo *Code*) funcione con `N8N_RUNNERS_MAX_OLD_SPACE_SIZE=80`.
- [ ] **Latido**: tras 30+ min sin abrir n8n, el servicio sigue despierto (sin pantalla de carga) y en *Logs* no aparecen `Latido: sin respuesta…`. Confirmar que la petición a la propia URL cuenta como tráfico entrante para Render.
- [ ] Horas: un servicio 24/7 usa ~720–744 h; confirmar en *Billing → Usage* que no se pasa de 750 h con un solo servicio.
- [ ] Cambiar variables (`N4_PRECARGA`, `N4_SYNC_CREDENCIALES`, claves) + `POST /v1/services/{id}/deploys` aplica los valores nuevos; confirmar si un cambio de variable **sin** deploy se aplica al despertar o reiniciar (el backend pone `N4_PRECARGA=0` sin desplegar).
- [ ] Con `N4_SYNC_CREDENCIALES=1` y clave de OpenAI: aparece "Credenciales listas" y la credencial "OpenAI (4n4)" funciona en el flujo 03.
- [ ] n8n se ve dentro del iframe en Chrome/Edge; en Safari usar "Abrir en pestaña nueva".
- [ ] Formularios y chat (URLs de producción) usan `https://<servicio>.onrender.com/` (variable `N8N_WEBHOOK_URL` calculada desde `RENDER_EXTERNAL_HOSTNAME`).

## Supabase
- [ ] El proyecto se crea en `us-west-1` y llega a `ACTIVE_HEALTHY`.
- [ ] La consulta SQL con varias sentencias (`/database/query`) crea los esquemas `n8n` y `n4`.
- [ ] n8n conecta por el pooler en el puerto 5432 (modo sesión) desde Render y corre sus migraciones (las corre el CLI de la precarga, antes del servidor).
- [ ] Si alguna vez se usa la ruta de cambio de contraseña de BD (`PATCH /v1/projects/{ref}/database/password`), confirmar que existe.
- [ ] Si aparece "Reconectar Supabase" seguido, puede ser la rotación del refresh token con varias peticiones a la vez.

## Windows
- [ ] Ejecutar `Instalar 4n4.bat` en un Windows 10/11 real.
- [ ] Confirmar la huella SHA256 de respaldo de Node v24.20.0 en `windows/instalar-4n4.ps1` (solo se usa si no se puede descargar `SHASUMS256.txt`).

## Conocido / aceptado
- Cerrar sesión con el botón "Salir" borra las conexiones del dispositivo. Si solo expira la sesión de Google y entra otra persona en la misma computadora, las conexiones anteriores siguen ahí: en computadoras compartidas, pide que usen "Salir".
- Si se elimina una clave opcional, la credencial queda en n8n con el valor anterior (bórrala desde n8n).
- El enlace de Instagram del pie apunta a instagram.com/ingbryanoliveros.
