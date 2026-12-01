import "server-only";

import type { EtapaServicio } from "@/lib/tipos";
import { NOMBRE_INSTANCIA } from "./config";
import { pedir, mensajeExterno, type RespuestaHttp } from "./http";
import { ErrorApi } from "./respuestas";
import { COOKIE, leerCookie, type CookieRender } from "./sesion";

/**
 * Cliente mínimo de la API REST de Render (https://api.render.com/v1, Bearer API key).
 * Rutas y cuerpos verificados contra la referencia OpenAPI de api-docs.render.com (dic 2026):
 *  - list-owners:      GET    /owners                         → [{owner:{id,name,email,type:"user"|"team"}, cursor}]
 *  - list-services:    GET    /services?ownerId=&name=&type=  → [{service, cursor}] (filtros = listas; name: exacto o parcial no documentado)
 *  - retrieve-service: GET    /services/{id}                  → service (sin envoltura): {id,name,ownerId,suspended:"suspended"|"not_suspended",serviceDetails:{url}}
 *  - create-service:   POST   /services                       → 201 {service, deployId}
 *  - get-env-vars:     GET    /services/{id}/env-vars?limit≤100 → [{envVar:{key,value}, cursor}]
 *  - update-env-vars:  PUT    /services/{id}/env-vars         → REEMPLAZA todas (las omitidas se borran)
 *  - update-env-var:   PUT    /services/{id}/env-vars/{key}   {value}
 *  - delete-env-var:   DELETE /services/{id}/env-vars/{key}   → 204
 *  - create-deploy:    POST   /services/{id}/deploys          {deployMode:"deploy_only"|"build_and_deploy"} → 201 | 202
 *  - list-deploys:     GET    /services/{id}/deploys?limit=1  → [{deploy:{id,status,...}, cursor}]
 *  - restart-service:  POST   /services/{id}/restart          → 200
 *  - resume-service:   POST   /services/{id}/resume           → 202
 * Cambiar variables NO despliega solo: hay que llamar a create-deploy.
 * Límites: POST /services 20/h; deploy/resume 10/min/servicio; otros POST/PUT/DELETE 30/min; GET 400/min → 429.
 */

export const RENDER = "https://api.render.com/v1";

const MSJ_CLAVE_INVALIDA = "Tu clave de Render ya no es válida, vuelve a pegarla";

/* ───────────── Sesión (cookie n4_render) ───────────── */

/** Formato de la API key: sin espacios, ASCII visible, longitud razonable. Devuelve el error o null. */
export function errorApiKey(valor: unknown): string | null {
  if (typeof valor !== "string" || !valor.trim()) return "Pega tu clave de API de Render.";
  const limpia = valor.trim();
  if (/\s/.test(limpia)) return "La clave de Render no debe tener espacios. Cópiala de nuevo.";
  if (limpia.length < 16 || limpia.length > 256 || !/^[\x21-\x7e]+$/.test(limpia)) {
    return "La clave de Render no tiene un formato válido. Cópiala de nuevo desde Account Settings → API Keys.";
  }
  return null;
}

export function validarOwnerId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z]{2,8}-[a-z0-9]{6,64}$/.test(id);
}

export function validarServiceId(id: unknown): id is string {
  return typeof id === "string" && /^srv-[a-z0-9]{6,64}$/.test(id);
}

/** Cookie `n4_render` vigente. Sin cookie → 409 `render_no_conectado`. */
export async function sesionRender(): Promise<CookieRender> {
  const c = await leerCookie<CookieRender>(COOKIE.render);
  if (!c?.apiKey || !c.ownerId) {
    throw new ErrorApi(409, "Primero conecta tu cuenta de Render.", "render_no_conectado");
  }
  return c;
}

/* ───────────── Llamadas a la API ───────────── */

