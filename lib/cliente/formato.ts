import type { EtapaServicio } from "@/lib/tipos";

export type Tono = "bien" | "espera" | "pausa" | "mal" | "neutro";

/** Etiquetas para la etapa del servicio de Render donde corre n8n. */
export const ETAPA_SERVICIO: Record<EtapaServicio, { texto: string; tono: Tono }> = {
  CREANDO: { texto: "Creándose", tono: "espera" },
  CONSTRUYENDO: { texto: "Construyéndose", tono: "espera" },
  DESPLEGANDO: { texto: "Arrancando", tono: "espera" },
  EN_LINEA: { texto: "En línea", tono: "bien" },
  DORMIDO: { texto: "Dormido", tono: "pausa" },
  SUSPENDIDO: { texto: "Suspendido", tono: "pausa" },
  ERROR_CONSTRUCCION: { texto: "Error al construirse", tono: "mal" },
  ERROR: { texto: "Se detuvo por un error", tono: "mal" },
  DESCONOCIDO: { texto: "Sin información", tono: "neutro" },
};

export function etapaServicio(etapa?: string) {
  return ETAPA_SERVICIO[(etapa as EtapaServicio) ?? "DESCONOCIDO"] ?? { texto: etapa ?? "Sin información", tono: "neutro" as Tono };
}

/** Etapas en las que el servicio está construyendo o desplegando (p. ej. tras guardar claves). */
export const ETAPAS_ACTUALIZANDO: EtapaServicio[] = ["CREANDO", "CONSTRUYENDO", "DESPLEGANDO"];
/** Etapas en las que conviene "Despertar". */
export const ETAPAS_DORMIDAS: EtapaServicio[] = ["DORMIDO", "SUSPENDIDO"];

/** Enlace al servicio en el panel de Render. */
export function urlServicioRender(serviceId?: string) {
  return serviceId ? `https://dashboard.render.com/web/${encodeURIComponent(serviceId)}` : "https://dashboard.render.com/";
}

/** Dónde se crean las API keys de Render (Account Settings → API Keys). */
export const URL_API_KEYS_RENDER = "https://dashboard.render.com/u/settings?add-api-key";

const ESTADO_SUPABASE: Record<string, { texto: string; tono: Tono }> = {
  ACTIVE_HEALTHY: { texto: "Activa", tono: "bien" },
  ACTIVE_UNHEALTHY: { texto: "Activa con fallas", tono: "mal" },
  COMING_UP: { texto: "Encendiéndose", tono: "espera" },
  RESTORING: { texto: "Despertando", tono: "espera" },
  RESTARTING: { texto: "Reiniciando", tono: "espera" },
  UPGRADING: { texto: "Actualizándose", tono: "espera" },
  RESIZING: { texto: "Ajustándose", tono: "espera" },
  PAUSING: { texto: "Pausándose", tono: "espera" },
  INACTIVE: { texto: "En pausa", tono: "pausa" },
  GOING_DOWN: { texto: "Apagándose", tono: "pausa" },
  INIT_FAILED: { texto: "No se pudo crear", tono: "mal" },
  RESTORE_FAILED: { texto: "No se pudo despertar", tono: "mal" },
  PAUSE_FAILED: { texto: "Error al pausar", tono: "mal" },
  REMOVED: { texto: "Eliminada", tono: "mal" },
  UNKNOWN: { texto: "Sin información", tono: "neutro" },
};

export function estadoSupabase(estado?: string) {
  return ESTADO_SUPABASE[estado ?? "UNKNOWN"] ?? { texto: estado ?? "Sin información", tono: "neutro" as Tono };
}

export const COLOR_TONO: Record<Tono, string> = {
  bien: "bg-libro",
  espera: "bg-marcador",
  pausa: "bg-lapiz",
  mal: "bg-margen",
  neutro: "bg-renglon-fuerte",
};

const fmtNumero = new Intl.NumberFormat("es-MX");
export const numero = (n: number) => fmtNumero.format(n);

export function fechaCorta(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Reglas de contraseña de n8n (mínimo 8, 1 número, 1 mayúscula). */
export function reglasContrasena(c: string) {
  return [
    { texto: "Mínimo 8 caracteres", cumple: c.length >= 8 },
    { texto: "Al menos un número", cumple: /\d/.test(c) },
    { texto: "Al menos una mayúscula", cumple: /[A-Z]/.test(c) },
  ];
}
