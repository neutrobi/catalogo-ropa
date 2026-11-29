import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { DESCRIPCION_TIENDA, NOMBRE_TIENDA } from "@/lib/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const dominioProduccion = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const urlSitio = dominioProduccion ? `https://${dominioProduccion}` : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(urlSitio),
  title: NOMBRE_TIENDA,
  description: DESCRIPCION_TIENDA,
  applicationName: NOMBRE_TIENDA,
  openGraph: {
    title: NOMBRE_TIENDA,
    siteName: NOMBRE_TIENDA,
    description: DESCRIPCION_TIENDA,
    url: "/",
    type: "website",
    locale: "es_MX",
  },
  twitter: {
    card: "summary_large_image",
    title: NOMBRE_TIENDA,
    description: DESCRIPCION_TIENDA,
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
