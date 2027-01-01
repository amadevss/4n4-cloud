import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, chmodSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "bootstrap.mjs");
function ejecutar(cli, presupuesto) {
  const tmp = mkdtempSync(join(tmpdir(), "n4-test-"));
  try {
    const bin = join(tmp, "n8n");
    writeFileSync(bin, "#!" + process.execPath + "\n" + cli);
    chmodSync(bin, 0o700);
    return spawnSync(process.execPath, [script], {
      env: { ...process.env, PORT: "0", PATH: tmp + ":" + process.env.PATH,
        N4_PRECARGA: "0", N4_SYNC_CREDENCIALES: "1",
        N4_OPENAI_API_KEY: "test-secret-not-real",
        N4_ANTHROPIC_API_KEY: "", N4_GEMINI_API_KEY: "",
        N4_PREPARACION_PRESUPUESTO_MS: String(presupuesto) },
      encoding: "utf8", timeout: 6000
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
test("informa éxito solo si el CLI termina bien", () => {
  const r = ejecutar("process.exit(0)", 3000);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Credenciales listas/);
  assert.match(r.stdout, /Preparación terminada/);
});
test("falla sin imprimir la clave ni simular éxito", () => {
  const r = ejecutar("console.error('test-secret-not-real');process.exit(1)", 3000);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /Preparación incompleta/);
  assert.match(r.stdout, /\*\*\*/);
  assert.doesNotMatch(r.stdout + r.stderr, /test-secret-not-real|Preparación terminada/);
});
test("detiene el CLI que excede el presupuesto total", () => {
  const r = ejecutar("setInterval(()=>{},1000)", 500);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /tiempo agotado/);
  assert.match(r.stdout, /Preparación incompleta/);
});
