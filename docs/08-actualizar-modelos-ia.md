# Actualizar los modelos de IA de 4n4 Cloud

OpenAI retirará `gpt-4o-mini` el **14 de enero de 2027**. Los ejemplos del paquete KGF usan ahora `gpt-6-luna` en nuevas instalaciones, tanto en Render como en el ZIP de Windows. El modelo sigue utilizando la credencial **OpenAI (4n4)** de cada usuario: no se necesita cambiarla si la cuenta tiene acceso al modelo y saldo. El uso de IA se cobra por OpenAI, no por 4n4 Cloud.

## Si ya tienes 4n4 instalado (Render o Windows)

Tu instalación no se actualiza sobrescribiendo los flujos que ya tienes. Aunque actualices el ZIP, el motor o pulses **Restaurar ejemplos**, la precarga solo añade ejemplos que no existan. En Render, después de que esta versión se fusione a main, abre el servicio en el panel de Render y selecciona **Manual Deploy → Deploy latest commit** para obtener la versión nueva del motor. El despliegue automático está desactivado en las instalaciones de 4n4 y Restaurar ejemplos puede reutilizar la imagen desplegada; no asumas que ese botón por sí solo descargará el código nuevo. Así se protegen las personalizaciones, conexiones y credenciales.

1. Entra a tu n8n desde el panel o, en Windows, con **Abrir 4n4**.
2. Antes de editar, abre cada flujo y descarga una copia desde el menú del editor (el JSON puede incluir datos de prueba; guárdalo de forma privada).
3. Abre el nodo **Modelo OpenAI** en los siguientes cuatro ejemplos:
   - 03 — Chatbot asistente KGF.
   - 04 — Chatbot + herramientas.
   - 05 — Redactor de correos.
   - 06 — Clasificador de correos.
4. En **Model**, selecciona `gpt-6-luna`. Si no aparece en la lista pero tu cuenta tiene acceso, cambia el modo de **From List** a **ID** y escribe `gpt-6-luna`.
5. En **Options → Add Option → Extra Body**, escribe el siguiente JSON. Si ya tienes otras opciones en ese campo, incorpora solamente la propiedad `reasoning_effort` al objeto existente y conserva las demás:

   ```json
   {
     "reasoning_effort": "none"
   }
   ```

   El modo `none` es necesario para las llamadas a herramientas con Chat Completions. No uses el selector de Reasoning Effort (Low/Medium/High) para esos agentes. No actives Responses API solo para realizar esta actualización.
6. Conserva la credencial y las conexiones del flujo. Guarda los cambios.
7. Ejecuta primero una prueba manual con datos de ejemplo, sin información real de clientes:
   - 03: pregunta algo sencillo al asistente.
   - 04: pide calcular 1,500 USD con IVA, y verifica las herramientas en el historial de la ejecución.
   - 05: redacta un correo ficticio.
   - 06: clasifica un correo ficticio y verifica las categorías.
8. Si tienes otros flujos personalizados que usan `gpt-4o-mini`, revísalos individualmente: no los reemplaces ni borres.

Si no puedes seleccionar el modelo, verifica en tu cuenta de OpenAI que el proyecto tenga acceso y saldo. Si **Extra Body** no aparece, confirma que tu instalación de n8n sea la versión soportada por 4n4 (`2.49.9` en esta entrega); no intentes forzar una actualización ni importar el JSON completo encima de tu flujo. No compartas la clave de API ni los datos de clientes al reportar un error.

## Para el administrador

- Conservamos los IDs de los siete flujos y los IDs de las credenciales.
- Los ejemplos 03–06 mantienen el nodo de modelo OpenAI versión 1.2 y usan Chat Completions con `reasoning_effort: none`.
- El ZIP de Windows se regenera a partir de los JSON del motor. Ejecuta `node scripts/empaquetar-windows.mjs` y `python3 scripts/verificar-modelos-ejemplos.py` antes de publicar.
- La prueba automática valida la configuración de los modelos, IDs y equivalencia del ZIP; no envía solicitudes de pago a OpenAI. El acceso y el comportamiento de la cuenta se comprueban con las pruebas manuales anteriores.

Referencias oficiales:
- [Retiro de modelos de OpenAI](https://developers.openai.com/api/docs/deprecations)
- [GPT-6 Luna y compatibilidad de herramientas](https://developers.openai.com/api/docs/models/gpt-6-luna)
- [Nodo OpenAI Chat Model en n8n](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.lmchatopenai/)
