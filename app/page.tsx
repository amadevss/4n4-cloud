import Link from "next/link";
import { Suspense } from "react";
import { Encabezado } from "@/components/encabezado";
import { Pie } from "@/components/pie";
import { CtaPortada } from "@/components/sesion";
import { AvisoErrorEntrada } from "@/components/aviso-error-entrada";

const ASIENTOS = [
  {
    concepto: "Entra con Google",
    detalle: "Con la cuenta que ya usas. No hay contraseñas nuevas que recordar.",
  },
  {
    concepto: "Conecta Render y Supabase",
    detalle: "Dos cuentas gratuitas: en Render corre tu n8n y en Supabase se guardan tus flujos.",
  },
  {
    concepto: "Tu n8n listo con 7 flujos de práctica",
    detalle: "Facturas en dólares, solicitudes internas, chatbots y correos, listos para abrir y modificar.",
  },
];

function PolizaInstalacion() {
  return (
    <figure className="hoja-rayada relative overflow-hidden rounded-xl border border-renglon-fuerte shadow-[0_1px_0_var(--color-renglon-fuerte),0_18px_40px_-24px_rgb(28_43_54/0.35)]">
      <figcaption className="flex items-end justify-between gap-4 border-b-2 border-tinta py-3 pr-5 pl-17">
        <span className="font-titulo text-lg font-bold">Póliza de instalación</span>
        <span className="text-sm text-tinta-suave">Importe</span>
      </figcaption>
      <ol className="divide-y divide-renglon">
        {ASIENTOS.map((a, i) => (
          <li key={a.concepto} className="grid grid-cols-[3.25rem_1fr_auto] items-start gap-x-4 py-4 pr-5">
            <span className="cifra pt-0.5 text-center font-titulo text-xl font-bold text-margen" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <p className="font-bold">
                <span className="sr-only">Paso {i + 1}: </span>
                {a.concepto}
              </p>
              <p className="mt-0.5 text-[0.95rem] leading-snug text-tinta-suave">{a.detalle}</p>
            </div>
            <span className="cifra pt-0.5 font-titulo text-lg">$0.00</span>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-[3.25rem_1fr_auto] items-baseline gap-x-4 border-t-2 border-tinta py-4 pr-5">
        <span />
        <span className="font-titulo text-lg font-bold">Total</span>
        <span className="cifra doble-subrayado font-titulo text-2xl font-extrabold text-libro">$0.00</span>
      </div>
    </figure>
  );
}

export default function Portada() {
  return (
    <>
      <Encabezado />
      <main id="contenido" className="flex-1">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-12 pb-16 md:grid-cols-[1.05fr_1fr] md:pt-20 md:pb-24">
          <div className="max-w-xl">
            <Suspense fallback={null}>
              <AvisoErrorEntrada />
            </Suspense>
            <h1 className="text-4xl font-extrabold sm:text-5xl md:text-[3.5rem]">Tu propio n8n, gratis y en tus cuentas.</h1>
            <p className="mt-5 text-lg text-tinta-suave">
              n8n es la herramienta con la que conectas formularios, correos e inteligencia artificial para que las
              tareas repetitivas se hagan solas. 4n4 Cloud la instala por ti en tus propias cuentas gratuitas, sin
              servidores que rentar ni nada que configurar a mano.
            </p>
            <div className="mt-8">
              <Suspense fallback={<span className="block h-13 w-60 rounded-lg bg-renglon/70" aria-hidden="true" />}>
                <CtaPortada />
              </Suspense>
            </div>
            <p className="mt-4 text-sm text-tinta-suave">
              ¿Prefieres tenerlo en tu computadora?{" "}
              <Link href="/descargas" className="font-semibold text-libro-oscuro underline underline-offset-2">
                Descarga 4n4 para Windows
              </Link>
              .
            </p>
          </div>
          <PolizaInstalacion />
        </section>

        <section aria-labelledby="saber" className="border-t border-renglon bg-hoja">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[14rem_1fr]">
            <h2 id="saber" className="text-2xl font-bold">
              Antes de empezar
            </h2>
            <dl className="grid gap-8 sm:grid-cols-2">
              <div>
                <dt className="font-titulo text-lg font-bold">Lo gratis tiene límites</dt>
                <dd className="mt-2 text-tinta-suave">
                  Tu n8n corre en el plan gratuito de Render: 512 MB de memoria, suficiente para practicar. Render lo
                  duerme tras 15 minutos sin uso; 4n4 lo mantiene despierto, pero si se duerme tarda alrededor de un
                  minuto en volver. Supabase pausa la base de datos después de unos días sin actividad. Desde tu panel
                  despiertas todo con un botón.
                </dd>
              </div>
              <div>
                <dt className="font-titulo text-lg font-bold">Tus datos se quedan contigo</dt>
                <dd className="mt-2 text-tinta-suave">
                  Tus flujos y ejecuciones viven en tu Supabase, y tu progreso en este dispositivo. 4n4 Cloud no tiene
                  base de datos propia: los accesos a tus cuentas se guardan cifrados en este navegador.{" "}
                  <Link href="/privacidad" className="font-semibold text-libro-oscuro underline underline-offset-2">
                    Ver el detalle
                  </Link>
                  .
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </main>
      <Pie />
    </>
  );
}
