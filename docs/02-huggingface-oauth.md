# 2. Hugging Face: app OAuth y Space plantilla

Hugging Face (HF) es donde corre el n8n de cada usuario, **en su propia cuenta**, como un Space de Docker gratuito. Esta guía tiene dos partes:

- **Parte A** — App OAuth: permite que 4n4 Cloud cree el Space en la cuenta del usuario. Produce `HF_CLIENT_ID` y `HF_CLIENT_SECRET`.
- **Parte B** — Space plantilla: la imagen de n8n (`space/` de este repo) que se duplica para cada usuario. Produce `N4_TEMPLATE_SPACE`.

---

## Parte A. Crear la app OAuth

1. Inicia sesión en <https://huggingface.co> con la cuenta dueña de la app (p. ej. la tuya).
2. Abre <https://huggingface.co/settings/applications/new> (Settings → **Connected Apps** / **Applications** → *Create App*).
3. Llena el formulario:

   | Campo | Valor |
   |---|---|
   | Application name | `4n4 Cloud` |
   | Homepage URL | `N4_APP_URL` (p. ej. `https://4n4.bryanoliveros.com`) |
   | Logo URL | opcional (URL pública de un PNG cuadrado) |
   | Scopes | `openid`, `profile`, `email`, `manage-repos` |
   | Redirect URLs | `${N4_APP_URL}/api/conectar/hf/callback` y `http://localhost:3000/api/conectar/hf/callback` |

   - `manage-repos` permite **crear, configurar y reiniciar** el Space `usuario/4n4-n8n` en la cuenta del usuario. Sin él la instalación falla.
   - La Redirect URL debe coincidir **exactamente** (protocolo, dominio, ruta). HF solo acepta cualquier puerto en URLs `http://localhost`.
   - Deja la app **con secreto** (no "pública"): 4n4 Cloud intercambia el código en el servidor con `client_secret` + PKCE.
4. **Create**. Copia los valores:

   ```env
   HF_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   HF_CLIENT_SECRET=xxxxxxxxxxxxxxxx
   ```

   > Si pierdes el secreto, genera uno nuevo desde la misma página de la app.

No hay proceso de revisión: cualquier usuario de HF puede autorizar la app y verá una ventana con los permisos que pide.

Referencia: <https://huggingface.co/docs/hub/oauth>

---

## Parte B. Publicar el Space plantilla

El Space plantilla es **público** y no tiene secretos: sin base de datos configurada muestra una página informativa. Cada usuario recibe una copia (`POST /api/spaces/{plantilla}/duplicate`) con sus propios secretos.

### B1. Crear el Space vacío

1. Abre <https://huggingface.co/new-space>.
2. Llena:
   - **Owner**: tu usuario (p. ej. `bryanoliveros`).
   - **Space name**: `4n4-n8n-plantilla`.
   - **License**: opcional (n8n usa la *Sustainable Use License*; ver [06-privacidad-y-licencias.md](06-privacidad-y-licencias.md)).
   - **Select the Space SDK**: **Docker** → plantilla **Blank**.
   - **Space hardware**: **CPU basic · Free**.
   - **Visibility**: **Public** (obligatorio: un Space privado no se puede duplicar desde otra cuenta).
3. **Create Space**.

### B2. Subir el contenido de `space/`

Necesitas un **token de acceso** con permiso de escritura: <https://huggingface.co/settings/tokens> → *Create new token* → tipo **Write** (o *Fine-grained* con escritura sobre ese Space).

**Opción 1 — CLI `hf` (recomendada)**

```bash
pip install -U "huggingface_hub[cli]"     # instala el comando hf
hf auth login                              # pega tu token Write
cd 4n4-cloud
hf upload bryanoliveros/4n4-n8n-plantilla ./space . --repo-type=space \
  --commit-message "4n4: plantilla n8n"
```

(En versiones anteriores el comando se llamaba `huggingface-cli upload`, con los mismos argumentos.)

**Opción 2 — Git**

```bash
git clone https://huggingface.co/spaces/bryanoliveros/4n4-n8n-plantilla hf-plantilla
cp -r 4n4-cloud/space/. hf-plantilla/
cd hf-plantilla
git add -A && git commit -m "4n4: plantilla n8n"
git push      # usuario: tu usuario de HF · contraseña: el token Write
```

El archivo `space/README.md` ya trae la cabecera YAML que HF necesita (`sdk: docker`, `app_port: 5678`). **No la borres.**

### B3. Verificar

1. En la página del Space verás **Building** y luego **Running** (la primera construcción tarda de 3 a 8 minutos).
2. Al abrirlo debe aparecer la **página informativa** de 4n4 (es lo correcto: la plantilla no tiene base de datos).
3. Si queda en **Build error** o **Runtime error**, revisa la pestaña **Logs**.

### B4. Configurar la app

```env
N4_TEMPLATE_SPACE=bryanoliveros/4n4-n8n-plantilla
```

### Actualizar la plantilla

Cada vez que cambies `space/` (p. ej. flujos nuevos en `space/workflows/kgf/` o una versión nueva de n8n en el `Dockerfile`), vuelve a ejecutar el paso B2.

- Los Spaces **ya creados** de los usuarios **no** se actualizan solos: son copias independientes.
- Para que un usuario reciba los flujos que le falten, en su panel usa **Restaurar ejemplos** (pone `N4_PRECARGA=1` y reinicia).

### Notas del plan gratuito de HF (verificar en <https://huggingface.co/pricing>)

- Un Space gratuito (CPU basic) **se duerme** tras un periodo sin visitas (actualmente ~48 h). El Space de 4n4 hace un "latido" a sí mismo cada 6 h para evitarlo, y desde el panel siempre puedes **Despertar**.
- Los Spaces gratuitos **no tienen disco persistente**: por eso n8n guarda todo en el Supabase del usuario.
- Un Space público expone su URL, pero n8n pide correo y contraseña para entrar.