async function render<T>(apiKey: string, ruta: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<RespuestaHttp<T>> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${apiKey}`);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const r = await pedir<T>(`${RENDER}${ruta}`, { ...init, headers });
  if (r.status === 401) throw new ErrorApi(401, MSJ_CLAVE_INVALIDA, "token_expirado");
  return r;
}

function fallaRender(r: RespuestaHttp<unknown>, accion: string): never {
  const detalle = mensajeExterno(r);
  console.error(`[4n4] Render ${accion}:`, r.status, detalle);
  if (r.status === 403) {
    throw new ErrorApi(403, `Render no dio permiso para ${accion}. Revisa que la clave sea del workspace correcto.`);
  }
  if (r.status === 404) throw new ErrorApi(404, `Render no encontró el recurso al ${accion}.`);
  if (r.status === 429) {
    throw new ErrorApi(429, "Render está limitando las peticiones. Espera un minuto e intenta de nuevo.");
  }
  if (r.status === 400 || r.status === 402 || r.status === 409) {
    const extra = detalle ? ` (Render: ${detalle.slice(0, 200)})` : "";
    throw new ErrorApi(r.status === 402 ? 402 : 400, `Render rechazó la petición al ${accion}.${extra}`);
  }
  throw new ErrorApi(502, `Render respondió con un error al ${accion}. Intenta de nuevo en unos minutos.`);
}

function rutaServicio(id: string): string {
  if (!validarServiceId(id)) throw new ErrorApi(400, "El identificador del servicio de Render no es válido.");
  return `/services/${encodeURIComponent(id)}`;
}

/* ───────────── Workspaces ───────────── */

export interface WorkspaceRender {
  id: string;
  nombre: string;
  email?: string;
  tipo: "user" | "team" | string;
}

export async function listarOwners(apiKey: string): Promise<WorkspaceRender[]> {
  const r = await render<{ owner?: { id?: string; name?: string; email?: string; type?: string } }[]>(apiKey, "/owners?limit=100");
  if (!r.ok || !Array.isArray(r.datos)) fallaRender(r, "consultar tus workspaces");
  return r.datos
    .map((x) => x?.owner)
    .filter((o): o is { id: string; name?: string; email?: string; type?: string } => typeof o?.id === "string")
    .map((o) => ({ id: o.id, nombre: o.name || o.email || o.id, email: o.email, tipo: o.type ?? "user" }));
}

/* ───────────── Servicios ───────────── */

interface ServicioApi {
  id: string;
  name: string;
  ownerId?: string;
  type?: string;
  suspended?: "suspended" | "not_suspended";
  serviceDetails?: { url?: string };
}

export interface ServicioRender {
  id: string;
  nombre: string;
  ownerId?: string;
  url?: string;
  suspendido: boolean;
}

function aServicio(s: ServicioApi): ServicioRender {
  return {
    id: s.id,
    nombre: s.name,
    ownerId: s.ownerId,
    url: urlSegura(s.serviceDetails?.url),
    suspendido: s.suspended === "suspended",
  };
}

/** Solo aceptamos URLs https de onrender.com (son las que hacemos ping desde el servidor). */
function urlSegura(url: unknown): string | undefined {
  if (typeof url !== "string") return undefined;
  try {
    const u = new URL(url);
    if (u.protocol === "https:" && u.hostname.endsWith(".onrender.com")) return u.origin;
  } catch {
    /* URL inválida */
  }
  return undefined;
}

export async function listarServicios(apiKey: string, ownerId: string, nombre?: string): Promise<ServicioRender[]> {
  const q = new URLSearchParams({ ownerId, type: "web_service", includePreviews: "false", limit: "100" });
  if (nombre) q.set("name", nombre);
  const r = await render<{ service?: ServicioApi }[]>(apiKey, `/services?${q.toString()}`);
  if (!r.ok || !Array.isArray(r.datos)) fallaRender(r, "listar tus servicios");
  return r.datos
    .map((x) => x?.service)
    .filter((s): s is ServicioApi => typeof s?.id === "string")
    .map(aServicio);
}

/** El servicio "4n4-n8n" del workspace (coincidencia exacta del nombre), o null. */
export async function buscarServicioInstancia(apiKey: string, ownerId: string): Promise<ServicioRender | null> {
  const lista = await listarServicios(apiKey, ownerId, NOMBRE_INSTANCIA);
  return lista.find((s) => s.nombre === NOMBRE_INSTANCIA) ?? null;
}

/** null si no existe (404). */
export async function obtenerServicio(apiKey: string, id: string): Promise<ServicioRender | null> {
  const r = await render<ServicioApi>(apiKey, rutaServicio(id));
  if (r.status === 404) return null;
  if (!r.ok || typeof r.datos?.id !== "string") fallaRender(r, "consultar tu servicio");
  return aServicio(r.datos);
}

export interface ParClaveValor {
  key: string;
  value: string;
}

export interface OpcionesCrear {
  ownerId: string;
  repo: string;
  rama: string;
  region: string;
  envVars: ParClaveValor[];
}

/**
 * Crea el web_service "4n4-n8n" (plan free, runtime docker, contexto motor-n8n/, auto-deploy apagado).
 * Render arranca el primer deploy solo (la respuesta trae `deployId`).
 * El repo es público: Render lo clona por URL sin conectar GitHub (sin auto-deploys).
 */
export async function crearServicio(apiKey: string, o: OpcionesCrear): Promise<{ id: string; url?: string; deployId?: string }> {
  const r = await render<{ service?: ServicioApi; deployId?: string }>(apiKey, "/services", {
    method: "POST",
    timeoutMs: 15_000,
    body: JSON.stringify({
      type: "web_service",
      name: NOMBRE_INSTANCIA,
      ownerId: o.ownerId,
      repo: o.repo,
      branch: o.rama,
      autoDeployTrigger: "off",
      envVars: o.envVars,
      serviceDetails: {
        runtime: "docker",
        plan: "free",
        region: o.region,
        healthCheckPath: "/healthz",
        numInstances: 1,
        envSpecificDetails: { dockerContext: "motor-n8n", dockerfilePath: "motor-n8n/Dockerfile" },
      },
    }),
  });
  if (!r.ok || typeof r.datos?.service?.id !== "string") fallaRender(r, "crear tu servicio");
  return { id: r.datos.service.id, url: urlSegura(r.datos.service.serviceDetails?.url), deployId: r.datos.deployId };
}

/* ───────────── Variables de entorno ───────────── */

export async function leerVariables(apiKey: string, id: string): Promise<Map<string, string>> {
  const vars = new Map<string, string>();
  let cursor: string | undefined;
  for (let pagina = 0; pagina < 5; pagina++) {
    const q = new URLSearchParams({ limit: "100" });
    if (cursor) q.set("cursor", cursor);
    const r = await render<{ envVar?: { key?: string; value?: string }; cursor?: string }[]>(
      apiKey,
      `${rutaServicio(id)}/env-vars?${q.toString()}`,
    );
    if (!r.ok || !Array.isArray(r.datos)) fallaRender(r, "leer las variables del servicio");
    for (const x of r.datos) {
      if (typeof x?.envVar?.key === "string") vars.set(x.envVar.key, x.envVar.value ?? "");
    }
    if (r.datos.length < 100) break;
    cursor = r.datos[r.datos.length - 1]?.cursor;
    if (!cursor) break;
  }
  return vars;
}

export async function establecerVariable(apiKey: string, id: string, key: string, value: string): Promise<void> {
  const r = await render<unknown>(apiKey, `${rutaServicio(id)}/env-vars/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify({ value }),
  });
  if (!r.ok) fallaRender(r, `guardar la variable ${key}`);
}

