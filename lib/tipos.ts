/**
 * 4n4 Cloud — tipos compartidos entre backend (app/api) e interfaz (app/, components/).
 * Fuente de verdad del contrato: docs/CONTRATO.md
 *
 * Regla de oro: 4n4 Cloud NO tiene base de datos propia.
 *  - En el dispositivo: cookies cifradas (tokens/claves) + localStorage (estado no secreto).
 *  - En las cuentas del usuario: secretos/variables de su Space de Hugging Face
 *    y la tabla n4.estado dentro de SU proyecto de Supabase.
 */

/* ───────────── Paquete de flujos precargados ───────────── */

export type CredencialRequerida = "ninguna" | "openai";

export interface FlujoDelPaquete {
  /** ID fijo del flujo en n8n (16 caracteres), igual en space/workflows/<pack>/*.json */
  id: string;
  /** Clave corta para avances, p. ej. "01" */
  clave: string;
  nombre: string;
  descripcion: string;
  credencial: CredencialRequerida;
  /** Reto sugerido para la sesión (texto corto) */
  reto?: string;
}

/* ───────────── Estado guardado en el dispositivo (localStorage) ───────────── */

export const CLAVE_LOCALSTORAGE = "4n4:estado:v1";

export interface AvanceFlujo {
  completado: boolean;
  /** ISO */
  fecha?: string;
}

export interface InstanciaInfo {
  /** "usuario/4n4-n8n" */
  spaceId: string;
  /** "https://usuario-4n4-n8n.hf.space" */
  url: string;
  supabaseRef: string;
  pack: string;
  /** ISO */
  creadaEn: string;
}

export interface EstadoDispositivo {
  version: 1;
  email?: string;
  hf?: { username: string; avatar?: string };
  supabase?: { orgSlug?: string; projectRef?: string; projectName?: string; region?: string };
  instancia?: InstanciaInfo;
  avances: Record<string, AvanceFlujo>;
  /** Qué claves opcionales tiene configuradas (NUNCA el valor) */
  clavesConfiguradas?: Partial<Record<ProveedorClave, boolean>>;
  /** ISO, para resolver conflictos con la copia remota (gana la más reciente) */
  actualizadoEn: string;
}

/* ───────────── Copia remota en el Supabase del usuario: tabla n4.estado ───────────── */

/** Filas de n4.estado (clave text primary key, valor jsonb, actualizado_en timestamptz) */
export type ClaveEstadoRemoto = "instancia" | "avances" | "secretos" | "bootstrap" | "latido";

/** Fila "secretos": vive SOLO en la base de datos del propio usuario. Nunca se envía al navegador. */
export interface SecretosInstancia {
  dbPass: string;
  encryptionKey: string;
}

/* ───────────── Claves opcionales ───────────── */

export type ProveedorClave = "openai" | "anthropic" | "gemini";

/** Nombre del secreto en el Space de HF para cada proveedor */
export const SECRETO_HF_POR_PROVEEDOR: Record<ProveedorClave, string> = {
  openai: "N4_OPENAI_API_KEY",
  anthropic: "N4_ANTHROPIC_API_KEY",
  gemini: "N4_GEMINI_API_KEY",
};

/* ───────────── Respuestas de la API (app/api) ───────────── */

export interface RespuestaError {
  ok: false;
  error: string; // mensaje en español, apto para mostrar
  codigo?: "no_sesion" | "hf_no_conectado" | "supabase_no_conectado" | "token_expirado" | "limite_proyectos" | "otro";
}

export interface CuentasResp {
  ok: true;
  google: { email: string; nombre?: string; imagen?: string };
  hf: { conectado: false } | {
    conectado: true;
    username: string;
    avatar?: string;
    spaces: { id: string; estado?: string }[];
  };
  supabase: { conectado: false } | {
    conectado: true;
    organizaciones: { slug: string; nombre: string }[];
    proyectos: { ref: string; nombre: string; estado: string; region: string; orgSlug: string }[];
    proyectosActivos: number; // del límite gratuito de 2
  };
}

export type EtapaSpace =
  | "NO_CONFIGURED" | "BUILDING" | "BUILD_ERROR" | "RUNNING" | "RUNNING_BUILDING"
  | "SLEEPING" | "PAUSED" | "STOPPED" | "RUNTIME_ERROR" | "APP_STARTING" | "CONFIG_ERROR" | "DESCONOCIDO";

export interface EstadoInstanciaResp {
  ok: true;
  space: { id: string; url: string; etapa: EtapaSpace };
  supabase: { ref: string; estado: string };
  n8n: {
    enLinea: boolean;
    flujos: number;
    activos: number;
    ejecuciones7d: { exito: number; error: number; total: number };
    porFlujo: { id: string; nombre: string; activo: boolean; ejecuciones: number; ultima?: string }[];
  } | null; // null si no se pudo consultar (p. ej. base pausada)
}

/* Pasos del asistente de instalación (los maneja el navegador, uno por uno) */
export type PasoInstalacion =
  | "crear_supabase"      // POST /api/instalar/supabase
  | "esperar_supabase"    // GET  /api/instalar/supabase?ref=
  | "preparar_bd"         // POST /api/instalar/preparar-bd
  | "crear_space"         // POST /api/instalar/space
  | "esperar_space"       // GET  /api/instalar/space?spaceId=
  | "listo";
