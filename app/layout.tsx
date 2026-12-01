import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

const cuerpo = Atkinson_Hyperlegible_Next({
  variable: "--font-cuerpo",
  subsets: ["latin"],
  display: "swap",
});

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "4n4 Cloud",
    template: "%s · 4n4 Cloud",
  },
  description:
    "Tu propio n8n gratis, en tus cuentas y sin servidores. Entra con Google, conecta Hugging Face y Supabase, y empieza con 7 flujos de práctica.",
};

export const viewport: Viewport = {
  themeColor: "#2e6a4f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className={`${cuerpo.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
