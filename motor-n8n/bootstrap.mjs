// 4n4 Cloud — preparación del motor ANTES de arrancar n8n (solo módulos integrados de Node).
//
// Lo llama entrypoint.sh cuando N4_PRECARGA != "0" o N4_SYNC_CREDENCIALES != "0".
// Corre el CLI de n8n de forma SECUENCIAL (un proceso a la vez, sin el servidor) para
// caber en los 512 MB del plan Free de Render, y al terminar sale; luego entrypoint.sh
// hace exec de n8n. Mientras trabaja sirve en $PORT una página "Preparando…" para que
// Render detecte el puerto abierto; /healthz responde 503 (aún no está listo).
//
//  1. Si N4_PRECARGA != "0": `n8n list:workflow --onlyId` y `n8n import:workflow` solo
//     de los flujos del paquete cuyo ID fijo aún no existe (no sobrescribe cambios).
//  2. Si N4_SYNC_CREDENCIALES != "0" y hay claves: `n8n import:credentials` (upsert por ID).
//
// Comportamiento verificado en el código de n8n@2.49.9 (npm, dist/):
//  - Todo comando del CLI corre las migraciones al iniciar (BaseCommand.init → migrate()),
//    así que funciona con una base de datos vacía. La migración CreateUserManagement crea
//    un usuario "cascarón" con rol global:owner y CreateProject le crea su proyecto personal.
//  - `import:workflow` / `import:credentials` sin --userId/--projectId asignan al proyecto
//    personal del usuario con rol global:owner (ese cascarón). Al arrancar, `n8n start` con
//    N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true llama a OwnershipService.setupOwner, que
//    ACTUALIZA ese mismo usuario (correo, nombre, hash) en lugar de crear otro: los flujos
//    y credenciales quedan del dueño configurado.
//  - `list:workflow --onlyId` imprime un ID por línea (logger.info).
//  - `import:workflow` conserva el "id" del JSON y hace upsert; los deja inactivos.
//  - `import:credentials` espera un ARREGLO; si "data" es un objeto lo cifra con
//    N8N_ENCRYPTION_KEY (sin la rotación de llaves experimental no depende de la BD).

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const PUERTO = Number(process.env.PORT || process.env.N8N_PORT || 5678);
const DIR_FLUJOS = "/opt/n4/workflows";
const CLI_TIMEOUT_MS = 6 * 60 * 1000;
// Presupuesto compartido: no sumar tres timeouts de 6 min al arranque de n8n.
// Reservamos al menos 5 minutos del margen habitual de despliegue de Render.
const solicitado = Number(process.env.N4_PREPARACION_PRESUPUESTO_MS || 10 * 60 * 1000);
const PREPARACION_MS = Number.isFinite(solicitado) && solicitado > 0
  ? Math.min(solicitado, 10 * 60 * 1000)
  : 10 * 60 * 1000;
const finPreparacion = Date.now() + PREPARACION_MS;
let preparacionIncompleta = false;

// Deben coincidir con lib/paquetes.ts → ID_CREDENCIAL
const CREDENCIALES = [
  {
    env: "N4_OPENAI_API_KEY",
    id: "n4credopenai0001",
    name: "OpenAI (4n4)",
    type: "openAiApi",
    data: (k) => ({ apiKey: k, organizationId: "", url: "https://api.openai.com/v1", header: false }),
  },
  {
    env: "N4_ANTHROPIC_API_KEY",
    id: "n4credanthrop001",
    name: "Anthropic (4n4)",
    type: "anthropicApi",
    data: (k) => ({ apiKey: k, url: "https://api.anthropic.com", header: false }),
  },
  {
    env: "N4_GEMINI_API_KEY",
    id: "n4credgemini0001",
    name: "Gemini (4n4)",
    type: "googlePalmApi",
    data: (k) => ({ host: "https://generativelanguage.googleapis.com", apiKey: k }),
  },
];

const log = (msg) => console.log(`[4n4] ${msg}`);

// Valores que nunca deben aparecer en los registros
const SECRETOS = [
  ...CREDENCIALES.map((c) => process.env[c.env]),
  process.env.DB_POSTGRESDB_PASSWORD,
  process.env.N8N_ENCRYPTION_KEY,
]
  .map((v) => (v || "").trim())
  .filter((v) => v.length >= 4);
const ocultar = (texto) => SECRETOS.reduce((t, s) => t.split(s).join("***"), String(texto));

