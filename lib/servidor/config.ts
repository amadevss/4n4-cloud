import "server-only";

/**
 * Configuración del servidor leída de variables de entorno.
 * Ver docs/CONTRATO.md → "Variables de entorno de la app".
 */

/** Nombre fijo del proyecto de Supabase y del Space de HF que instala 4n4 Cloud. */
export const NOMBRE_INSTANCIA = "4n4-n8n";

export const ES_PRODUCCION = process.env.NODE_ENV === "production";

export function envObligatoria(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}`);
  }
  return valor;
}

/** URL pública de la app sin "/" final. Si falta (desarrollo), usa el origen de la petición. */
export function urlApp(origenPeticion?: string): string {
  const configurada = process.env.N4_APP_URL?.trim();
  if (configurada) return configurada.replace(/\/+$/, "");
  if (origenPeticion) return origenPeticion.replace(/\/+$/, "");
  return envObligatoria("N4_APP_URL");
}

export function spacePlantilla(): string {
  return envObligatoria("N4_TEMPLATE_SPACE");
}

export function paqueteFlujos(): string {
  return process.env.N4_WORKFLOW_PACK?.trim() || "kgf";
}

export function regionSupabase(): string {
  return process.env.N4_SUPABASE_REGION?.trim() || "us-west-1";
}

/** Zona horaria que se pone al n8n del usuario y que usamos para fechas en nombres de archivo. */
export const ZONA_HORARIA = "America/Tijuana";
