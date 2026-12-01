import Link from "next/link";

export function Pie() {
  return (
    <footer className="mt-auto border-t border-renglon bg-hoja">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-tinta-suave sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="font-titulo text-base text-tinta">
            El nuevo lenguaje de programación es el lenguaje humano.
          </p>
          <p>
            Ing. Bryan Oliveros Pérez ·{" "}
            <a className="underline underline-offset-2 hover:text-tinta" href="https://instagram.com/ingbryanoliveros" rel="noopener noreferrer" target="_blank">
              @ingbryanoliveros
            </a>{" "}
            ·{" "}
            <a className="underline underline-offset-2 hover:text-tinta" href="https://bryanoliveros.com" rel="noopener noreferrer" target="_blank">
              bryanoliveros.com
            </a>
          </p>
        </div>
        <nav aria-label="Enlaces del pie" className="flex gap-4">
          <Link className="underline underline-offset-2 hover:text-tinta" href="/descargas">
            4n4 para Windows
          </Link>
          <Link className="underline underline-offset-2 hover:text-tinta" href="/privacidad">
            Tus datos
          </Link>
        </nav>
      </div>
    </footer>
  );
}
