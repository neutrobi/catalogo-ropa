import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { NOMBRE_TIENDA } from "@/lib/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const descripcion = "Ropa, zapatos y accesorios. Novedades cada día, aparta tu favorito por WhatsApp.";

export const metadata: Metadata = {
  title: NOMBRE_TIENDA,
  description: descripcion,
  openGraph: {
    title: NOMBRE_TIENDA,
    description: descripcion,
    type: "website",
    locale: "es_MX",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} h-full antialiased`}>
      <body suppressHydrationWarning className="min-h-full bg-neutral-50">
        {children}
      </body>
    </html>
  );
}
