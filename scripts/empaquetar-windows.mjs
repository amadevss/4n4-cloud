#!/usr/bin/env node
/**
 * 4n4 Cloud — Empaqueta el instalador local de Windows.
 *
 * Genera public/descargas/4n4-windows.zip con:
 *   4n4-windows/
 *     Instalar 4n4.bat, instalar-4n4.ps1, Abrir 4n4.bat, abrir-4n4.ps1,
 *     Desinstalar 4n4.bat, desinstalar-4n4.ps1, LEEME.txt
 *     flujos/<paquete>/*.json   (copiados de motor-n8n/workflows/<paquete>/)
 *
 * Uso:  node scripts/empaquetar-windows.mjs [paquete]     (paquete por defecto: kgf)
 * Sin dependencias: usa el comando `zip` del sistema (Linux/macOS, Git Bash)
 * o, si no existe, PowerShell `Compress-Archive` (Windows).
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paquete = process.argv[2] ?? "kgf";
const dirWindows = join(raiz, "windows");
const dirFlujos = join(raiz, "motor-n8n", "workflows", paquete);
const dirSalida = join(raiz, "public", "descargas");
const zipSalida = join(dirSalida, "4n4-windows.zip");

const ARCHIVOS = [
  "Instalar 4n4.bat",
  "instalar-4n4.ps1",
  "Abrir 4n4.bat",
  "abrir-4n4.ps1",
  "Desinstalar 4n4.bat",
  "desinstalar-4n4.ps1",
  "LEEME.txt",
];

function fallar(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

// 1. Validaciones
for (const a of ARCHIVOS) {
  if (!existsSync(join(dirWindows, a))) fallar(`Falta windows/${a}`);
}
if (!existsSync(dirFlujos)) fallar(`No existe motor-n8n/workflows/${paquete}/`);
const flujos = readdirSync(dirFlujos).filter((f) => f.endsWith(".json")).sort();
if (flujos.length === 0) fallar(`motor-n8n/workflows/${paquete}/ no tiene archivos .json`);

const avisos = [];
for (const f of flujos) {
  let j;
  try {
    j = JSON.parse(readFileSync(join(dirFlujos, f), "utf8"));
  } catch (e) {
    fallar(`${f} no es JSON válido: ${e.message}`);
  }
  if (!Array.isArray(j.nodes) || typeof j.connections !== "object") fallar(`${f} no parece un flujo de n8n`);
  if (typeof j.id !== "string" || j.id.length === 0) avisos.push(`${f} no tiene "id" fijo`);
}
for (const a of ["instalar-4n4.ps1", "abrir-4n4.ps1", "desinstalar-4n4.ps1"]) {
  const buf = readFileSync(join(dirWindows, a));
  if (!(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf)) avisos.push(`${a} no tiene BOM UTF-8 (PowerShell 5.1 leerá mal los acentos)`);
}

// 2. Carpeta temporal con la estructura final
const tmp = mkdtempSync(join(tmpdir(), "4n4-zip-"));
const carpeta = join(tmp, "4n4-windows");
mkdirSync(join(carpeta, "flujos", paquete), { recursive: true });
// El ZIP debe funcionar también cuando el código se obtuvo como blobs de Git
// (LF). Conserva los bytes UTF-8/BOM y normaliza solo los archivos de Windows.
for (const a of ARCHIVOS) {
  const origen = readFileSync(join(dirWindows, a));
  const crlf = Buffer.from(origen.toString("latin1").replace(/\r?\n/g, "\r\n"), "latin1");
  writeFileSync(join(carpeta, a), crlf);
}
for (const f of flujos) cpSync(join(dirFlujos, f), join(carpeta, "flujos", paquete, f));

// 3. Comprimir
mkdirSync(dirSalida, { recursive: true });
rmSync(zipSalida, { force: true });

let r = spawnSync("zip", ["-r", "-X", "-q", zipSalida, "4n4-windows"], { cwd: tmp, stdio: "inherit" });
if (r.error) {
  console.warn("· No se encontró `zip`; intento con PowerShell Compress-Archive…");
  const ps = process.platform === "win32" ? "powershell.exe" : "pwsh";
  r = spawnSync(
    ps,
    ["-NoProfile", "-Command", `Compress-Archive -Path '${carpeta}' -DestinationPath '${zipSalida}' -Force`],
    { stdio: "inherit" },
  );
  if (r.error) {
    rmSync(tmp, { recursive: true, force: true });
    fallar("No hay `zip` ni PowerShell. Instala zip (p. ej. `sudo apt install zip`) o ejecútalo en Windows.");
  }
}
rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0 || !existsSync(zipSalida)) fallar("No se pudo crear el ZIP.");

const kb = Math.round(readFileSync(zipSalida).length / 1024);
console.log(`✓ ${zipSalida.replace(raiz + "/", "")} (${kb} KB): ${ARCHIVOS.length} scripts + ${flujos.length} flujos de "${paquete}"`);
for (const a of avisos) console.warn(`⚠ ${a}`);
