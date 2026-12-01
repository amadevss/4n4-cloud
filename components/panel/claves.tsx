"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ProveedorClave, RespuestaError } from "@/lib/tipos";
import { pedir } from "@/lib/cliente/api";
import { actualizarEstado } from "@/lib/cliente/estado";
import { Girando, MensajeError } from "@/components/ui";

type Configuradas = Partial<Record<ProveedorClave, boolean>>;
interface RespClaves {
  ok: true;
  configuradas: Configuradas;
  /** Si ya se aplicaron al servicio de Render (false = aún no hay n8n instalado). */
  aplicadasEnServicio?: boolean;
  /** Nombre anterior del mismo campo (compatibilidad). */
  aplicadasEnSpace?: boolean;
}

const PROVEEDORES: { id: ProveedorClave; nombre: string; ayuda: string; donde: string }[] = [
  {
    id: "openai",
    nombre: "OpenAI",
    ayuda: "La usan los flujos 03 a 06 (chatbots, redactor y clasificador).",
    donde: "https://platform.openai.com/api-keys",
  },
  { id: "anthropic", nombre: "Anthropic (Claude)", ayuda: "Para tus propios flujos con Claude.", donde: "https://console.anthropic.com/settings/keys" },
  { id: "gemini", nombre: "Google Gemini", ayuda: "Para tus propios flujos con Gemini.", donde: "https://aistudio.google.com/apikey" },
];

export function ClavesOpcionales({ alCambiar }: { alCambiar?: (c: Configuradas) => void }) {
  const [configuradas, setConfiguradas] = useState<Configuradas | null>(null);
  const [valores, setValores] = useState<Record<ProveedorClave, string>>({ openai: "", anthropic: "", gemini: "" });
  const [guardando, setGuardando] = useState<ProveedorClave | "todas" | null>(null);
  const [error, setError] = useState<RespuestaError | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void pedir<RespClaves>("/api/claves").then((r) => {
      if (!vivo) return;
      if (r.ok) {
        setConfiguradas(r.configuradas);
        alCambiar?.(r.configuradas);
      } else setConfiguradas({});
    });
    return () => {
      vivo = false;
    };
  }, [alCambiar]);

  async function enviar(cuerpo: Partial<Record<ProveedorClave, string>>, quien: ProveedorClave | "todas", texto: string) {
    setGuardando(quien);
    setError(null);
    setMensaje(null);
    const r = await pedir<RespClaves>("/api/claves", { metodo: "POST", cuerpo });
    setGuardando(null);
    if (!r.ok) {
      setError(r);
      return;
    }
    setConfiguradas(r.configuradas);
    alCambiar?.(r.configuradas);
    actualizarEstado((p) => ({ ...p, clavesConfiguradas: r.configuradas }));
    setValores((v) => {
      const sig = { ...v };
      for (const k of Object.keys(cuerpo) as ProveedorClave[]) sig[k] = "";
      return sig;
    });
    const aplicadas = r.aplicadasEnServicio ?? r.aplicadasEnSpace;
    setMensaje(aplicadas === false ? `${texto.split(".")[0]}. Se aplicarán a tu n8n cuando lo instales.` : texto);
  }

  function guardar(e: FormEvent) {
    e.preventDefault();
    const cuerpo: Partial<Record<ProveedorClave, string>> = {};
    for (const p of PROVEEDORES) if (valores[p.id].trim()) cuerpo[p.id] = valores[p.id].trim();
    if (!Object.keys(cuerpo).length) return;
    void enviar(cuerpo, "todas", "Claves guardadas. Tu n8n se vuelve a desplegar en Render para usarlas; tarda de 2 a 5 minutos.");
  }

  const hayAlgo = PROVEEDORES.some((p) => valores[p.id].trim());

  return (
    <form onSubmit={guardar} className="rounded-2xl border border-renglon-fuerte bg-hoja">
      <div className="divide-y divide-renglon">
        {PROVEEDORES.map((p) => {
          const lista = configuradas?.[p.id];
          return (
            <div key={p.id} className="grid gap-3 px-6 py-4 md:grid-cols-[14rem_1fr] md:items-center">
              <div>
                <label htmlFor={`clave-${p.id}`} className="font-bold">
                  {p.nombre}
                </label>
                <p className="text-sm text-tinta-suave">{p.ayuda}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={`clave-${p.id}`}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={lista ? "Guardada. Escribe otra para reemplazarla" : "Pega aquí tu clave (opcional)"}
                  value={valores[p.id]}
                  onChange={(e) => setValores((v) => ({ ...v, [p.id]: e.target.value }))}
                  className="campo min-w-0 flex-1 basis-64 font-mono text-sm"
                />
                {lista ? (
                  <>
                    <span className="text-sm font-semibold text-libro">Configurada</span>
                    <button
                      type="button"
                      className="boton boton-texto text-sm"
                      disabled={Boolean(guardando)}
                      onClick={() => {
                        if (window.confirm(`¿Quitar la clave de ${p.nombre}?`)) void enviar({ [p.id]: "" }, p.id, `Clave de ${p.nombre} eliminada. Tu n8n se vuelve a desplegar (2 a 5 minutos).`);
                      }}
                    >
                      {guardando === p.id ? <Girando /> : null}
                      Quitar
                    </button>
                  </>
                ) : (
                  <a href={p.donde} target="_blank" rel="noopener noreferrer" className="text-sm text-libro-oscuro underline underline-offset-2">
                    ¿Dónde la consigo?
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="space-y-3 border-t border-renglon bg-papel/60 px-6 py-4">
        {error ? <MensajeError error={error} reconectar="render" /> : null}
        {mensaje ? (
          <p role="status" className="text-[0.95rem] font-semibold text-libro-oscuro">
            {mensaje}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-sm text-tinta-suave">
            Se guardan cifradas en este navegador y como variables de entorno privadas de tu servicio en Render. Guardarlas
            vuelve a desplegar tu n8n (2 a 5 minutos). 4n4 Cloud nunca te las vuelve a mostrar.
          </p>
          <button type="submit" className="boton boton-primario" disabled={!hayAlgo || Boolean(guardando)}>
            {guardando === "todas" ? <Girando /> : null}
            Guardar claves
          </button>
        </div>
      </div>
    </form>
  );
}
