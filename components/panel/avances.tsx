"use client";

import { PAQUETES, PAQUETE_POR_DEFECTO } from "@/lib/paquetes";
import type { EstadoInstanciaResp } from "@/lib/tipos";
import { useEstado } from "@/lib/cliente/estado";
import { fechaCorta, numero } from "@/lib/cliente/formato";

export function MisAvances({
  pack,
  porFlujo,
  tieneOpenAI,
}: {
  pack?: string;
  porFlujo?: NonNullable<EstadoInstanciaResp["n8n"]>["porFlujo"];
  tieneOpenAI?: boolean;
}) {
  const [estado, actualizar] = useEstado();
  const paquete = PAQUETES[pack ?? PAQUETE_POR_DEFECTO] ?? PAQUETES[PAQUETE_POR_DEFECTO];
  const flujos = paquete.flujos;
  const avances = estado?.avances ?? {};
  const hechos = flujos.filter((f) => avances[f.clave]?.completado).length;
  const pct = Math.round((hechos / flujos.length) * 100);

  function marcar(clave: string, completado: boolean) {
    actualizar(
      (previo) => ({
        ...previo,
        avances: { ...previo.avances, [clave]: { completado, fecha: completado ? new Date().toISOString() : undefined } },
      }),
      ["avances"],
    );
  }

  return (
    <div className="rounded-2xl border border-renglon-fuerte bg-hoja">
      <div className="border-b border-renglon px-6 py-5">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-semibold">
            <span className="cifra">{hechos}</span> de <span className="cifra">{flujos.length}</span> flujos completados
          </p>
          <p className="cifra font-titulo text-2xl font-extrabold">{pct}%</p>
        </div>
        <div
          className="mt-3 h-3 overflow-hidden rounded-full bg-renglon/70"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={flujos.length}
          aria-valuenow={hechos}
          aria-label="Progreso de los flujos de práctica"
        >
          <div className="h-full rounded-full bg-marcador transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <ol className="divide-y divide-renglon">
        {flujos.map((f) => {
          const avance = avances[f.clave];
          const uso = porFlujo?.find((p) => p.id === f.id);
          const id = `flujo-${f.clave}`;
          return (
            <li key={f.id} className={`flex gap-4 px-6 py-4 ${avance?.completado ? "bg-marcador-claro/50" : ""}`}>
              <input
                id={id}
                type="checkbox"
                checked={Boolean(avance?.completado)}
                onChange={(e) => marcar(f.clave, e.target.checked)}
                className="mt-1 size-5 shrink-0 cursor-pointer accent-libro"
                aria-describedby={`${id}-desc`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <label htmlFor={id} className="cursor-pointer font-titulo text-lg font-bold">
                    <span className="cifra mr-2 text-margen">{f.clave}</span>
                    {f.nombre}
                  </label>
                  {f.credencial === "openai" ? (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        tieneOpenAI ? "border-libro/40 bg-libro-claro text-libro-oscuro" : "border-renglon-fuerte text-tinta-suave"
                      }`}
                    >
                      {tieneOpenAI ? "Usa tu clave de OpenAI" : "Requiere OpenAI"}
                    </span>
                  ) : null}
                </div>
                <p id={`${id}-desc`} className="mt-1 text-[0.95rem] text-tinta-suave">
                  {f.descripcion}
                </p>
                {f.reto ? (
                  <p className="mt-2 text-[0.95rem]">
                    <span className="font-semibold">Reto:</span> {f.reto}
                  </p>
                ) : null}
                <p className="mt-1.5 text-sm text-tinta-suave">
                  {uso && uso.ejecuciones > 0 ? (
                    <>
                      Ya lo ejecutaste <span className="cifra font-semibold text-tinta">{numero(uso.ejecuciones)}</span>{" "}
                      {uso.ejecuciones === 1 ? "vez" : "veces"}
                      {uso.ultima ? `, la última el ${fechaCorta(uso.ultima)}` : ""}.
                      {!avance?.completado ? " ¿Lo marcas como completado?" : ""}
                    </>
                  ) : uso ? (
                    "Todavía no lo ejecutas."
                  ) : null}
                  {uso?.activo ? <span className="ml-2 font-semibold text-libro">Activo</span> : null}
                  {avance?.completado && avance.fecha ? (
                    <span className="ml-2">Completado el {fechaCorta(avance.fecha)}.</span>
                  ) : null}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
