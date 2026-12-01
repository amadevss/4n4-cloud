"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { CuentasResp, EtapaSpace, PasoInstalacion, RespuestaError } from "@/lib/tipos";
import { PAQUETES, PAQUETE_POR_DEFECTO } from "@/lib/paquetes";
import { esperar, pedir } from "@/lib/cliente/api";
import { actualizarEstado, subirClave } from "@/lib/cliente/estado";
import { estadoSupabase, etapaSpace, reglasContrasena } from "@/lib/cliente/formato";
import { Cargando, Girando, MensajeError } from "@/components/ui";
import { CampoContrasena, ReglasContrasena } from "@/components/panel/instancia";

type PasoActivo = Exclude<PasoInstalacion, "listo">;
type EstadoPaso = "pendiente" | "en_curso" | "hecho" | "error";

const ORDEN: PasoActivo[] = ["crear_supabase", "esperar_supabase", "preparar_bd", "crear_space", "esperar_space"];

const TEXTO_PASO: Record<PasoActivo, { titulo: string; explicacion: string }> = {
  crear_supabase: {
    titulo: "Crear tu base de datos",
    explicacion: "Pedimos a Supabase un proyecto llamado 4n4-n8n. Si ya tienes uno con ese nombre, lo reutilizamos.",
  },
  esperar_supabase: {
    titulo: "Encender la base de datos",
    explicacion: "Supabase la está preparando. Suele tardar de 1 a 3 minutos.",
  },
  preparar_bd: {
    titulo: "Preparar el espacio para tus flujos",
    explicacion: "Creamos las tablas de n8n y guardamos una llave de cifrado que solo vive en tu base de datos.",
  },
  crear_space: {
    titulo: "Copiar n8n a tu Hugging Face",
    explicacion: "Creamos tu Space con su configuración. Tu contraseña viaja cifrada; nadie más la puede leer.",
  },
  esperar_space: {
    titulo: "Encender tu n8n y cargar los 7 flujos",
    explicacion: "Hugging Face construye y arranca tu n8n. Es el paso más largo: de 3 a 10 minutos. Puedes dejar esta pestaña abierta.",
  },
};

const MAX_SUPABASE_MS = 6 * 60_000;
const MAX_SPACE_MS = 12 * 60_000;
/** Espera extra (desde que n8n responde) a que se confirme la precarga de los flujos. */
const MAX_PRECARGA_MS = 4 * 60_000;
const ETAPAS_FALLIDAS: EtapaSpace[] = ["BUILD_ERROR", "RUNTIME_ERROR", "CONFIG_ERROR"];

class FalloPaso extends Error {
  constructor(public respuesta: RespuestaError) {
    super(respuesta.error);
  }
}

const fallo = (error: string, codigo: RespuestaError["codigo"] = "otro") => new FalloPaso({ ok: false, error, codigo });

