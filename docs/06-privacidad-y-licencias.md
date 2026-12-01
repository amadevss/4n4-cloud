# 6. Privacidad, datos y licencias

## Dónde vive cada dato

4n4 Cloud **no tiene base de datos propia**. El servidor (Vercel) no guarda usuarios, flujos ni claves: solo procesa peticiones y responde.

| Dato | Dónde se guarda | Quién lo controla |
|---|---|---|
| Sesión de Google | Cookie cifrada de Auth.js en el navegador | El usuario (cerrar sesión la borra) |
| API key de Render y tokens OAuth de Supabase | Cookies `n4_render` / `n4_sb` cifradas (JWE con `AUTH_SECRET`), `httpOnly` | El usuario (Desconectar, o revocar la llave en Render / el acceso en Supabase) |
| Claves de IA opcionales (OpenAI, Anthropic, Gemini) | Cookie `n4_claves` cifrada **y** como variable de entorno de su servicio de Render | El usuario; la app nunca las devuelve al navegador |
| Contraseña de la base de datos durante la instalación | Cookie `n4_tmp` cifrada, 1 hora | Se borra/expira al terminar |
| Estado no secreto (cuentas, instancia, avances) | `localStorage` del navegador (`4n4:estado:v1`) | El usuario |
| Flujos, credenciales, ejecuciones de n8n | Proyecto **de Supabase del usuario**, esquema `n8n` (credenciales cifradas con su `N8N_ENCRYPTION_KEY`) | El usuario |
| Copia del estado y secretos de la instancia | Tabla `n4.estado` en **su** Supabase (la fila `secretos` nunca viaja al navegador) | El usuario |
| Configuración de n8n | Variables de entorno de **su** servicio de Render | El usuario |
| Instalación local (Windows) | `%LOCALAPPDATA%\4n4\datos` en su computadora | El usuario |

Consecuencias prácticas:

- Si el administrador de 4n4 Cloud apaga la app, **los n8n de los usuarios siguen funcionando** en sus cuentas.
- El administrador **no puede** ver los flujos ni las claves de los usuarios.
- Si el usuario borra su proyecto de Supabase, se pierden sus datos (borrar el servicio de Render no borra flujos: viven en Supabase y la llave de cifrado también queda en `n4.estado`): no hay copia en otro lado. Por eso existe **Exportar**.
- Los datos de n8n quedan en la región elegida de Supabase (por defecto `us-west-1`, EE. UU.). Para información sensible de clientes (datos fiscales, RFC, etc.), el despacho debe evaluarlo con su aviso de privacidad (LFPDPPP).
- Lo que se envía a un proveedor de IA (OpenAI, etc.) desde un flujo queda sujeto a las políticas de ese proveedor.

La página `/privacidad` de la app resume esto para el usuario final.

## Licencia de n8n — precaución

n8n **no** es software de código abierto en sentido OSI: se distribuye bajo la **Sustainable Use License** (y partes bajo la *n8n Enterprise License*). Léela completa: <https://docs.n8n.io/sustainable-use-license/>

Resumen (no es asesoría legal):

- Permite usar n8n para **fines internos de negocio** y uso personal/no comercial, y modificarlo para esos fines.
- **No** permite ofrecer n8n como servicio a terceros a cambio de pago (p. ej. vender "hosting de n8n") ni redistribuirlo comercialmente, salvo acuerdo con n8n.

Cómo encaja 4n4 Cloud:

- Cada usuario **instala n8n en sus propias cuentas** (Render y Supabase) para uso interno de su despacho. 4n4 Cloud solo automatiza esa instalación; no aloja n8n ni cobra por él.
- La capacitación y la consultoría (enseñar a usar n8n, diseñar flujos) son servicios distintos del software.
- **Antes de cobrar por 4n4 Cloud como servicio de hospedaje**, empaquetarlo como producto comercial o administrar n8n de terceros a cambio de pago, revisa la licencia y, si aplica, contacta a n8n (<https://n8n.io/embed/> o licencia comercial).
- No se modifica el código de n8n: se usa la imagen oficial `n8nio/n8n` y el paquete npm `n8n`.

## Marcas

- **4n4 Cloud no está afiliado, patrocinado ni respaldado por n8n GmbH.** "n8n" y su logotipo son marcas de n8n GmbH; se mencionan solo para describir con qué software es compatible.
- Render, Supabase, Google, Vercel, GitHub y OpenAI son marcas de sus respectivos dueños; 4n4 Cloud tampoco está afiliado a ellos.
- No uses el logotipo de n8n como logotipo de 4n4 Cloud.

## Otras licencias

- Node.js (instalador local): licencia MIT, descargado del sitio oficial y verificado con SHA256.
- Dependencias de la app (Next.js, Auth.js, jose, bcryptjs, Tailwind): licencias permisivas (MIT/ISC/Apache-2.0); ver `package-lock.json`.

---

4n4 Cloud · Ing. Bryan Oliveros Pérez · @ingbryanoliveros · bryanoliveros.com