// ── Página "Preparando…" mientras corre el CLI ──
const PAGINA = `<!DOCTYPE html>
<html lang="es-MX"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="15">
<title>4n4 Cloud · Preparando n8n</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0}
main{max-width:520px;margin:24px;padding:32px;border-radius:16px;background:#1e293b}h1{margin:0 0 12px;font-size:1.5rem}p{line-height:1.6}</style>
</head><body><main><h1>Preparando tu n8n…</h1>
<p>Estamos cargando los flujos de ejemplo y tus credenciales. Esta página se actualiza sola; tarda de 1 a 5 minutos.</p>
</main></body></html>`;

function abrirPaginaDeEspera() {
  return new Promise((resolve) => {
    const servidor = http.createServer((req, res) => {
      const ruta = (req.url || "/").split("?")[0];
      if (ruta.startsWith("/healthz")) {
        res.writeHead(503, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
        res.end(JSON.stringify({ status: "preparando" }));
        return;
      }
      res.writeHead(503, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "15" });
      res.end(req.method === "HEAD" ? undefined : PAGINA);
    });
    servidor.on("error", (e) => {
      log(`No pude abrir la página de espera en el puerto ${PUERTO} (${e.code || e.message}); sigo sin ella.`);
      resolve(null);
    });
    servidor.listen(PUERTO, "0.0.0.0", () => resolve(servidor));
  });
}

function cerrarPaginaDeEspera(servidor) {
  if (!servidor) return Promise.resolve();
  return new Promise((resolve) => {
    servidor.close(() => resolve());
    servidor.closeAllConnections?.();
    setTimeout(resolve, 3000).unref();
  });
}

/** Ejecuta el CLI de n8n. Devuelve { codigo, salida } con la salida ya sin secretos. */
let hijoActual = null;
function n8nCli(args) {
  return new Promise((resolve) => {
    const margen = Math.min(CLI_TIMEOUT_MS, finPreparacion - Date.now());
    if (margen <= 0) {
      resolve({ codigo: -1, salida: "presupuesto total de preparación agotado" });
      return;
    }
    const env = { ...process.env, N8N_LOG_LEVEL: "info", N8N_LOG_OUTPUT: "console" };
    for (const c of CREDENCIALES) delete env[c.env];
    let salida = "";
    let hijo;
    try {
      hijo = spawn("n8n", args, { env, stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      resolve({ codigo: -1, salida: ocultar(e?.message || e) });
      return;
    }
    hijoActual = hijo;
    const juntar = (d) => {
      salida += d.toString();
      if (salida.length > 200000) salida = salida.slice(-100000);
    };
    hijo.stdout.on("data", juntar);
    hijo.stderr.on("data", juntar);
    const t = setTimeout(() => {
      salida += "\n(tiempo agotado)";
      hijo.kill("SIGKILL");
    }, margen);
    hijo.on("error", (e) => {
      clearTimeout(t);
      hijoActual = null;
      resolve({ codigo: -1, salida: ocultar(salida + "\n" + (e?.message || e)) });
    });
    hijo.on("close", (codigo) => {
      clearTimeout(t);
      hijoActual = null;
      resolve({ codigo: codigo ?? -1, salida: ocultar(salida) });
    });
  });
}

const colaDeSalida = (s, n = 8) =>
  s.split("\n").map((l) => l.trim()).filter(Boolean).slice(-n).join(" | ");

function carpetaPrivada() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "n4-"));
}

function escribirPrivado(archivo, contenido) {
  fs.writeFileSync(archivo, contenido, { mode: 0o600 });
}

