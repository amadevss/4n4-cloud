// 4n4 Cloud — bootstrap del Space (solo módulos integrados de Node, sin dependencias npm).
//
// 1. Espera a que n8n esté listo (GET /healthz/readiness = 200: BD conectada, migraciones
//    aplicadas y servidor completo; si no existe, usa /healthz).
// 2. Si N4_PRECARGA != "0": importa los flujos del paquete cuyo ID fijo aún no existe.
// 3. Importa/actualiza las credenciales de las claves opcionales presentes (IDs fijos).
// 4. Latido cada 6 h: GET https://$SPACE_HOST/healthz.
//
// Comportamiento verificado en el código de n8n@2.49.9 (npm):
//  - `n8n list:workflow --onlyId` imprime un ID por línea (logger.info) y sale con 0/1.
//  - `n8n import:workflow` conserva el "id" del JSON y hace upsert (sobrescribe si ya existe),
//    por eso aquí solo se importan los que faltan. Sin --userId/--projectId asigna al
//    proyecto personal del owner (que n8n crea al iniciar con N8N_INSTANCE_OWNER_*).
//    Siempre los deja inactivos (--activeState=false por defecto).
//  - `n8n import:credentials` espera un ARREGLO; si "data" es un objeto lo cifra con
//    N8N_ENCRYPTION_KEY; hace upsert por "id".
//  - Los comandos CLI corren migrate() al iniciar; por eso se ejecutan solo después de que
//    el proceso principal reporta migraciones completas (readiness).

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PUERTO = Number(process.env.N8N_PORT || 5678);
const BASE_LOCAL = `http://127.0.0.1:${PUERTO}`;
const DIR_FLUJOS = "/opt/n4/workflows";
const ESPERA_MAX_MS = 10 * 60 * 1000;
const LATIDO_MS = 6 * 60 * 60 * 1000;
const CLI_TIMEOUT_MS = 5 * 60 * 1000;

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
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Valores que nunca deben aparecer en los registros
const SECRETOS = CREDENCIALES.map((c) => (process.env[c.env] || "").trim()).filter((v) => v.length >= 4);
const ocultar = (texto) => SECRETOS.reduce((t, s) => t.split(s).join("***"), String(texto));

async function obtener(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    await res.arrayBuffer().catch(() => {});
    return res.status;
  } finally {
    clearTimeout(t);
  }
}

async function esperarN8n() {
  const inicio = Date.now();
  let avisado = false;
  while (Date.now() - inicio < ESPERA_MAX_MS) {
    try {
      const estado = await obtener(`${BASE_LOCAL}/healthz/readiness`, 5000);
      if (estado === 200) return true;
      if (estado === 404 && (await obtener(`${BASE_LOCAL}/healthz`, 5000)) === 200) return true;
    } catch {
      // n8n aún no escucha
    }
    if (!avisado && Date.now() - inicio > 60000) {
      log("n8n sigue arrancando (migraciones de base de datos la primera vez); sigo esperando…");
      avisado = true;
    }
    await esperar(5000);
  }
  return false;
}

/** Ejecuta el CLI de n8n. Devuelve { codigo, salida } con la salida ya sin secretos. */
function n8nCli(args) {
  return new Promise((resolve) => {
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
    const juntar = (d) => {
      salida += d.toString();
      if (salida.length > 200000) salida = salida.slice(-100000);
    };
    hijo.stdout.on("data", juntar);
    hijo.stderr.on("data", juntar);
    const t = setTimeout(() => {
      salida += "\n(tiempo agotado)";
      hijo.kill("SIGKILL");
    }, CLI_TIMEOUT_MS);
    hijo.on("error", (e) => {
      clearTimeout(t);
      resolve({ codigo: -1, salida: ocultar(salida + "\n" + (e?.message || e)) });
    });
    hijo.on("close", (codigo) => {
      clearTimeout(t);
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
    log(`N4_WORKFLOW_PACK="${pack}" no es válido; no se precargan flujos.`);
    return;
  }
  const dir = path.join(DIR_FLUJOS, pack);
  if (!fs.existsSync(dir)) {
    log(`No existe el paquete de flujos "${pack}"; no se precarga nada.`);
    return;
  }

  const flujos = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    try {
      const w = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      if (typeof w.id !== "string" || !w.id) {
        log(`El flujo ${f} no tiene "id" fijo; lo omito.`);
        continue;
      }
      flujos.push({ archivo: f, id: w.id, nombre: w.name || f, contenido: w });
    } catch (e) {
      log(`No pude leer ${f}: ${e.message}`);
    }
  }
  if (flujos.length === 0) {
    log(`El paquete "${pack}" no tiene flujos.`);
    return;
  }

  // ¿Cuáles existen ya? (si esto falla NO importamos: el import sobrescribiría cambios del usuario)
  const lista = await n8nCli(["list:workflow", "--onlyId"]);
  if (lista.codigo !== 0) {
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
      log(`Falló la importación de credenciales (código ${r.codigo}). Detalle: ${colaDeSalida(r.salida)}`);
    }
  } finally {
    try {
      fs.writeFileSync(archivo, "", { mode: 0o600 });
    } catch {}
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function iniciarLatido() {
  const host = (process.env.SPACE_HOST || "").trim();
  if (!host) {
    log("SPACE_HOST vacío; no inicio el latido.");
    return;
  }
  const url = `https://${host}/healthz`;
  log(`Latido activo: GET ${url} cada 6 horas.`);
  setInterval(async () => {
    try {
      const estado = await obtener(url, 30000);
      log(`Latido: ${url} respondió ${estado}.`);
    } catch (e) {
      log(`Latido: sin respuesta de ${url} (${e?.name === "AbortError" ? "tiempo agotado" : e?.message || e}).`);
    }
  }, LATIDO_MS);
}

async function main() {
  log("Bootstrap: esperando a que n8n esté listo…");
  const listo = await esperarN8n();
  if (!listo) {
    log("n8n no estuvo listo en 10 minutos; omito la precarga y las credenciales.");
  } else {
    log("n8n está listo.");
    if ((process.env.N4_PRECARGA ?? "1").trim() !== "0") {
      try {
        await precargarFlujos();
      } catch (e) {
        log(`Error en la precarga de flujos: ${ocultar(e?.message || e)}`);
      }
    } else {
      log("N4_PRECARGA=0: no se precargan flujos.");
    }
    try {
      await importarCredenciales();
    } catch (e) {
      log(`Error al importar credenciales: ${ocultar(e?.message || e)}`);
    }
    log("Bootstrap terminado.");
  }
  iniciarLatido();
}

process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));

main().catch((e) => {
  log(`Error inesperado en el bootstrap: ${ocultar(e?.message || e)}`);
  iniciarLatido();
});
