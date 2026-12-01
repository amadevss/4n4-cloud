import type { EtapaSpace } from "@/lib/tipos";

export type Tono = "bien" | "espera" | "pausa" | "mal" | "neutro";

export const ETAPA_SPACE: Record<EtapaSpace, { texto: string; tono: Tono }> = {
  RUNNING: { texto: "Encendido", tono: "bien" },
  RUNNING_BUILDING: { texto: "Encendido, actualizándose", tono: "espera" },
  BUILDING: { texto: "Preparándose", tono: "espera" },
  APP_STARTING: { texto: "Arrancando", tono: "espera" },
  SLEEPING: { texto: "Dormido", tono: "pausa" },
  PAUSED: { texto: "En pausa", tono: "pausa" },
  STOPPED: { texto: "Detenido", tono: "pausa" },
  BUILD_ERROR: { texto: "Error al prepararse", tono: "mal" },
  RUNTIME_ERROR: { texto: "Se detuvo por un error", tono: "mal" },
  CONFIG_ERROR: { texto: "Error de configuración", tono: "mal" },
  NO_CONFIGURED: { texto: "Sin configurar", tono: "neutro" },
  DESCONOCIDO: { texto: "Sin información", tono: "neutro" },
};

export function etapaSpace(etapa?: string) {
  return ETAPA_SPACE[(etapa as EtapaSpace) ?? "DESCONOCIDO"] ?? { texto: etapa ?? "Sin información", tono: "neutro" as Tono };
}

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