async function precargarFlujos() {
  const pack = (process.env.N4_WORKFLOW_PACK || "kgf").trim() || "kgf";
  if (!/^[a-z0-9_-]+$/i.test(pack)) {
    preparacionIncompleta = true;
    log(`N4_WORKFLOW_PACK="${pack}" no es válido; no se precargan flujos.`);
    return;
  }
  const dir = path.join(DIR_FLUJOS, pack);
  if (!fs.existsSync(dir)) {
    preparacionIncompleta = true;
    log(`No existe el paquete de flujos "${pack}"; no se precarga nada.`);
    return;
  }

  const flujos = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    try {
      const w = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      if (typeof w.id !== "string" || !w.id) {
        preparacionIncompleta = true;
        log(`El flujo ${f} no tiene "id" fijo; lo omito.`);
        continue;
      }
      flujos.push({ archivo: f, id: w.id, nombre: w.name || f, contenido: w });
    } catch (e) {
      preparacionIncompleta = true;
      log(`No pude leer ${f}: ${e.message}`);
    }
  }
  if (flujos.length === 0) {
    preparacionIncompleta = true;
    log(`El paquete "${pack}" no tiene flujos.`);
    return;
  }

  // ¿Cuáles existen ya? (si esto falla NO importamos: el import sobrescribiría cambios del usuario)
  log("Consultando los flujos existentes (la primera vez también crea las tablas; puede tardar)…");
  const lista = await n8nCli(["list:workflow", "--onlyId"]);
  if (lista.codigo !== 0) {
    preparacionIncompleta = true;
    log(`No pude consultar los flujos existentes (código ${lista.codigo}); no importo nada para no sobrescribir. Detalle: ${colaDeSalida(lista.salida)}`);
    return;
  }
  const faltan = flujos.filter((w) => !new RegExp(`(^|[^A-Za-z0-9])${w.id}([^A-Za-z0-9]|$)`, "m").test(lista.salida));
  if (faltan.length === 0) {
    log(`Los ${flujos.length} flujos del paquete "${pack}" ya existen; no importo nada.`);
    return;
  }

  const tmp = carpetaPrivada();
  try {
    for (const w of faltan) {
      const contenido = { ...w.contenido, active: false };
      escribirPrivado(path.join(tmp, w.archivo), JSON.stringify(contenido));
    }
    log(`Importando ${faltan.length} de ${flujos.length} flujos del paquete "${pack}": ${faltan.map((w) => w.nombre).join(", ")}.`);
    const r = await n8nCli(["import:workflow", "--separate", `--input=${tmp}`]);
    if (r.codigo === 0) {
      log(`Flujos importados (quedan inactivos). ${colaDeSalida(r.salida, 2)}`);
    } else {
      preparacionIncompleta = true;
      log(`Falló la importación de flujos (código ${r.codigo}). Detalle: ${colaDeSalida(r.salida)}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function importarCredenciales() {
  const presentes = CREDENCIALES.filter((c) => (process.env[c.env] || "").trim() !== "");
  if (presentes.length === 0) {
    log("No hay claves opcionales (OpenAI, Anthropic, Gemini); no creo credenciales.");
    return;
  }
  const arreglo = presentes.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    data: c.data(process.env[c.env].trim()),
  }));
  const tmp = carpetaPrivada();
  const archivo = path.join(tmp, "credenciales.json");
  try {
    escribirPrivado(archivo, JSON.stringify(arreglo));
    log(`Creando/actualizando credenciales: ${presentes.map((c) => c.name).join(", ")}.`);
    const r = await n8nCli(["import:credentials", `--input=${archivo}`]);
    if (r.codigo === 0) {
      log("Credenciales listas (cifradas con la clave de la instancia).");
    } else {
      preparacionIncompleta = true;
      log(`Falló la importación de credenciales (código ${r.codigo}). Detalle: ${colaDeSalida(r.salida)}`);
    }
  } finally {
    try {
      fs.writeFileSync(archivo, "", { mode: 0o600 });
    } catch {}
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

let servidor = null;

async function salirPorSenal(senal) {
  log(`Recibí ${senal}; detengo la preparación.`);
  try {
    hijoActual?.kill("SIGTERM");
  } catch {}
  await cerrarPaginaDeEspera(servidor);
  process.exit(0);
}
process.on("SIGTERM", () => salirPorSenal("SIGTERM"));
process.on("SIGINT", () => salirPorSenal("SIGINT"));

async function main() {
  const inicio = Date.now();
  servidor = await abrirPaginaDeEspera();

  if ((process.env.N4_PRECARGA ?? "1").trim() !== "0") {
    try {
      await precargarFlujos();
    } catch (e) {
      preparacionIncompleta = true;
      log(`Error en la precarga de flujos: ${ocultar(e?.message || e)}`);
    }
  } else {
    log("N4_PRECARGA=0: no se precargan flujos.");
  }

  if ((process.env.N4_SYNC_CREDENCIALES ?? "0").trim() !== "0") {
    try {
      await importarCredenciales();
    } catch (e) {
      preparacionIncompleta = true;
      log(`Error al importar credenciales: ${ocultar(e?.message || e)}`);
    }
  } else {
    log("N4_SYNC_CREDENCIALES=0: no toco las credenciales.");
  }

  await cerrarPaginaDeEspera(servidor);
  if (preparacionIncompleta) {
    log(`Preparación incompleta en ${Math.round((Date.now() - inicio) / 1000)} s; arranco n8n sin marcarla completa. Revisa los detalles anteriores y vuelve a intentar desde el panel.`);
    process.exitCode = 1;
  } else {
    log(`Preparación terminada en ${Math.round((Date.now() - inicio) / 1000)} s; arranco n8n.`);
  }
}

main()
  .catch(async (e) => {
    log(`Error inesperado en la preparación: ${ocultar(e?.message || e)}`);
    process.exitCode = 1;
    await cerrarPaginaDeEspera(servidor);
  });
