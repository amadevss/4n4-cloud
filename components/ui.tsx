"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { RespuestaError } from "@/lib/tipos";
import { COLOR_TONO, type Tono } from "@/lib/cliente/formato";

export function Punto({ tono, pulso = false }: { tono: Tono; pulso?: boolean }) {
  return (
    <span className="relative inline-flex size-2.5 shrink-0" aria-hidden="true">
      {pulso ? <span className={`absolute inset-0 animate-ping rounded-full opacity-60 ${COLOR_TONO[tono]}`} /> : null}
      <span className={`relative inline-flex size-2.5 rounded-full ${COLOR_TONO[tono]}`} />
    </span>
  );
}

export function Estado({ tono, children }: { tono: Tono; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <Punto tono={tono} pulso={tono === "espera"} />
      {children}
    </span>
  );
}

export function Seccion({
  id,
  titulo,
  descripcion,
  accion,
  children,
}: {
  id: string;
  titulo: string;
  descripcion?: ReactNode;
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="scroll-mt-20">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id={id} className="text-2xl font-bold">
            {titulo}
          </h2>
          {descripcion ? <p className="mt-1 text-tinta-suave">{descripcion}</p> : null}
        </div>
        {accion}
      </div>
      {children}
    </section>
  );
}

const RUTA_RECONEXION: Partial<Record<NonNullable<RespuestaError["codigo"]>, { href: string; texto: string }>> = {
  render_no_conectado: { href: "/panel#cuentas", texto: "Conectar Render" },
  supabase_no_conectado: { href: "/api/conectar/supabase", texto: "Conectar Supabase" },
  no_sesion: { href: "/", texto: "Volver a entrar" },
};

/** Error con indicación de qué hacer (incluye botón de reconexión cuando aplica). */
export function MensajeError({
  error,
  alReintentar,
  reconectar,
}: {
  error: RespuestaError;
  alReintentar?: () => void;
  /** Para token_expirado: a qué servicio reconectar */
  reconectar?: "render" | "supabase";
}) {
  const ruta =
    error.codigo === "token_expirado"
      ? reconectar === "render"
        ? { href: "/panel#cuentas", texto: "Pegar una nueva API key de Render" }
        : reconectar
          ? { href: `/api/conectar/${reconectar}`, texto: "Reconectar" }
          : undefined
      : error.codigo
        ? RUTA_RECONEXION[error.codigo]
        : undefined;
  return (
    <div role="alert" className="rounded-lg border border-margen/40 bg-margen-claro px-4 py-3 text-[0.95rem]">
      <p className="font-semibold text-tinta">{error.error}</p>
      {ruta || alReintentar ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {ruta ? (
            <a href={ruta.href} className="boton boton-secundario min-h-9 py-1 text-sm">
              {ruta.texto}
            </a>
          ) : null}
          {alReintentar ? (
            <button type="button" onClick={alReintentar} className="boton boton-texto text-sm">
              Intentar de nuevo
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Aviso flotante que se cierra solo. */
export function Aviso({ texto, tono = "bien", alCerrar }: { texto: string; tono?: "bien" | "mal"; alCerrar: () => void }) {
  useEffect(() => {
    const t = setTimeout(alCerrar, 6000);
    return () => clearTimeout(t);
  }, [texto, alCerrar]);
  return (
    <div
      role="status"
      className={`fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-md animate-aparecer items-start gap-3 rounded-xl border px-4 py-3 shadow-lg sm:left-auto ${
        tono === "bien" ? "border-libro/40 bg-libro-claro" : "border-margen/40 bg-margen-claro"
      }`}
    >
      <Punto tono={tono === "bien" ? "bien" : "mal"} />
      <p className="flex-1 text-[0.95rem] font-semibold leading-snug">{texto}</p>
      <button type="button" onClick={alCerrar} className="-m-1 rounded p-1 text-tinta-suave hover:text-tinta" aria-label="Cerrar aviso">
        <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
          <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/** Diálogo modal nativo (<dialog>): foco atrapado y Escape gratis. */
export function Dialogo({
  abierto,
  alCerrar,
  titulo,
  children,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog
      ref={ref}
      onClose={alCerrar}
      aria-labelledby="dialogo-titulo"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-renglon-fuerte bg-hoja p-0 text-tinta shadow-2xl"
    >
      <div className="p-6">
        <h2 id="dialogo-titulo" className="text-xl font-bold">
          {titulo}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </dialog>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <p className="flex items-center gap-2 text-tinta-suave" role="status">
      <svg className="size-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
        <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {texto}
    </p>
  );
}

export function Girando() {
  return (
    <svg className="size-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
