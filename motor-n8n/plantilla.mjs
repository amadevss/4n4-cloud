// 4n4 Cloud — página informativa del motor sin base de datos configurada (modo plantilla).
// Solo usa módulos integrados de Node.
import http from "node:http";

const PUERTO = Number(process.env.PORT || process.env.N8N_PORT || 5678);

const PAGINA = `<!DOCTYPE html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>4n4 Cloud · Plantilla de n8n</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
         background: #0f172a; color: #e2e8f0; }
  main { max-width: 560px; margin: 24px; padding: 32px; border-radius: 16px;
         background: #1e293b; box-shadow: 0 10px 30px rgba(0,0,0,.35); }
  h1 { margin: 0 0 12px; font-size: 1.6rem; }
  p { line-height: 1.6; margin: 0 0 12px; }
  code { background: #0f172a; padding: 2px 6px; border-radius: 6px; }
  small { display: block; margin-top: 24px; color: #94a3b8; }
</style>
</head>
<body>
<main>
  <h1>Esta es la plantilla de 4n4 Cloud</h1>
  <p>Este servicio todavía no tiene una base de datos configurada, por eso n8n no está encendido aquí.</p>
  <p><strong>Instálalo desde la app de 4n4 Cloud</strong>: la app crea tu servicio de n8n en tu cuenta de Render, lo conecta a tu proyecto de Supabase y te deja n8n listo con los flujos de ejemplo.</p>
  <p>Si prefieres configurarlo a mano, revisa <code>motor-n8n/README.md</code> en el repositorio de 4n4 Cloud.</p>
  <small>Ing. Bryan Oliveros Pérez · @ingbryanoliveros · bryanoliveros.com</small>
</main>
</body>
</html>`;

const servidor = http.createServer((req, res) => {
  const ruta = (req.url || "/").split("?")[0];
  if (ruta === "/healthz" || ruta === "/healthz/readiness") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify({ status: "ok", modo: "plantilla" }));
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { allow: "GET, HEAD" });
    res.end();
    return;
  }
  res.writeHead(ruta === "/" ? 200 : 404, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(req.method === "HEAD" ? undefined : PAGINA);
});

servidor.listen(PUERTO, "0.0.0.0", () => {
  console.log(`[4n4] Página informativa de la plantilla escuchando en el puerto ${PUERTO}.`);
});

const salir = (senal) => {
  console.log(`[4n4] Recibí ${senal}; cerrando la página informativa.`);
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on("SIGTERM", () => salir("SIGTERM"));
process.on("SIGINT", () => salir("SIGINT"));
