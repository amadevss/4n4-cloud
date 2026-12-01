"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { sincronizarConRemoto, useEstado } from "@/lib/cliente/estado";
import { Cargando } from "@/components/ui";

const ESPERA_CARGA_MS = 8000;

export function VisorN8n() {
  const [estado] = useEstado();
  const [buscando, setBuscando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [cargado, setCargado] = useState(false);
  const [lento, setLento] = useState(false);
  const [ayuda, setAyuda] = useState(false);

  const url = estado?.instancia?.url;

  // Si este dispositivo no conoce la instancia, búscala en la copia remota.
  useEffect(() => {
    let vivo = true;
    void sincronizarConRemoto().finally(() => {
      if (vivo) setBuscando(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  // Aviso si el iframe no termina de cargar a tiempo.
  useEffect(() => {
    if (!url || cargado) return;
    const t = setTimeout(() => setLento(true), ESPERA_CARGA_MS);
    return () => clearTimeout(t);
  }, [url, cargado, recarga]);

  function recargar() {
    setCargado(false);
    setLento(false);
    setRecarga((n) => n + 1);
  }

  const mostrarAyuda = ayuda || lento;

  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-renglon bg-hoja px-2 text-sm sm:gap-2 sm:px-4">
        <Link href="/panel" className="boton boton-texto min-h-9 text-sm">
          Volver al panel
        </Link>
        <span className="mx-1 hidden h-5 w-px bg-renglon sm:block" aria-hidden="true" />
        <span className="hidden font-titulo font-bold sm:inline">
          4<span className="text-libro">n</span>4 · Mi n8n
        </span>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <button type="button" className="boton boton-texto min-h-9 text-sm" onClick={() => setAyuda((v) => !v)} aria-expanded={mostrarAyuda}>
            ¿No carga?
          </button>
          {url ? (
            <>
              <button type="button" className="boton boton-texto min-h-9 text-sm" onClick={recargar}>
                Recargar
              </button>
              <a href={url} target="_blank" rel="noopener noreferrer" className="boton boton-primario min-h-9 py-1 text-sm">
                Abrir en pestaña nueva
              </a>
            </>
          ) : null}
        </div>
      </div>

      {url && mostrarAyuda ? (
        <div role="status" className="shrink-0 border-b border-marcador bg-marcador-claro px-4 py-3 text-[0.95rem]">
          <div className="mx-auto flex max-w-4xl flex-wrap items-start gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-80">
              <p className="font-semibold">
                {lento && !cargado ? "Tu n8n está tardando en aparecer." : "Si tu n8n no aparece o te pide entrar una y otra vez:"}
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-tinta-suave">
                <li>Puede estar despertando. Espera un minuto o despiértalo desde tu panel.</li>
                <li>
                  Algunos navegadores (Safari, Brave o Chrome en modo incógnito) bloquean las cookies de otros sitios
                  dentro de esta ventana. Ábrelo en una pestaña nueva: funciona igual.
                </li>
              </ul>
            </div>
            <div className="flex gap-2">
              <a href={url} target="_blank" rel="noopener noreferrer" className="boton boton-primario min-h-9 py-1 text-sm">
                Abrir en pestaña nueva
              </a>
              <button type="button" className="boton boton-texto min-h-9 text-sm" onClick={() => { setAyuda(false); setLento(false); }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="relative flex-1 bg-papel">
        {url ? (
          <>
            {!cargado ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <Cargando texto="Abriendo tu n8n…" />
              </div>
            ) : null}
            <iframe
              key={recarga}
              src={url}
              title="Editor de n8n"
              onLoad={() => {
                setCargado(true);
                setLento(false);
              }}
              allow="clipboard-read; clipboard-write"
              className={`relative h-full w-full border-0 bg-transparent transition-opacity ${cargado ? "opacity-100" : "opacity-0"}`}
            />
          </>
        ) : estado === null || buscando ? (
          <div className="flex h-full items-center justify-center">
            <Cargando texto="Buscando tu n8n…" />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center p-6">
            <div className="max-w-md text-center">
              <p className="font-titulo text-2xl font-bold">Aún no tienes un n8n instalado</p>
              <p className="mt-2 text-tinta-suave">Instálalo en unos minutos desde tu panel. Si ya lo instalaste en otro dispositivo, conecta Supabase en el panel para encontrarlo.</p>
              <div className="mt-5 flex justify-center gap-2">
                <Link href="/instalar" className="boton boton-primario">
                  Instalar mi n8n
                </Link>
                <Link href="/panel" className="boton boton-secundario">
                  Ir a mi panel
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