function minutos(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Asistente({ email }: { email: string }) {
  const [cuentas, setCuentas] = useState<CuentasResp | RespuestaError | null>(null);
  const [fase, setFase] = useState<"formulario" | "instalando" | "listo">("formulario");

  // Formulario
  const [contrasena, setContrasena] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [org, setOrg] = useState("");

  // Máquina de pasos
  const [pasos, setPasos] = useState<Record<PasoActivo, EstadoPaso>>(() =>
    Object.fromEntries(ORDEN.map((p) => [p, "pendiente"])) as Record<PasoActivo, EstadoPaso>,
  );
  const [pasoActual, setPasoActual] = useState<PasoActivo | null>(null);
  const [detalle, setDetalle] = useState("");
  const [error, setError] = useState<RespuestaError | null>(null);
  const [inicioPaso, setInicioPaso] = useState(0);
  const [ahora, setAhora] = useState(0);
  const [resultado, setResultado] = useState<{ url: string; notaPrecarga: boolean } | null>(null);
  const datos = useRef<{ ref?: string; spaceId?: string; url?: string; reutilizado?: boolean; notaPrecarga?: boolean }>({});
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    void pedir<CuentasResp>("/api/cuentas").then((r) => {
      if (!vivo.current) return;
      setCuentas(r);
    });
    return () => {
      vivo.current = false;
    };
  }, []);

  // Reloj para el tiempo transcurrido del paso actual.
  useEffect(() => {
    if (fase !== "instalando") return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [fase]);

  // Aviso al cerrar la pestaña a media instalación.
  useEffect(() => {
    if (fase !== "instalando" || error) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [fase, error]);

  const ejecutarPaso = useCallback(
    async (paso: PasoActivo) => {
      const d = datos.current;
      switch (paso) {
        case "crear_supabase": {
          const r = await pedir<{ ok: true; ref: string; reutilizado?: boolean }>("/api/instalar/supabase", {
            metodo: "POST",
            cuerpo: org ? { orgSlug: org } : {},
          });
          if (!r.ok) throw new FalloPaso(r);
          d.ref = r.ref;
          d.reutilizado = r.reutilizado;
          if (r.reutilizado) setDetalle("Encontramos tu proyecto 4n4-n8n y lo vamos a reutilizar.");
          return;
        }
        case "esperar_supabase": {
          const inicio = Date.now();
          let fallos = 0;
          while (vivo.current) {
            const r = await pedir<{ ok: true; estado: string }>(`/api/instalar/supabase?ref=${encodeURIComponent(d.ref ?? "")}`);
            if (r.ok) {
              fallos = 0;
              if (r.estado === "ACTIVE_HEALTHY") return;
              if (["INIT_FAILED", "REMOVED", "RESTORE_FAILED"].includes(r.estado)) {
                throw fallo(`Supabase no pudo preparar la base de datos (${estadoSupabase(r.estado).texto}). Inténtalo de nuevo.`);
              }
              setDetalle(`Estado en Supabase: ${estadoSupabase(r.estado).texto}`);
            } else if (++fallos >= 3 || r.codigo === "token_expirado" || r.codigo === "supabase_no_conectado") {
              throw new FalloPaso(r);
            }
            if (Date.now() - inicio > MAX_SUPABASE_MS) {
              throw fallo("La base de datos está tardando más de lo normal. Espera un par de minutos y vuelve a intentar este paso.");
            }
            await esperar(5000);
          }
          return;
        }
        case "preparar_bd": {
          // Justo después de encenderse, la base a veces tarda unos segundos en aceptar conexiones.
          for (let intento = 1; ; intento++) {
            const r = await pedir<{ ok: true }>("/api/instalar/preparar-bd", { metodo: "POST", cuerpo: { ref: d.ref } });
            if (r.ok) return;
            if (intento >= 4 || r.codigo === "token_expirado") throw new FalloPaso(r);
            setDetalle("La base de datos aún se está acomodando. Reintentando…");
            await esperar(6000);
          }
        }
        case "crear_space": {
          for (let intento = 1; ; intento++) {
            const r = await pedir<{ ok: true; spaceId: string; url: string }>("/api/instalar/space", {
              metodo: "POST",
              cuerpo: {
                ref: d.ref,
                contrasena,
                ...(nombre.trim() ? { nombre: nombre.trim() } : {}),
                ...(apellido.trim() ? { apellido: apellido.trim() } : {}),
              },
            });
            if (r.ok) {
              d.spaceId = r.spaceId;
              d.url = r.url;
              return;
            }
            if (intento >= 2 || r.codigo !== "otro") throw new FalloPaso(r);
            await esperar(5000);
          }
        }
        case "esperar_space": {
          const inicio = Date.now();
          let fallos = 0;
          let errores = 0;
          let primeraVezEnLinea = 0;
          let precargaVista = false;
          while (vivo.current) {
            const r = await pedir<{ ok: true; etapa: EtapaSpace; enLinea: boolean; precargaCompleta?: boolean }>(
              `/api/instalar/space?spaceId=${encodeURIComponent(d.spaceId ?? "")}`,
            );
            if (r.ok) {
              fallos = 0;
              const precarga = r.precargaCompleta === true;
              if (precarga) precargaVista = true;
              if (r.etapa === "RUNNING" && r.enLinea && precarga) return;
              if (r.enLinea && !primeraVezEnLinea) primeraVezEnLinea = Date.now();
              // Sin confirmación de precarga: no esperar indefinidamente.
              if (primeraVezEnLinea && !precargaVista && Date.now() - primeraVezEnLinea > MAX_PRECARGA_MS) {
                d.notaPrecarga = true;
                return;
              }
              if (precargaVista && !r.enLinea) {
                setDetalle("Guardando tus flujos de ejemplo y reiniciando… (1–2 min)");
                await esperar(8000);
                if (Date.now() - inicio > MAX_SPACE_MS) {
                  throw fallo("Tu n8n está tardando más de lo normal en reiniciar. Espera unos minutos y vuelve a intentar este paso.");
                }
                continue;
              }
              if (r.etapa === "RUNNING" && r.enLinea) {
                setDetalle("n8n ya está encendido y está cargando tus 7 flujos de práctica…");
                await esperar(8000);
                continue;
              }
              if (ETAPAS_FALLIDAS.includes(r.etapa)) {
                if (++errores >= 2) {
                  throw fallo(
                    `Tu n8n no pudo arrancar (${etapaSpace(r.etapa).texto}). Vuelve a intentar este paso; si se repite, revisa los registros del Space en Hugging Face.`,
                  );
                }
              } else errores = 0;
              setDetalle(
                r.etapa === "RUNNING"
                  ? "n8n ya está encendido y está cargando tus flujos de práctica…"
                  : `Estado en Hugging Face: ${etapaSpace(r.etapa).texto}`,
              );
            } else if (++fallos >= 3 || r.codigo === "token_expirado" || r.codigo === "hf_no_conectado") {
              throw new FalloPaso(r);
            }
            if (Date.now() - inicio > MAX_SPACE_MS) {
              throw fallo("Tu n8n está tardando más de lo normal en encender. Espera unos minutos y vuelve a intentar este paso.");
            }
            await esperar(8000);
          }
          return;
        }
      }
    },
    [org, contrasena, nombre, apellido],
  );

  const terminar = useCallback(async () => {
    const d = datos.current;
    if (!d.spaceId || !d.url || !d.ref) return;
    const supabase = cuentas?.ok && cuentas.supabase.conectado ? cuentas.supabase : null;
    const proyecto = supabase?.proyectos.find((p) => p.ref === d.ref);
    actualizarEstado(
      (p) => ({
        ...p,
        email,
        supabase: { orgSlug: org || proyecto?.orgSlug || p.supabase?.orgSlug, projectRef: d.ref, projectName: proyecto?.nombre ?? "4n4-n8n", region: proyecto?.region },
        instancia: {
          spaceId: d.spaceId!,
          url: d.url!,
          supabaseRef: d.ref!,
          pack: PAQUETE_POR_DEFECTO,
          creadaEn: new Date().toISOString(),
        },
      }),
      ["instancia"],
    );
    await subirClave("instancia");
    if (vivo.current) {
      setResultado({ url: d.url, notaPrecarga: Boolean(d.notaPrecarga) });
      setFase("listo");
    }
  }, [cuentas, email, org]);

  const correr = useCallback(
    async (desde: PasoActivo) => {
      setFase("instalando");
      setError(null);
      for (const paso of ORDEN.slice(ORDEN.indexOf(desde))) {
        if (!vivo.current) return;
        setPasoActual(paso);
        setDetalle("");
        setInicioPaso(Date.now());
        setAhora(Date.now());
        setPasos((p) => ({ ...p, [paso]: "en_curso" }));
        try {
          await ejecutarPaso(paso);
        } catch (e) {
          const r = e instanceof FalloPaso ? e.respuesta : { ok: false as const, error: "Ocurrió un error inesperado.", codigo: "otro" as const };
          setPasos((p) => ({ ...p, [paso]: "error" }));
          setError(r);
          return;
        }
        setPasos((p) => ({ ...p, [paso]: "hecho" }));
      }
      setPasoActual(null);
      await terminar();
    },
    [ejecutarPaso, terminar],
  );

  /* ───────────── Vistas ───────────── */

  if (!cuentas) return <Cargando texto="Revisando tus cuentas…" />;
  if (!cuentas.ok) return <MensajeError error={cuentas} />;
  if (!cuentas.hf.conectado || !cuentas.supabase.conectado) {
    return (
      <div className="rounded-2xl border border-renglon-fuerte bg-hoja p-6">
        <p className="text-lg font-semibold">Antes de instalar, conecta Hugging Face y Supabase.</p>
        <p className="mt-1 text-tinta-suave">Son gratuitas: en una corre tu n8n y en la otra se guardan tus flujos.</p>
        <Link href="/panel" className="boton boton-primario mt-4">
          Ir a mi panel para conectarlas
        </Link>
      </div>
    );
  }

  const sb = cuentas.supabase;
  const orgs = sb.organizaciones;
  const existente = sb.proyectos.find((p) => p.nombre === "4n4-n8n");
  const sinLugar = !existente && sb.proyectosActivos >= 2;
  const valida = reglasContrasena(contrasena).every((r) => r.cumple) && contrasena === confirmar;

  if (fase === "formulario") {
    const enviar = (e: FormEvent) => {
      e.preventDefault();
      if (!valida) return;
      void correr("crear_supabase");
    };
    return (
      <form onSubmit={enviar} className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6 rounded-2xl border border-renglon-fuerte bg-hoja p-6">
          <div>
            <h2 className="text-xl font-bold">Tu acceso a n8n</h2>
            <p className="mt-1 text-[0.95rem] text-tinta-suave">
              Entrarás a n8n con tu correo <strong className="text-tinta">{email}</strong> y esta contraseña. Anótala en un lugar
              seguro.
            </p>
          </div>
          <CampoContrasena id="contrasena" etiqueta="Contraseña para n8n" valor={contrasena} alCambiar={setContrasena} />
          <ReglasContrasena contrasena={contrasena} />
          <CampoContrasena
            id="confirmar"
            etiqueta="Repite la contraseña"
            valor={confirmar}
            alCambiar={setConfirmar}
            error={confirmar && confirmar !== contrasena ? "No coincide con la anterior." : undefined}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="nombre" className="mb-1 block font-semibold">
                Nombre <span className="font-normal text-tinta-suave">(opcional)</span>
              </label>
              <input id="nombre" className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="given-name" />
            </div>
            <div>
              <label htmlFor="apellido" className="mb-1 block font-semibold">
                Apellido <span className="font-normal text-tinta-suave">(opcional)</span>
              </label>
              <input id="apellido" className="campo" value={apellido} onChange={(e) => setApellido(e.target.value)} autoComplete="family-name" />
            </div>
          </div>
          {orgs.length > 1 && !existente ? (
            <div>
              <label htmlFor="org" className="mb-1 block font-semibold">
                Organización de Supabase
              </label>
              <select id="org" className="campo" value={org} onChange={(e) => setOrg(e.target.value)}>
                <option value="">La primera disponible</option>
                {orgs.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <button type="submit" className="boton boton-primario w-full text-lg sm:w-auto sm:px-8" disabled={!valida}>
            Instalar mi n8n
          </button>
        </div>

        <aside className="space-y-4 text-[0.95rem]">
          <div className="rounded-xl border border-renglon bg-hoja p-5">
            <h3 className="font-bold">Qué se va a crear</h3>
            <ul className="mt-2 space-y-2 text-tinta-suave">
              <li>
                En Supabase: {existente ? <>tu proyecto <strong className="text-tinta">4n4-n8n</strong> existente (se reutiliza)</> : <>un proyecto nuevo llamado <strong className="text-tinta">4n4-n8n</strong></>}.
              </li>
              <li>
                En Hugging Face: un Space público llamado <strong className="text-tinta">{cuentas.hf.username}/4n4-n8n</strong>. El código es
                visible, pero tus datos y contraseñas quedan en secretos privados.
              </li>
              <li>
                {PAQUETES[PAQUETE_POR_DEFECTO].flujos.length} flujos de práctica precargados.
              </li>
            </ul>
          </div>
          {sinLugar ? (
            <div role="alert" className="rounded-xl border border-margen/40 bg-margen-claro p-5">
              <p className="font-semibold">Ya usas tus 2 proyectos gratis de Supabase.</p>
              <p className="mt-1 text-tinta-suave">
                Pausa o elimina uno desde Supabase antes de instalar; si no, la creación fallará.
              </p>
              <a href="https://supabase.com/dashboard/projects" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-libro-oscuro underline underline-offset-2">
                Abrir mis proyectos en Supabase
              </a>
            </div>
          ) : null}
        </aside>
      </form>
    );
  }

  if (fase === "listo") {
    const url = resultado?.url;
    return (
      <div className="hoja-rayada rounded-2xl border border-renglon-fuerte py-10 pr-6 pl-17">
        <h2 className="text-3xl font-extrabold">Tu n8n está listo</h2>
        <p className="mt-2 max-w-xl text-lg text-tinta-suave">
          Entra con tu correo <strong className="text-tinta">{email}</strong> y la contraseña que elegiste. Tus 7 flujos de
          práctica ya te esperan en la lista de flujos.
        </p>
        {resultado?.notaPrecarga ? (
          <p className="mt-3 max-w-xl rounded-lg bg-marcador-claro px-4 py-2.5 text-[0.95rem]">
            Los flujos de ejemplo aún se están guardando. Si no los ves, espera un par de minutos: tu n8n puede reiniciarse
            una vez más. También puedes usar “Restaurar ejemplos” desde tu panel.
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/n8n" className="boton boton-primario px-6 text-lg">
            Abrir n8n
          </Link>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="boton boton-secundario">
              Abrir en pestaña nueva
            </a>
          ) : null}
          <Link href="/panel" className="boton boton-secundario">
            Ir a mi panel
          </Link>
        </div>
      </div>
    );
  }

  // Instalando
  const hechos = ORDEN.filter((p) => pasos[p] === "hecho").length;
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
      <ol className="overflow-hidden rounded-2xl border border-renglon-fuerte bg-hoja" aria-label="Pasos de la instalación">
        {ORDEN.map((paso, i) => {
          const est = pasos[paso];
          const actual = paso === pasoActual;
          return (
            <li
              key={paso}
              aria-current={actual ? "step" : undefined}
              className={`flex gap-4 border-b border-renglon px-6 py-5 last:border-b-0 ${actual && est === "en_curso" ? "bg-marcador-claro/60" : ""} ${est === "error" ? "bg-margen-claro" : ""}`}
            >
              <span
                aria-hidden="true"
                className={`cifra flex size-9 shrink-0 items-center justify-center rounded-full font-titulo font-bold ${
                  est === "hecho"
                    ? "bg-libro text-white"
                    : est === "error"
                      ? "bg-margen text-white"
                      : est === "en_curso"
                        ? "border-2 border-tinta text-tinta"
                        : "border-2 border-renglon-fuerte text-lapiz"
                }`}
              >
                {est === "hecho" ? "✓" : est === "en_curso" ? <Girando /> : est === "error" ? "!" : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`font-bold ${est === "pendiente" ? "text-tinta-suave" : ""}`}>
                  {TEXTO_PASO[paso].titulo}
                  <span className="sr-only">
                    {est === "hecho" ? " (terminado)" : est === "en_curso" ? " (en curso)" : est === "error" ? " (con error)" : " (pendiente)"}
                  </span>
                </p>
                {actual || est === "error" ? (
                  <>
                    <p className="mt-1 text-[0.95rem] text-tinta-suave">{TEXTO_PASO[paso].explicacion}</p>
                    {est === "en_curso" ? (
                      <p className="mt-2 flex flex-wrap gap-x-4 text-sm" aria-live="polite">
                        {detalle ? <span>{detalle}</span> : null}
                        <span className="cifra text-tinta-suave">Tiempo: {minutos(ahora - inicioPaso)}</span>
                      </p>
                    ) : null}
                    {est === "error" && error ? (
                      <div className="mt-3">
                        <MensajeError error={error} reconectar={paso === "crear_space" || paso === "esperar_space" ? "hf" : "supabase"} />
                        <button type="button" className="boton boton-primario mt-3" onClick={() => void correr(paso)}>
                          Reintentar este paso
                        </button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <aside className="space-y-4 text-[0.95rem]">
        <div className="rounded-xl border border-renglon bg-hoja p-5">
          <p className="cifra font-titulo text-3xl font-extrabold">
            {hechos} <span className="text-lg font-semibold text-tinta-suave">de {ORDEN.length} pasos</span>
          </p>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-renglon/70" aria-hidden="true">
            <div className="h-full rounded-full bg-marcador transition-[width] duration-500" style={{ width: `${(hechos / ORDEN.length) * 100}%` }} />
          </div>
          <p className="mt-4 text-tinta-suave">
            No cierres esta pestaña. Si se interrumpe, vuelve a esta página: 4n4 reutiliza lo que ya se creó.
          </p>
        </div>
      </aside>
    </div>
  );
}
