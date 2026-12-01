"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { exportarProgreso, importarProgreso } from "@/lib/cliente/estado";

export function Respaldo({ hayInstancia }: { hayInstancia: boolean }) {
  const archivo = useRef<HTMLInputElement>(null);
  const [mensaje, setMensaje] = useState<{ texto: string; ok: boolean } | null>(null);

  async function alElegir(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const r = await importarProgreso(f);
    setMensaje(
      r.ok
        ? { ok: true, texto: `Progreso importado: ${r.flujos} ${r.flujos === 1 ? "flujo completado" : "flujos completados"}.` }
        : { ok: false, texto: r.error },
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
      <div className="rounded-2xl border border-renglon-fuerte bg-hoja p-6">
        <h3 className="text-lg font-bold">Respaldo</h3>
        <dl className="mt-3 divide-y divide-renglon">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <dt className="font-semibold">Mis flujos</dt>
              <dd className="text-sm text-tinta-suave">Un archivo con todos tus flujos de n8n para guardarlo en tu equipo.</dd>
            </div>
            {hayInstancia ? (
              <a href="/api/exportar" download className="boton boton-secundario text-sm">
                Descargar mis flujos
              </a>
            ) : (
              <span className="text-sm text-tinta-suave">Disponible al instalar tu n8n</span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <dt className="font-semibold">Mi progreso</dt>
              <dd className="text-sm text-tinta-suave">Tus avances de este dispositivo, para llevarlos a otro.</dd>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="boton boton-secundario text-sm" onClick={exportarProgreso}>
                Exportar
              </button>
              <button type="button" className="boton boton-secundario text-sm" onClick={() => archivo.current?.click()}>
                Importar
              </button>
              <input ref={archivo} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={alElegir} />
            </div>
          </div>
        </dl>
        {mensaje ? (
          <p role="status" className={`mt-2 text-[0.95rem] font-semibold ${mensaje.ok ? "text-libro-oscuro" : "text-margen"}`}>
            {mensaje.texto}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col justify-between rounded-2xl bg-libro p-6 text-white">
        <div>
          <h3 className="text-lg font-bold">4n4 para Windows</h3>
          <p className="mt-2 text-[0.95rem] text-white/85">
            n8n en tu propia computadora: no se duerme y tus datos se quedan en tu equipo. Puedes importar ahí tus flujos
            descargados.
          </p>
        </div>
        <Link href="/descargas" className="boton mt-5 self-start bg-white text-libro-oscuro hover:bg-libro-claro">
          Ver cómo instalarlo
        </Link>
      </div>
    </div>
  );
}
