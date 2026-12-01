"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { EstadoInstanciaResp, InstanciaInfo, RespuestaError } from "@/lib/tipos";
import { pedir } from "@/lib/cliente/api";
import {
  ETAPAS_ACTUALIZANDO,
  ETAPAS_DORMIDAS,
  estadoSupabase,
  etapaServicio,
  numero,
  reglasContrasena,
  urlServicioRender,
} from "@/lib/cliente/formato";
import { Dialogo, Estado, Girando, MensajeError } from "@/components/ui";

type Accion = "despertar" | "reiniciar" | "restaurar-ejemplos";

const TEXTO_ACCION: Record<Accion, { hecho: string; confirmar?: string }> = {
  despertar: { hecho: "Despertando tu n8n. Tarda alrededor de 1 minuto (más si la base de datos estaba en pausa); esta tarjeta se actualiza sola." },
  reiniciar: {
    hecho: "Reiniciando tu n8n. Vuelve en 1 a 2 minutos.",
    confirmar: "¿Reiniciar tu n8n? Si tienes el editor abierto, guarda tus cambios antes.",
  },
  "restaurar-ejemplos": {
    hecho: "Listo. Tu n8n se vuelve a desplegar (2 a 5 minutos) e importa los flujos de práctica que falten.",
    confirmar:
      "Se volverán a importar los flujos de práctica que hayas borrado. Los que ya existen no se tocan. Tu n8n se volverá a desplegar (2 a 5 minutos). ¿Continuar?",
  },
};

