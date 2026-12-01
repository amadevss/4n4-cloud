"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CuentasResp, EstadoInstanciaResp, ProveedorClave, RespuestaError } from "@/lib/tipos";
import { PAQUETE_POR_DEFECTO } from "@/lib/paquetes";
import { pedir } from "@/lib/cliente/api";
import { actualizarEstado, estadoVacio, obtenerEstado, sincronizarConRemoto, useEstado } from "@/lib/cliente/estado";
import { Aviso, Cargando, Seccion } from "@/components/ui";
import { TarjetasCuentas } from "./cuentas";
import { TarjetaInstancia } from "./instancia";
import { MisAvances } from "./avances";
import { ClavesOpcionales } from "./claves";
import { Respaldo } from "./respaldo";

export interface UsuarioGoogle {
  email: string;
  nombre?: string;
  imagen?: string;
}

type AvisoPanel = { texto: string; tono: "bien" | "mal" } | null;

function avisoInicial(params: URLSearchParams): AvisoPanel {
  const c = params.get("conectado");
  if (c === "hf") return { texto: "Hugging Face quedó conectado.", tono: "bien" };
  if (c === "supabase") return { texto: "Supabase quedó conectado.", tono: "bien" };
  const e = params.get("error");
  if (!e) return null;
  const servicio = e === "hf" ? "Hugging Face" : e === "supabase" ? "Supabase" : "la cuenta";
  const motivo = params.get("motivo");
  const texto =
    motivo === "cancelado"
      ? `Cancelaste la conexión con ${servicio}. Puedes intentarlo cuando quieras.`
      : motivo === "configuracion"
        ? `La conexión con ${servicio} no está configurada en 4n4 Cloud. Avísale a tu instructor.`
        : motivo === "intercambio"
          ? `${servicio} no confirmó la conexión. Espera un momento e inténtalo de nuevo.`
          : motivo === "estado_invalido"
          ? `La conexión con ${servicio} tardó demasiado o se abrió en otra pestaña. Inténtalo de nuevo.`
          : `No se pudo conectar ${servicio}. Inténtalo de nuevo.`;
  return { texto, tono: "mal" };
}

export function Panel({ usuario }: { usuario: UsuarioGoogle }) {
  const router = useRouter();
  const params = useSearchParams();
  const [aviso, setAviso] = useState<AvisoPanel>(() => avisoInicial(new URLSearchParams(params.toString())));
  const [estado] = useEstado();
  const [cuentas, setCuentas] = useState<CuentasResp | RespuestaError | null>(null);
  const [instancia, setInstancia] = useState<EstadoInstanciaResp | null>(null);
  const [errorInstancia, setErrorInstancia] = useState<RespuestaError | null>(null);
  const [instanciaConsultada, setInstanciaConsultada] = useState(false);
  const [claves, setClaves] = useState<Partial<Record<ProveedorClave, boolean>> | null>(null);
  const sincronizado = useRef(false);

  // Limpia ?conectado= de la URL (el aviso ya se tomó al montar).
  useEffect(() => {
    if (params.has("conectado") || params.has("error") || params.has("motivo")) {
      router.replace("/panel", { scroll: false });
    }
  }, [params, router]);

  // Si en este dispositivo había otra cuenta de Google, empieza en limpio.
  useEffect(() => {
    const local = obtenerEstado();
    if (local.email && local.email !== usuario.email) {
      actualizarEstado(() => ({ ...estadoVacio(), email: usuario.email }));
    } else if (!local.email) {
      actualizarEstado((p) => ({ ...p, email: usuario.email }));
    }
  }, [usuario.email]);

  const cargarCuentas = useCallback(async () => {
    const r = await pedir<CuentasResp>("/api/cuentas");
    setCuentas(r);
    if (r.ok) {
      actualizarEstado((p) => ({
        ...p,
        hf: r.hf.conectado ? { username: r.hf.username, avatar: r.hf.avatar } : undefined,
        supabase: r.supabase.conectado ? { ...p.supabase, orgSlug: p.supabase?.orgSlug ?? r.supabase.organizaciones[0]?.slug } : undefined,
      }));
    }
    return r;
  }, []);

  const cargarInstancia = useCallback(async () => {
    const r = await pedir<EstadoInstanciaResp>("/api/instancia");
    setInstanciaConsultada(true);
    if (r.ok) {
      setInstancia(r);
      setErrorInstancia(null);
      const local = obtenerEstado();
      if (!local.instancia || local.instancia.spaceId !== r.space.id || local.instancia.url !== r.space.url) {
        actualizarEstado((p) => ({
          ...p,
          instancia: {
            spaceId: r.space.id,
            url: r.space.url,
            supabaseRef: r.supabase.ref,
            pack: p.instancia?.pack ?? PAQUETE_POR_DEFECTO,
            creadaEn: p.instancia?.creadaEn ?? new Date().toISOString(),
          },
        }));
      }
    } else {
      setErrorInstancia(r);
    }
  }, []);

  const ambas = Boolean(cuentas?.ok && cuentas.hf.conectado && cuentas.supabase.conectado);

  // Carga inicial: cuentas → sincroniza estado remoto → instancia.
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const r = await cargarCuentas();
      if (!vivo || !r.ok) return;
      if (r.supabase.conectado && !sincronizado.current) {
        sincronizado.current = true;
        await sincronizarConRemoto();
      }
      if (vivo && r.hf.conectado && r.supabase.conectado) await cargarInstancia();
    })();
    return () => {
      vivo = false;
    };
  }, [cargarCuentas, cargarInstancia]);

  // Actualiza el estado de la instancia: seguido mientras arranca, cada minuto cuando está en línea.
  const enLinea = Boolean(instancia?.n8n?.enLinea);
  useEffect(() => {
    if (!ambas || !instanciaConsultada) return;
    if (!instancia && !obtenerEstado().instancia) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void cargarInstancia();
    }, enLinea ? 60_000 : 10_000);
    return () => clearInterval(t);
  }, [ambas, instanciaConsultada, instancia, enLinea, cargarInstancia]);

  const cerrarAviso = useCallback(() => setAviso(null), []);
  const avisar = useCallback((texto: string, tono: "bien" | "mal" = "bien") => setAviso({ texto, tono }), []);
  const refrescarTodo = useCallback(() => {
    void cargarCuentas().then((r) => {
      if (r.ok && r.hf.conectado && r.supabase.conectado) void cargarInstancia();
    });
  }, [cargarCuentas, cargarInstancia]);

  const infoLocal = estado?.instancia;
  const hayInstancia = Boolean(instancia || infoLocal);
  const nombre = usuario.nombre?.split(" ")[0];
  const tieneOpenAI = claves?.openai ?? estado?.clavesConfiguradas?.openai;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-14 px-5 py-10">
      <div>
        <h1 className="text-4xl font-extrabold">{nombre ? `Hola, ${nombre}` : "Tu panel"}</h1>
        <p className="mt-2 text-lg text-tinta-suave">
          {hayInstancia
            ? "Desde aquí abres tu n8n, lo despiertas y llevas la cuenta de tus prácticas."
            : "Conecta tus dos cuentas gratuitas y en unos minutos tendrás tu propio n8n."}
        </p>
      </div>

      <Seccion id="mi-n8n" titulo="Mi n8n">
        {!cuentas ? (
          <Cargando texto="Revisando tus cuentas…" />
        ) : !ambas ? (
          <PasosConexion cuentas={cuentas} />
        ) : hayInstancia ? (
          <TarjetaInstancia info={infoLocal} estado={instancia} error={errorInstancia} alActualizar={() => void cargarInstancia()} avisar={avisar} />
        ) : !instanciaConsultada ? (
          <Cargando texto="Buscando tu n8n…" />
        ) : (
          <InvitacionInstalar />
        )}
      </Seccion>

      <Seccion id="cuentas" titulo="Tus cuentas" descripcion="Los accesos se guardan cifrados en este navegador. Puedes desconectarlos cuando quieras.">
        <TarjetasCuentas google={usuario} cuentas={cuentas} alCambiar={refrescarTodo} />
      </Seccion>

      <Seccion
        id="avances"
        titulo="Mis avances"
        descripcion="Los 7 flujos de práctica ya vienen en tu n8n. Ábrelos, ejecútalos y marca los que vayas dominando."
      >
        <MisAvances pack={infoLocal?.pack} porFlujo={instancia?.n8n?.porFlujo} tieneOpenAI={tieneOpenAI} />
      </Seccion>

      <Seccion
        id="claves"
        titulo="Claves opcionales"
        descripcion="Solo si quieres usar los flujos con inteligencia artificial. Puedes dejarlas vacías y practicar con los demás."
      >
        <ClavesOpcionales alCambiar={setClaves} />
      </Seccion>

      <Seccion id="respaldo" titulo="Respaldo y otras opciones">
        <Respaldo hayInstancia={hayInstancia} />
      </Seccion>

      {aviso ? <Aviso texto={aviso.texto} tono={aviso.tono} alCerrar={cerrarAviso} /> : null}
    </div>
  );
}

