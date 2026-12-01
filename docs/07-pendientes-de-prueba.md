# Pendientes de prueba (primera instalación real)

El código compila (`tsc`, `eslint`, `next build`) y se revisó de forma independiente, pero **no se ha probado contra cuentas reales**. En la primera instalación, revisa estos puntos en orden:

## Hugging Face
- [ ] El Space plantilla construye con `n8nio/n8n:2.49.9` (pestaña *Logs → Build*).
- [ ] Duplicar el Space desde la app (cuerpo `visibility:"public"`, `hardware:"cpu-basic"`) funciona con el scope `manage-repos`.
- [ ] Cambiar una variable (`N4_PRECARGA`) reinicia el Space.
- [ ] Los logs `[4n4]` muestran: n8n listo → 7 flujos importados → credenciales (si hay claves).
- [ ] El "latido" cada 6 h evita que el Space gratuito se duerma (si no, abrir el panel lo despierta).
- [ ] n8n se ve dentro del iframe en Chrome/Edge; en Safari usar "Abrir en pestaña nueva".

## Supabase
- [ ] El proyecto se crea en `us-west-1` y llega a `ACTIVE_HEALTHY`.
- [ ] La consulta SQL con varias sentencias (`/database/query`) crea los esquemas `n8n` y `n4`.
- [ ] n8n conecta por el pooler en el puerto 5432 (modo sesión) y corre sus migraciones.
- [ ] Si alguna vez se usa la ruta de cambio de contraseña de BD (`PATCH /v1/projects/{ref}/database/password`), confirmar que existe.
- [ ] Si aparece "Reconectar Supabase" seguido, puede ser la rotación del refresh token con varias peticiones a la vez.

## Windows
- [ ] Ejecutar `Instalar 4n4.bat` en un Windows 10/11 real.
- [ ] Confirmar la huella SHA256 de respaldo de Node v24.20.0 en `windows/instalar-4n4.ps1` (solo se usa si no se puede descargar `SHASUMS256.txt`).

## Conocido / aceptado
- Cerrar sesión con el botón "Salir" borra las conexiones del dispositivo. Si solo expira la sesión de Google y entra otra persona en la misma computadora, las conexiones anteriores siguen ahí: en computadoras compartidas, pide que usen "Salir".
- Si se elimina una clave opcional, la credencial queda en n8n con el valor anterior (bórrala desde n8n).
- El enlace de Instagram del pie apunta a instagram.com/ingbryanoliveros.