export function TarjetaInstancia({
  info,
  estado,
  error,
  alActualizar,
  avisar,
}: {
  info?: InstanciaInfo;
  estado: EstadoInstanciaResp | null;
  error: RespuestaError | null;
  alActualizar: () => void;
  avisar: (texto: string, tono?: "bien" | "mal") => void;
}) {
  const [trabajando, setTrabajando] = useState<Accion | null>(null);
  const [errorAccion, setErrorAccion] = useState<RespuestaError | null>(null);
  const [dialogo, setDialogo] = useState(false);

  const url = estado?.servicio.url ?? info?.url;
  const serviceId = estado?.servicio.id ?? info?.serviceId;
  const etapa = etapaServicio(estado?.servicio.etapa);
  const sb = estadoSupabase(estado?.supabase.estado);
  const enLinea = Boolean(estado?.n8n?.enLinea);
  const dormido = estado
    ? ETAPAS_DORMIDAS.includes(estado.servicio.etapa) || estado.supabase.estado === "INACTIVE"
    : false;
  const actualizando = estado ? ETAPAS_ACTUALIZANDO.includes(estado.servicio.etapa) : false;

  async function ejecutar(accion: Accion) {
    const t = TEXTO_ACCION[accion];
    if (t.confirmar && !window.confirm(t.confirmar)) return;
    setTrabajando(accion);
    setErrorAccion(null);
    const r = await pedir<{ ok: true }>(`/api/instancia/${accion}`, { metodo: "POST" });
    setTrabajando(null);
    if (r.ok) {
      avisar(t.hecho);
      alActualizar();
    } else {
      setErrorAccion(r);
    }
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-renglon-fuerte bg-hoja">
      <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-start">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-lg">
            {estado ? (
              <Estado tono={enLinea ? "bien" : dormido ? "pausa" : etapa.tono === "mal" ? "mal" : "espera"}>
                {enLinea
                  ? "Tu n8n está en línea"
                  : dormido
                    ? "Tu n8n está dormido"
                    : etapa.tono === "mal"
                      ? "Tu n8n tiene un problema"
                      : actualizando
                        ? "Tu n8n se está actualizando"
                        : "Tu n8n está arrancando"}
              </Estado>
            ) : (
              <Estado tono="neutro">Consultando tu n8n…</Estado>
            )}
          </p>
          {url ? (
            <p className="mt-1 truncate text-[0.95rem] text-tinta-suave">
              <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-tinta">
                {url.replace(/^https?:\/\//, "")}
              </a>
            </p>
          ) : null}

          <dl className="mt-5 grid gap-x-8 gap-y-3 text-[0.95rem] sm:grid-cols-3">
            <div>
              <dt className="text-tinta-suave">Programa (Render)</dt>
              <dd className="mt-0.5">{estado ? <Estado tono={etapa.tono}>{etapa.texto}</Estado> : "—"}</dd>
            </div>
            <div>
              <dt className="text-tinta-suave">Base de datos (Supabase)</dt>
              <dd className="mt-0.5">{estado ? <Estado tono={sb.tono}>{sb.texto}</Estado> : "—"}</dd>
            </div>
            <div>
              <dt className="text-tinta-suave">n8n responde</dt>
              <dd className="mt-0.5">{estado ? <Estado tono={enLinea ? "bien" : "pausa"}>{enLinea ? "Sí" : "Todavía no"}</Estado> : "—"}</dd>
            </div>
          </dl>
          {dormido ? (
            <p className="mt-4 rounded-lg bg-marcador-claro px-4 py-2.5 text-[0.95rem]">
              Las cuentas gratuitas se duermen cuando no se usan. Usa <strong>Despertar</strong> y espera alrededor de un
              minuto (unos más si la base de datos de Supabase estaba en pausa).
            </p>
          ) : actualizando && !enLinea ? (
            <p className="mt-4 rounded-lg bg-marcador-claro px-4 py-2.5 text-[0.95rem]">
              Render está {estado?.servicio.etapa === "CONSTRUYENDO" ? "construyendo" : "desplegando"} tu n8n. Suele tardar de 2 a 5
              minutos (la primera vez, hasta 10); esta tarjeta se actualiza sola.
            </p>
          ) : etapa.tono === "mal" ? (
            <p className="mt-4 rounded-lg bg-margen-claro px-4 py-2.5 text-[0.95rem]">
              Revisa los registros (Logs) de tu servicio en Render para ver qué pasó y prueba <strong>Reiniciar</strong>.{" "}
              <a href={urlServicioRender(serviceId)} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                Ver en Render
              </a>
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2 md:w-56">
          <Link href="/n8n" className="boton boton-primario">
            Abrir n8n
          </Link>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="boton boton-secundario">
              Abrir en pestaña nueva
            </a>
          ) : null}
          {serviceId ? (
            <a href={urlServicioRender(serviceId)} target="_blank" rel="noopener noreferrer" className="boton boton-texto">
              Ver en Render
            </a>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="px-6 pb-4">
          <MensajeError error={error} alReintentar={alActualizar} />
        </div>
      ) : null}
      {errorAccion ? (
        <div className="px-6 pb-4">
          <MensajeError error={errorAccion} />
        </div>
      ) : null}

      <Metricas estado={estado} />

      <div className="flex flex-wrap gap-2 border-t border-renglon bg-papel/60 px-6 py-3">
        <BotonAccion accion="despertar" etiqueta="Despertar" trabajando={trabajando} ejecutar={ejecutar} destacar={dormido} />
        <BotonAccion accion="reiniciar" etiqueta="Reiniciar" trabajando={trabajando} ejecutar={ejecutar} />
        <button type="button" className="boton boton-texto text-sm" onClick={() => setDialogo(true)} disabled={Boolean(trabajando)}>
          Cambiar contraseña de n8n
        </button>
        <BotonAccion accion="restaurar-ejemplos" etiqueta="Restaurar ejemplos" trabajando={trabajando} ejecutar={ejecutar} />
        <button type="button" className="boton boton-texto ml-auto text-sm" onClick={alActualizar}>
          Actualizar estado
        </button>
        <p className="w-full text-sm text-tinta-suave">
          Cambiar la contraseña, guardar claves o restaurar ejemplos vuelve a desplegar tu n8n en Render: queda sin servicio
          de 2 a 5 minutos.
        </p>
      </div>

      <DialogoContrasena
        abierto={dialogo}
        alCerrar={() => setDialogo(false)}
        alGuardar={() => {
          setDialogo(false);
          avisar("Contraseña cambiada. Tu n8n se vuelve a desplegar; úsala para entrar en 2 a 5 minutos.");
          alActualizar();
        }}
      />
    </article>
  );
}

function BotonAccion({
  accion,
  etiqueta,
  trabajando,
  ejecutar,
  destacar = false,
}: {
  accion: Accion;
  etiqueta: string;
  trabajando: Accion | null;
  ejecutar: (a: Accion) => void;
  destacar?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => ejecutar(accion)}
      disabled={Boolean(trabajando)}
      className={`boton text-sm ${destacar ? "boton-primario min-h-9 py-1" : "boton-texto"}`}
    >
      {trabajando === accion ? <Girando /> : null}
      {etiqueta}
    </button>
  );
}

function Metricas({ estado }: { estado: EstadoInstanciaResp | null }) {
  if (!estado) return null;
  const n = estado.n8n;
  if (!n) {
    return (
      <p className="border-t border-renglon px-6 py-4 text-[0.95rem] text-tinta-suave">
        No se pudo leer la actividad de tu n8n. Si la base de datos está en pausa, despiértala y vuelve a consultar.
      </p>
    );
  }
  const cifras = [
    { etiqueta: "Flujos", valor: n.flujos },
    { etiqueta: "Activos", valor: n.activos },
    { etiqueta: "Ejecuciones, 7 días", valor: n.ejecuciones7d.total },
  ];
  return (
    <div className="grid grid-cols-2 border-t border-renglon sm:grid-cols-4">
      {cifras.map((c) => (
        <div key={c.etiqueta} className="border-r border-renglon px-6 py-4 last:border-r-0">
          <p className="cifra font-titulo text-3xl font-extrabold">{numero(c.valor)}</p>
          <p className="text-sm text-tinta-suave">{c.etiqueta}</p>
        </div>
      ))}
      <div className="px-6 py-4">
        <p className="cifra font-titulo text-xl font-bold">
          <span className="text-libro">{numero(n.ejecuciones7d.exito)}</span>
          <span className="px-1.5 text-renglon-fuerte">/</span>
          <span className={n.ejecuciones7d.error ? "text-margen" : "text-tinta-suave"}>{numero(n.ejecuciones7d.error)}</span>
        </p>
        <p className="text-sm text-tinta-suave">Con éxito / con error</p>
      </div>
    </div>
  );
}

function DialogoContrasena({
  abierto,
  alCerrar,
  alGuardar,
}: {
  abierto: boolean;
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const [contrasena, setContrasena] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<RespuestaError | null>(null);
  const reglas = reglasContrasena(contrasena);
  const valida = reglas.every((r) => r.cumple) && contrasena === confirmar;

  function cerrar() {
    setContrasena("");
    setConfirmar("");
    setError(null);
    alCerrar();
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!valida) return;
    setGuardando(true);
    setError(null);
    const r = await pedir<{ ok: true }>("/api/instancia/contrasena", { metodo: "POST", cuerpo: { contrasena } });
    setGuardando(false);
    if (r.ok) {
      setContrasena("");
      setConfirmar("");
      alGuardar();
    } else setError(r);
  }

  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo="Cambiar contraseña de n8n">
      <form onSubmit={guardar} className="space-y-4">
        <p className="text-[0.95rem] text-tinta-suave">
          Es la contraseña con la que entras al editor de n8n. Para aplicarla, tu n8n se vuelve a desplegar en Render (2 a 5
          minutos sin servicio).
        </p>
        <CampoContrasena id="nueva" etiqueta="Nueva contraseña" valor={contrasena} alCambiar={setContrasena} />
        <ReglasContrasena contrasena={contrasena} />
        <CampoContrasena
          id="confirmar-nueva"
          etiqueta="Repite la contraseña"
          valor={confirmar}
          alCambiar={setConfirmar}
          error={confirmar && confirmar !== contrasena ? "No coincide con la anterior." : undefined}
        />
        {error ? <MensajeError error={error} /> : null}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="boton boton-secundario" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="boton boton-primario" disabled={!valida || guardando}>
            {guardando ? <Girando /> : null}
            Guardar contraseña
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

export function CampoContrasena({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  autoComplete = "new-password",
}: {
  id: string;
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  error?: string;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {etiqueta}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          autoComplete={autoComplete}
          className="campo pr-20"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          required
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-1 right-1 rounded-md px-3 text-sm font-semibold text-libro-oscuro hover:bg-libro-claro"
          aria-pressed={visible}
        >
          {visible ? "Ocultar" : "Ver"}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-margen">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ReglasContrasena({ contrasena }: { contrasena: string }) {
  return (
    <ul className="grid gap-1 text-sm sm:grid-cols-3" aria-label="Requisitos de la contraseña">
      {reglasContrasena(contrasena).map((r) => (
        <li key={r.texto} className={`flex items-center gap-1.5 ${r.cumple ? "text-libro" : "text-tinta-suave"}`}>
          <span aria-hidden="true" className={`inline-flex size-4 items-center justify-center rounded-full border ${r.cumple ? "border-libro bg-libro text-white" : "border-renglon-fuerte"}`}>
            {r.cumple ? (
              <svg viewBox="0 0 12 12" className="size-2.5">
                <path d="M2.5 6.5l2.2 2L9.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : null}
          </span>
          {r.texto}
          <span className="sr-only">{r.cumple ? " (cumple)" : " (pendiente)"}</span>
        </li>
      ))}
    </ul>
  );
}
