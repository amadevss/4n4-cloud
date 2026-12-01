"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import type { CuentasResp, RespuestaError } from "@/lib/tipos";
import { pedir } from "@/lib/cliente/api";
import { estadoSupabase, URL_API_KEYS_RENDER, urlServicioRender } from "@/lib/cliente/formato";
import { Estado, Girando, MensajeError } from "@/components/ui";

export function Avatar({ src, nombre, tamano = 40 }: { src?: string; nombre: string; tamano?: number }) {
  const url = src;
  if (!url) {
    return (
      <span
        aria-hidden="true"
        style={{ width: tamano, height: tamano }}
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-libro-claro font-titulo font-bold text-libro-oscuro"
      >
        {nombre.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- avatares de dominios externos variables
    <img src={url} alt="" width={tamano} height={tamano} className="shrink-0 rounded-full bg-renglon" referrerPolicy="no-referrer" />
  );
}

function Cuenta({
  nombre,
  conectada,
  children,
  pie,
}: {
  nombre: string;
  conectada: boolean;
  children: ReactNode;
  pie?: ReactNode;
}) {
  return (
    <article
      className={`flex flex-col rounded-b-xl border-x border-b border-renglon bg-hoja ${
        conectada ? "border-t-4 border-t-libro" : "border-t-4 border-dashed border-t-renglon-fuerte"
      }`}
    >
      <div className="flex-1 p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold">{nombre}</h3>
          <span className={`text-sm font-semibold ${conectada ? "text-libro" : "text-tinta-suave"}`}>
            {conectada ? "Conectada" : "Sin conectar"}
          </span>
        </div>
        <div className="mt-4">{children}</div>
      </div>
      {pie ? <div className="flex flex-wrap items-center gap-2 border-t border-renglon px-5 py-3">{pie}</div> : null}
    </article>
  );
}

function BotonDesconectar({ servicio, alTerminar }: { servicio: "render" | "supabase"; alTerminar: () => void }) {
  const [trabajando, setTrabajando] = useState(false);
  async function desconectar() {
    const nombre = servicio === "render" ? "Render" : "Supabase";
    if (!window.confirm(`¿Desconectar ${nombre} de este navegador? Tu n8n y tus datos no se borran.`)) return;
    setTrabajando(true);
    try {
      await fetch(`/api/desconectar/${servicio}`, { method: "POST" });
    } catch {
      /* sin red: se refleja al recargar */
    }
    setTrabajando(false);
    alTerminar();
  }
  return (
    <button type="button" className="boton boton-texto ml-auto text-sm" onClick={desconectar} disabled={trabajando}>
      {trabajando ? <Girando /> : null}
      Desconectar
    </button>
  );
}

export function TarjetasCuentas({
  google,
  cuentas,
  alCambiar,
}: {
  google: { email: string; nombre?: string; imagen?: string };
  cuentas: CuentasResp | RespuestaError | null;
  alCambiar: () => void;
}) {
  const cargando = cuentas === null;
  const error = cuentas && !cuentas.ok ? cuentas : null;
  const render = cuentas?.ok ? cuentas.render : null;
  const sb = cuentas?.ok ? cuentas.supabase : null;
  const expirado = error?.codigo === "token_expirado";
  const motivo = (c: unknown) => (c && typeof c === "object" && "motivo" in c ? (c as { motivo?: string }).motivo : undefined);
  const renderExpirado = expirado || motivo(render) === "token_expirado";
  const sbExpirado = expirado || motivo(sb) === "token_expirado";

  return (
    <div className="space-y-4">
      {error ? (
        expirado ? (
          <div role="alert" className="rounded-lg border border-margen/40 bg-margen-claro px-4 py-3">
            <p className="font-semibold">{error.error}</p>
            <p className="mt-1 text-[0.95rem] text-tinta-suave">
              El permiso de una de tus cuentas venció. Vuelve a conectarla; tu n8n no se ve afectado. Para Render, pega una
              nueva API key en su tarjeta, abajo.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a href="/api/conectar/supabase" className="boton boton-secundario min-h-9 py-1 text-sm">
                Reconectar Supabase
              </a>
            </div>
          </div>
        ) : (
          <MensajeError error={error} alReintentar={alCambiar} />
        )
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Cuenta nombre="Google" conectada>
          <div className="flex items-center gap-3">
            <Avatar src={google.imagen} nombre={google.nombre ?? google.email} />
            <div className="min-w-0">
              {google.nombre ? <p className="truncate font-semibold">{google.nombre}</p> : null}
              <p className="truncate text-[0.95rem] text-tinta-suave">{google.email}</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-tinta-suave">Con esta cuenta entras a 4n4 Cloud y a tu n8n.</p>
        </Cuenta>

        <Cuenta
          nombre="Render"
          conectada={Boolean(render?.conectado)}
          pie={
            cargando ? null : render?.conectado ? (
              <>
                <a href="https://dashboard.render.com/" target="_blank" rel="noopener noreferrer" className="boton boton-texto text-sm">
                  Abrir Render
                </a>
                <BotonDesconectar servicio="render" alTerminar={alCambiar} />
              </>
            ) : null
          }
        >
          {cargando ? (
            <Esqueleto />
          ) : render?.conectado ? (
            <>
              <p className="min-w-0 truncate font-semibold">
                <span aria-hidden="true">✅ </span>Conectado: {render.workspace.nombre}
              </p>
              <h4 className="mt-4 text-sm font-semibold text-tinta-suave">Tus servicios ({render.servicios.length})</h4>
              {render.servicios.length ? (
                <ul className="mt-1 divide-y divide-renglon text-[0.95rem]">
                  {render.servicios.slice(0, 6).map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-1.5">
                      <a
                        href={urlServicioRender(s.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={s.url}
                        className={`min-w-0 truncate underline-offset-2 hover:underline ${s.nombre === "4n4-n8n" ? "font-bold" : ""}`}
                      >
                        {s.nombre}
                      </a>
                      <span className="shrink-0 text-sm">
                        <Estado tono={s.suspendido ? "pausa" : "bien"}>{s.suspendido ? "Suspendido" : "Activo"}</Estado>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[0.95rem] text-tinta-suave">Aún no tienes servicios. Aquí aparecerá tu n8n.</p>
              )}
            </>
          ) : (
            <ConectarRender expirado={renderExpirado} alConectar={alCambiar} />
          )}
        </Cuenta>

        <Cuenta
          nombre="Supabase"
          conectada={Boolean(sb?.conectado)}
          pie={
            cargando ? null : sb?.conectado ? (
              <>
                <a href="https://supabase.com/dashboard/projects" target="_blank" rel="noopener noreferrer" className="boton boton-texto text-sm">
                  Abrir Supabase
                </a>
                <BotonDesconectar servicio="supabase" alTerminar={alCambiar} />
              </>
            ) : (
              <a href="/api/conectar/supabase" className="boton boton-primario w-full">
                {sbExpirado ? "Reconectar Supabase" : "Conectar Supabase"}
              </a>
            )
          }
        >
          {cargando ? (
            <Esqueleto />
          ) : sb?.conectado ? (
            <>
              <p className="font-semibold">
                Conectado como {sb.organizaciones.map((o) => o.nombre).join(", ") || "tu organización"}
              </p>
              <div className="mt-3 flex items-center gap-3">
                <span className="flex gap-1" aria-hidden="true">
                  {[0, 1].map((i) => (
                    <span key={i} className={`h-2.5 w-7 rounded-full ${i < sb.proyectosActivos ? "bg-libro" : "bg-renglon"}`} />
                  ))}
                </span>
                <span className="text-sm text-tinta-suave">
                  <span className="cifra">{Math.min(sb.proyectosActivos, 2)}</span> de 2 proyectos gratis usados
                </span>
              </div>
              {sb.proyectos.length ? (
                <ul className="mt-3 divide-y divide-renglon text-[0.95rem]">
                  {sb.proyectos.map((p) => {
                    const e = estadoSupabase(p.estado);
                    return (
                      <li key={p.ref} className="flex items-center justify-between gap-3 py-1.5">
                        <span className={`min-w-0 truncate ${p.nombre === "4n4-n8n" ? "font-bold" : ""}`}>{p.nombre}</span>
                        <span className="shrink-0 text-sm">
                          <Estado tono={e.tono}>{e.texto}</Estado>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-[0.95rem] text-tinta-suave">Sin proyectos todavía. 4n4 creará uno llamado 4n4-n8n.</p>
              )}
            </>
          ) : sbExpirado ? (
            <p className="text-[0.95rem] text-tinta-suave">El permiso de Supabase venció. Vuelve a conectarlo; tus flujos siguen intactos.</p>
          ) : (
            <p className="text-[0.95rem] text-tinta-suave">
              Aquí se guardan tus flujos y su historial, en una base de datos gratuita a tu nombre.
            </p>
          )}
        </Cuenta>
      </div>
    </div>
  );
}

/** Formulario para pegar la API key de Render (Render no ofrece OAuth). */
function ConectarRender({ expirado, alConectar }: { expirado: boolean; alConectar: () => void }) {
  const [apiKey, setApiKey] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<RespuestaError | null>(null);

  async function conectar(e: FormEvent) {
    e.preventDefault();
    const clave = apiKey.trim();
    if (!clave) return;
    setEnviando(true);
    setError(null);
    const r = await pedir<{ ok: true }>("/api/conectar/render", { metodo: "POST", cuerpo: { apiKey: clave } });
    setEnviando(false);
    if (!r.ok) {
      setError(r);
      return;
    }
    setApiKey("");
    alConectar();
  }

  return (
    <form onSubmit={conectar} className="space-y-3 text-[0.95rem]">
      {expirado ? (
        <p role="alert" className="rounded-lg border border-margen/40 bg-margen-claro px-3 py-2 font-semibold">
          Tu API key de Render ya no funciona (la borraste o venció). Pega una nueva; tu n8n sigue intacto.
        </p>
      ) : (
        <p className="text-tinta-suave">Aquí corre tu n8n, en un servicio web gratuito.</p>
      )}
      <ol className="list-decimal space-y-1 pl-5 text-tinta-suave">
        <li>
          Entra a{" "}
          <a href={URL_API_KEYS_RENDER} target="_blank" rel="noopener noreferrer" className="font-semibold text-libro-oscuro underline underline-offset-2">
            Render → Account Settings → API Keys
          </a>
          .
        </li>
        <li>
          Da clic en <strong className="text-tinta">Create API key</strong>, elige tu workspace y el permiso{" "}
          <strong className="text-tinta">All</strong>.
        </li>
        <li>Copia la clave (solo se muestra una vez) y pégala aquí.</li>
      </ol>
      <div>
        <label htmlFor="render-api-key" className="mb-1 block font-semibold">
          API key de Render
        </label>
        <input
          id="render-api-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="rnd_…"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          className="campo font-mono text-sm"
          aria-describedby="render-api-key-nota"
          required
        />
        <p id="render-api-key-nota" className="mt-1 text-sm text-tinta-suave">
          Se guarda cifrada solo en este dispositivo (cookie) y nunca en servidores de 4n4.
        </p>
      </div>
      {error ? <MensajeError error={error} /> : null}
      <button type="submit" className="boton boton-primario w-full" disabled={!apiKey.trim() || enviando}>
        {enviando ? <Girando /> : null}
        Conectar
      </button>
      <p className="text-sm text-tinta-suave">
        ¿No tienes cuenta?{" "}
        <a href="https://dashboard.render.com/register" target="_blank" rel="noopener noreferrer" className="font-semibold text-libro-oscuro underline underline-offset-2">
          Crea una gratis en Render
        </a>{" "}
        con <strong className="text-tinta">Sign in with GitHub</strong> o <strong className="text-tinta">Google</strong>. El plan
        gratuito no necesita tarjeta; si Render te la pide, es solo para verificar tu identidad.
      </p>
    </form>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <div className="h-10 w-2/3 rounded-md bg-renglon/60" />
      <div className="h-4 w-full rounded bg-renglon/50" />
      <div className="h-4 w-4/5 rounded bg-renglon/50" />
    </div>
  );
}
