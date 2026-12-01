"use client";

/**
 * Estado del dispositivo (localStorage) + sincronización con la copia remota
 * en el Supabase del usuario (tabla n4.estado vía /api/estado-remoto).
 *
 * - Nunca guarda secretos.
 * - Conflictos: por clave ("instancia" | "avances"), gana el actualizadoEn más reciente.
 */

import { useCallback, useSyncExternalStore } from "react";
import { CLAVE_LOCALSTORAGE, type AvanceFlujo, type EstadoDispositivo, type InstanciaInfo } from "@/lib/tipos";

/** Marcas de tiempo por clave sincronizable (localStorage aparte para no tocar EstadoDispositivo). */
const CLAVE_SYNC = "4n4:sync:v1";
type ClaveSync = "instancia" | "avances";
type MarcasSync = Partial<Record<ClaveSync, string>>;

const EPOCA = new Date(0).toISOString();

export function estadoVacio(): EstadoDispositivo {
  return { version: 1, avances: {}, actualizadoEn: EPOCA };
}

/* ───────────── Lectura / escritura segura ───────────── */

function leerTexto(clave: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function escribirTexto(clave: string, valor: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(clave, valor);
  } catch {
    /* almacenamiento lleno o bloqueado: seguimos en memoria */
  }
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Valida y normaliza un JSON desconocido como EstadoDispositivo (o null si no sirve). */
export function normalizarEstado(datos: unknown): EstadoDispositivo | null {
  if (!esObjeto(datos) || datos.version !== 1) return null;
  const avances: Record<string, AvanceFlujo> = {};
  if (esObjeto(datos.avances)) {
    for (const [k, v] of Object.entries(datos.avances)) {
      if (esObjeto(v) && typeof v.completado === "boolean") {
        avances[k] = { completado: v.completado, fecha: typeof v.fecha === "string" ? v.fecha : undefined };
      }
    }
  }
  // Migración: antes n8n corría en Hugging Face (claves `hf` e `instancia.spaceId`).
  // Ese Space ya no existe para 4n4, así que se descartan sin romper lo demás (avances, Supabase).
  const { hf: _hf, ...resto } = datos as Record<string, unknown> & { hf?: unknown };
  void _hf;
  const estado: EstadoDispositivo = {
    ...(resto as unknown as EstadoDispositivo),
    version: 1,
    avances,
    actualizadoEn: typeof datos.actualizadoEn === "string" ? datos.actualizadoEn : EPOCA,
  };
  if (estado.instancia && !esInstancia(estado.instancia)) delete estado.instancia;
  if (estado.render && !(esObjeto(estado.render) && typeof estado.render.ownerId === "string")) delete estado.render;
  return estado;
}

/** Solo instancias de Render (`serviceId`); las antiguas de Hugging Face (`spaceId`) no cuentan. */
function esInstancia(v: unknown): v is InstanciaInfo {
  return esObjeto(v) && typeof v.serviceId === "string" && typeof v.url === "string";
}

let textoEnCache: string | null | undefined;
let estadoEnCache: EstadoDispositivo = estadoVacio();

function leerEstado(): EstadoDispositivo {
  const texto = leerTexto(CLAVE_LOCALSTORAGE);
  if (texto === textoEnCache) return estadoEnCache;
  textoEnCache = texto;
  let estado: EstadoDispositivo | null = null;
  if (texto) {
    try {
      estado = normalizarEstado(JSON.parse(texto));
    } catch {
      estado = null;
    }
  }
  estadoEnCache = estado ?? estadoVacio();
  return estadoEnCache;
}

function leerMarcas(): MarcasSync {
  try {
    const t = leerTexto(CLAVE_SYNC);
    const v: unknown = t ? JSON.parse(t) : {};
    return esObjeto(v) ? (v as MarcasSync) : {};
  } catch {
    return {};
  }
}

function escribirMarcas(m: MarcasSync) {
  escribirTexto(CLAVE_SYNC, JSON.stringify(m));
}

/* ───────────── Suscripción (useSyncExternalStore) ───────────── */

const oyentes = new Set<() => void>();

function avisar() {
  oyentes.forEach((o) => o());
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  const alCambiarStorage = (e: StorageEvent) => {
    if (e.key === CLAVE_LOCALSTORAGE) oyente();
  };
  window.addEventListener("storage", alCambiarStorage);
  return () => {
    oyentes.delete(oyente);
    window.removeEventListener("storage", alCambiarStorage);
  };
}

function guardarEstado(estado: EstadoDispositivo) {
  const texto = JSON.stringify(estado);
  escribirTexto(CLAVE_LOCALSTORAGE, texto);
  textoEnCache = texto;
  estadoEnCache = estado;
  avisar();
}

/* ───────────── API pública ───────────── */

export type Actualizador = (previo: EstadoDispositivo) => EstadoDispositivo;

/**
 * Cambia el estado local. Si `sincronizar` incluye claves, se marcan con la hora actual
 * y se suben (con retraso) a /api/estado-remoto.
 */
export function actualizarEstado(fn: Actualizador, sincronizar: ClaveSync[] = []) {
  const ahora = new Date().toISOString();
  const siguiente = { ...fn(leerEstado()), actualizadoEn: ahora };
  guardarEstado(siguiente);
  if (sincronizar.length) {
    const marcas = leerMarcas();
    for (const c of sincronizar) marcas[c] = ahora;
    escribirMarcas(marcas);
    for (const c of sincronizar) programarSubida(c);
  }
}

export function obtenerEstado(): EstadoDispositivo {
  return leerEstado();
}

/** Hook: `estado` es null durante el render del servidor y la hidratación. */
export function useEstado(): [EstadoDispositivo | null, (fn: Actualizador, sincronizar?: ClaveSync[]) => void] {
  const estado = useSyncExternalStore<EstadoDispositivo | null>(suscribir, leerEstado, () => null);
  const actualizar = useCallback((fn: Actualizador, sincronizar?: ClaveSync[]) => actualizarEstado(fn, sincronizar), []);
  return [estado, actualizar];
}

/* ───────────── Sincronización con n4.estado ───────────── */

const temporizadores: Partial<Record<ClaveSync, ReturnType<typeof setTimeout>>> = {};

function programarSubida(clave: ClaveSync, retraso = 1500) {
  if (typeof window === "undefined") return;
  clearTimeout(temporizadores[clave]);
  temporizadores[clave] = setTimeout(() => {
    void subirClave(clave);
  }, retraso);
}

/** Sube una clave a la copia remota. Silencioso si falla (sin instancia aún, sin red, etc.). */
export async function subirClave(clave: ClaveSync): Promise<boolean> {
  const estado = leerEstado();
  // Sin proyecto de Supabase todavía no existe n4.estado.
  if (!estado.instancia) return false;
  const valor = clave === "instancia" ? estado.instancia : estado.avances;
  const actualizadoEn = leerMarcas()[clave] ?? estado.actualizadoEn;
  try {
    const r = await fetch("/api/estado-remoto", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clave, valor, actualizadoEn }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

interface RespEstadoRemoto {
  ok: boolean;
  instancia?: InstanciaInfo;
  avances?: Record<string, AvanceFlujo>;
  /** Puede venir como ISO único o por clave. */
  actualizadoEn?: string | Partial<Record<ClaveSync, string>>;
  /** Marca por clave (preferida). */
  actualizadoPorClave?: Partial<Record<ClaveSync, string>>;
}

function marcaRemota(r: RespEstadoRemoto, clave: ClaveSync): string | undefined {
  if (r.actualizadoPorClave?.[clave]) return r.actualizadoPorClave[clave];
  if (!r.actualizadoEn) return undefined;
  return typeof r.actualizadoEn === "string" ? r.actualizadoEn : r.actualizadoEn[clave];
}

function masReciente(a: string | undefined, b: string | undefined): boolean {
  const ta = a ? Date.parse(a) : 0;
  const tb = b ? Date.parse(b) : 0;
  return (Number.isNaN(ta) ? 0 : ta) > (Number.isNaN(tb) ? 0 : tb);
}

/**
 * Trae la copia remota y combina por clave (gana la más reciente).
 * Si la local es más nueva, la sube. Devuelve true si se pudo consultar.
 */
export async function sincronizarConRemoto(): Promise<boolean> {
  let remoto: RespEstadoRemoto;
  try {
    const r = await fetch("/api/estado-remoto", { cache: "no-store" });
    if (!r.ok) return false;
    remoto = (await r.json()) as RespEstadoRemoto;
    if (!remoto?.ok) return false;
  } catch {
    return false;
  }

  const local = leerEstado();
  const marcas = leerMarcas();
  const siguiente: EstadoDispositivo = { ...local };
  let cambio = false;
  const porSubir: ClaveSync[] = [];

  for (const clave of ["instancia", "avances"] as const) {
    const valorRemoto = remoto[clave];
    const tRemoto = marcaRemota(remoto, clave);
    const tLocal = marcas[clave];
    const hayLocal = clave === "instancia" ? Boolean(local.instancia) : Object.keys(local.avances).length > 0;

    if (valorRemoto && (!hayLocal || masReciente(tRemoto, tLocal))) {
      if (clave === "instancia" && esInstancia(valorRemoto)) siguiente.instancia = valorRemoto;
      if (clave === "avances" && esObjeto(valorRemoto)) {
        siguiente.avances = normalizarEstado({ version: 1, avances: valorRemoto })?.avances ?? {};
      }
      marcas[clave] = tRemoto ?? new Date().toISOString();
      cambio = true;
    } else if (hayLocal && (!valorRemoto || masReciente(tLocal, tRemoto))) {
      porSubir.push(clave);
    }
  }

  if (cambio) {
    escribirMarcas(marcas);
    guardarEstado({ ...siguiente, actualizadoEn: new Date().toISOString() });
  }
  for (const c of porSubir) await subirClave(c);
  return true;
}

/* ───────────── Respaldo del progreso ───────────── */

export function exportarProgreso(): void {
  const estado = leerEstado();
  const blob = new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `4n4-progreso-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Importa un archivo de progreso. Combina avances (gana "completado") y conserva la instancia actual si existe. */
export async function importarProgreso(archivo: File): Promise<{ ok: true; flujos: number } | { ok: false; error: string }> {
  let datos: unknown;
  try {
    datos = JSON.parse(await archivo.text());
  } catch {
    return { ok: false, error: "El archivo no es un JSON válido." };
  }
  const importado = normalizarEstado(datos);
  if (!importado) return { ok: false, error: "Este archivo no parece un respaldo de progreso de 4n4." };

  const claves: ClaveSync[] = ["avances"];
  actualizarEstado((previo) => {
    const avances = { ...previo.avances };
    for (const [k, v] of Object.entries(importado.avances)) {
      if (v.completado || !avances[k]) avances[k] = v;
    }
    const instancia = previo.instancia ?? importado.instancia;
    if (!previo.instancia && importado.instancia) claves.push("instancia");
    return { ...previo, avances, instancia };
  }, claves);
  return { ok: true, flujos: Object.values(importado.avances).filter((a) => a.completado).length };
}
