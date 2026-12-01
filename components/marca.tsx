import Link from "next/link";

/** Logotipo: "4n4" como cifra de libro mayor, con la nube en texto. */
export function Marca({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-baseline gap-1.5 rounded-md" aria-label="4n4 Cloud, inicio">
      <span className="font-titulo text-2xl font-extrabold tracking-tight text-tinta">
        4<span className="text-libro">n</span>4
      </span>
      <span className="font-titulo text-lg font-medium text-tinta-suave">Cloud</span>
    </Link>
  );
}