export async function borrarVariable(apiKey: string, id: string, key: string): Promise<void> {
  const r = await render<unknown>(apiKey, `${rutaServicio(id)}/env-vars/${encodeURIComponent(key)}`, { method: "DELETE" });
  if (!r.ok && r.status !== 404) fallaRender(r, `borrar la variable ${key}`);
}

/**
 * Aplica cambios de variables (valor = poner, null = quitar) SIN borrar las demás.
 *  - Pocos cambios: un PUT/DELETE por clave, en secuencia (límite de 30/min).
 *  - Muchos cambios: lee todas, mezcla y reemplaza con un solo PUT (2 llamadas en total).
 * Devuelve las variables resultantes si se leyeron (modo mezcla), o null.
 */
export async function aplicarVariables(
  apiKey: string,
  id: string,
  cambios: Record<string, string | null>,
  /** Variables ya leídas con `leerVariables` (fuerza el modo mezcla sin volver a leer). */
  base?: Map<string, string>,
): Promise<Map<string, string> | null> {
  const entradas = Object.entries(cambios);
  if (!base && entradas.length <= 4) {
    for (const [k, v] of entradas) {
      if (v === null) await borrarVariable(apiKey, id, k);
      else await establecerVariable(apiKey, id, k, v);
    }
    return null;
  }
  const vars = new Map(base ?? (await leerVariables(apiKey, id)));
  for (const [k, v] of entradas) {
    if (v === null) vars.delete(k);
    else vars.set(k, v);
  }
  const r = await render<unknown>(apiKey, `${rutaServicio(id)}/env-vars`, {
    method: "PUT",
    body: JSON.stringify([...vars].map(([key, value]) => ({ key, value }))),
  });
  if (!r.ok) fallaRender(r, "guardar las variables del servicio");
  return vars;
}

