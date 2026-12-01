import type { Metadata } from "next";
import { Encabezado } from "@/components/encabezado";
import { Pie } from "@/components/pie";

export const metadata: Metadata = { title: "Tus datos" };

const LUGARES = [
  {
    donde: "Este navegador (cookies cifradas)",
    que: "Tu sesión de Google, la API key de Render que pegaste y el acceso a Supabase. Si guardas claves de OpenAI, Anthropic o Gemini, también van aquí, cifradas. Al cerrar sesión o desconectar una cuenta se borran.",
  },
  {
    donde: "Este dispositivo (almacenamiento local)",
    que: "Tu progreso en los flujos de práctica y la dirección de tu n8n. Nunca contraseñas ni claves.",
  },
  {
    donde: "Tu proyecto de Supabase",
    que: "La base de datos de tu n8n: flujos, ejecuciones y credenciales cifradas. También una copia de tu progreso para que lo veas en otros dispositivos.",
  },
  {
    donde: "Tu servicio en Render",
    que: "El programa n8n y su configuración, guardada como variables de entorno privadas del servicio. Ahí se copian tus claves opcionales para que los flujos de IA las usen. Render no guarda tus flujos: esos viven en tu Supabase.",
  },
];

export default function Privacidad() {
  return (
    <>
      <Encabezado />
      <main id="contenido" className="mx-auto w-full max-w-3xl flex-1 px-5 py-12">
        <h1 className="text-4xl font-extrabold">Dónde quedan tus datos</h1>
        <p className="mt-4 text-lg text-tinta-suave">
          4n4 Cloud no tiene base de datos propia. Solo conecta tus cuentas y te ayuda a instalar n8n en ellas. Esto
          es lo que se guarda y en qué lugar.
        </p>
        <dl className="mt-10 divide-y divide-renglon border-y border-renglon">
          {LUGARES.map((l) => (
            <div key={l.donde} className="grid gap-2 py-5 sm:grid-cols-[15rem_1fr] sm:gap-6">
              <dt className="font-titulo text-lg font-bold">{l.donde}</dt>
              <dd className="text-tinta-suave">{l.que}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 text-tinta-suave">
          Puedes borrar todo cuando quieras: desconecta tus cuentas desde el panel, elimina el servicio 4n4-n8n en
          Render y el proyecto en Supabase. Si ya no usarás la API key de Render, bórrala en Render → Account
          Settings → API Keys.
        </p>
      </main>
      <Pie />
    </>
  );
}