function PasosConexion({ cuentas }: { cuentas: CuentasResp | RespuestaError }) {
  const hf = cuentas.ok && cuentas.hf.conectado;
  const sb = cuentas.ok && cuentas.supabase.conectado;
  const pasos = [
    { hecho: true, texto: "Entraste con Google", accion: null },
    { hecho: hf, texto: "Conecta Hugging Face", accion: "/api/conectar/hf" },
    { hecho: sb, texto: "Conecta Supabase", accion: "/api/conectar/supabase" },
  ];
  return (
    <div className="rounded-2xl border-2 border-dashed border-renglon-fuerte bg-hoja p-6">
      <p className="text-lg font-semibold">Para instalar tu n8n, conecta tus dos cuentas gratuitas.</p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {pasos.map((p, i) => (
          <li key={p.texto} className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${p.hecho ? "border-libro/40 bg-libro-claro" : "border-renglon"}`}>
            <span
              className={`cifra flex size-8 shrink-0 items-center justify-center rounded-full font-titulo font-bold ${
                p.hecho ? "bg-libro text-white" : "border-2 border-renglon-fuerte text-tinta-suave"
              }`}
              aria-hidden="true"
            >
              {p.hecho ? "✓" : i + 1}
            </span>
            {p.hecho || !p.accion ? (
              <span className="font-semibold">
                {p.texto}
                <span className="sr-only"> (hecho)</span>
              </span>
            ) : (
              <a href={p.accion} className="font-semibold text-libro-oscuro underline underline-offset-2">
                {p.texto}
              </a>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function InvitacionInstalar() {
  return (
    <div className="hoja-rayada flex flex-col gap-5 rounded-2xl border border-renglon-fuerte py-8 pr-6 pl-17 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-xl">
        <p className="font-titulo text-2xl font-bold">Todo listo para instalar tu n8n</p>
        <p className="mt-1 text-tinta-suave">
          Eliges una contraseña y 4n4 hace el resto: crea tu base de datos, prepara tu n8n y carga los 7 flujos de
          práctica. Tarda entre 5 y 10 minutos.
        </p>
      </div>
      <Link href="/instalar" className="boton boton-primario shrink-0 px-7 text-lg">
        Instalar mi n8n
      </Link>
    </div>
  );
}