/* ───────────── Deploys y ciclo de vida ───────────── */

/**
 * Lanza un deploy. `deploy_only` reusa la última imagen construida (más rápido; aplica variables nuevas);
 * si Render lo rechaza (p. ej. aún no hay build exitoso) se repite como `build_and_deploy`.
 */
export async function desplegar(apiKey: string, id: string, modo: "deploy_only" | "build_and_deploy" = "build_and_deploy"): Promise<void> {
  const r = await render<unknown>(apiKey, `${rutaServicio(id)}/deploys`, {
    method: "POST",
    body: JSON.stringify({ deployMode: modo }),
  });
  if (r.ok) return;
  if (modo === "deploy_only" && (r.status === 400 || r.status === 409 || r.status === 404 || r.status === 410)) {
    console.warn("[4n4] Render deploy_only rechazado, se reintenta con build_and_deploy:", r.status, mensajeExterno(r));
    return desplegar(apiKey, id, "build_and_deploy");
  }
  fallaRender(r, "desplegar tu servicio");
}

export async function reiniciarServicio(apiKey: string, id: string): Promise<void> {
  const r = await render<unknown>(apiKey, `${rutaServicio(id)}/restart`, { method: "POST" });
  if (!r.ok) fallaRender(r, "reiniciar tu servicio");
}

export async function reanudarServicio(apiKey: string, id: string): Promise<void> {
  const r = await render<unknown>(apiKey, `${rutaServicio(id)}/resume`, { method: "POST" });
  if (!r.ok) fallaRender(r, "reanudar tu servicio");
}

export async function estadoUltimoDeploy(apiKey: string, id: string): Promise<string | null> {
  const r = await render<{ deploy?: { status?: string } }[]>(apiKey, `${rutaServicio(id)}/deploys?limit=1`);
  if (r.status === 404) return null;
  if (!r.ok || !Array.isArray(r.datos)) fallaRender(r, "consultar el último deploy");
  const s = r.datos[0]?.deploy?.status;
  return typeof s === "string" ? s : null;
}

/** Etapa a partir del último deploy (sin contar la salud de n8n). */
export function etapaDeDeploy(status: string | null): EtapaServicio {
  switch (status) {
    case null:
      return "CREANDO";
    case "created":
    case "queued":
    case "build_in_progress":
      return "CONSTRUYENDO";
    case "update_in_progress":
    case "pre_deploy_in_progress":
      return "DESPLEGANDO";
    case "live":
      return "EN_LINEA";
    case "build_failed":
    case "update_failed":
    case "pre_deploy_failed":
      return "ERROR_CONSTRUCCION";
    case "canceled":
    case "deactivated":
      return "ERROR";
    default:
      return "DESCONOCIDO";
  }
}

export interface EstadoServicio {
  existe: boolean;
  etapa: EtapaServicio;
  url: string;
  /** n8n respondió 200 en /healthz */
  enLinea: boolean;
  suspendido: boolean;
}

/**
 * Servicio + último deploy + `GET {url}/healthz`.
 * Deploy "live" pero healthz no responde a tiempo → DORMIDO (el ping mismo empieza a despertarlo).
 * Mientras un deploy nuevo avanza, la versión anterior puede seguir en línea: `enLinea` lo refleja.
 */
export async function estadoServicio(apiKey: string, id: string): Promise<EstadoServicio> {
  const servicio = await obtenerServicio(apiKey, id);
  if (!servicio) return { existe: false, etapa: "DESCONOCIDO", url: "", enLinea: false, suspendido: false };
  const url = servicio.url ?? "";
  if (servicio.suspendido) return { existe: true, etapa: "SUSPENDIDO", url, enLinea: false, suspendido: true };

  let etapa = etapaDeDeploy(await estadoUltimoDeploy(apiKey, id));
  const vale = url && etapa !== "CREANDO" && etapa !== "ERROR";
  const enLinea = vale ? await saludN8n(url) : false;
  if (etapa === "EN_LINEA" && !enLinea) etapa = "DORMIDO";
  return { existe: true, etapa, url, enLinea, suspendido: false };
}

/** true si `{url}/healthz` responde 200 en menos de 4 s. Nunca lanza. */
export async function saludN8n(url: string, timeoutMs = 4000): Promise<boolean> {
  const base = urlSegura(url);
  if (!base) return false;
  try {
    const res = await fetch(`${base}/healthz`, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    return res.status === 200;
  } catch {
    return false;
  }
}
