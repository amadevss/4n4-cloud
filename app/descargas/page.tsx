import type { Metadata } from "next";
import Link from "next/link";
import { Encabezado } from "@/components/encabezado";
import { Pie } from "@/components/pie";

export const metadata: Metadata = {
  title: "4n4 para Windows",
  description: "Instala n8n en tu propia computadora con Windows, gratis y con tus datos en tu equipo.",
};

const PASOS = [
  {
    titulo: "Descomprime el archivo",
    texto: "Da clic derecho sobre 4n4-windows.zip y elige “Extraer todo…”. Guarda la carpeta donde quieras, por ejemplo en Documentos.",
  },
  {
    titulo: "Doble clic en “Instalar 4n4.bat”",
    texto: "Se abre una ventana negra que descarga lo necesario. Déjala trabajar hasta que diga que terminó; la primera vez tarda unos minutos. Si Windows muestra un aviso azul, elige “Más información” y luego “Ejecutar de todas formas”.",
  },
  {
    titulo: "Abre “Abrir 4n4” en tu escritorio",
    texto: "Se crea un acceso directo. Al abrirlo, n8n arranca y aparece en tu navegador. Desde ahí trabajas igual que en la nube.",
  },
];

const REQUISITOS = [
  ["Sistema", "Windows 10 u 11"],
  ["Espacio libre", "Alrededor de 1 GB"],
  ["Internet", "Solo para la primera instalación"],
  ["Costo", "Gratis"],
];

export default function Descargas() {
  return (
    <>
      <Encabezado />
      <main id="contenido" className="mx-auto w-full max-w-5xl flex-1 px-5 py-12">
        <div className="grid gap-10 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="text-4xl font-extrabold sm:text-5xl">4n4 para Windows</h1>
            <p className="mt-5 text-lg text-tinta-suave">
              La misma herramienta, instalada en tu propia computadora. n8n corre en tu equipo, no se duerme y tus
              datos nunca salen de él. Incluye los 7 flujos de práctica.
            </p>
            <a href="/descargas/4n4-windows.zip" download className="boton boton-primario mt-8 px-6 text-lg">
              Descargar 4n4 para Windows (.zip)
            </a>
            <p className="mt-3 text-sm text-tinta-suave">
              ¿Prefieres no instalar nada?{" "}
              <Link href="/" className="font-semibold text-libro-oscuro underline underline-offset-2">
                Usa 4n4 Cloud
              </Link>
              : corre en el plan gratuito de Render (512 MB) con tus datos en tu Supabase; si se duerme, tarda
              alrededor de un minuto en despertar.
            </p>
          </div>
          <aside aria-labelledby="requisitos" className="self-start rounded-xl border border-renglon-fuerte bg-hoja p-6">
            <h2 id="requisitos" className="text-xl font-bold">
              Lo que necesitas
            </h2>
            <dl className="mt-4 divide-y divide-renglon">
              {REQUISITOS.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-tinta-suave">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>

        <section aria-labelledby="pasos" className="mt-16">
          <h2 id="pasos" className="text-2xl font-bold">
            Cómo instalarlo
          </h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            {PASOS.map((p, i) => (
              <li key={p.titulo} className="border-t-2 border-tinta pt-4">
                <span className="cifra font-titulo text-3xl font-extrabold text-margen" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="mt-2 text-lg font-bold">
                  <span className="sr-only">Paso {i + 1}: </span>
                  {p.titulo}
                </h3>
                <p className="mt-2 text-tinta-suave">{p.texto}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <Pie />
    </>
  );
}
