import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Serif, JetBrains_Mono, Instrument_Sans } from "next/font/google";
import { site } from "@/data/site";
import "./globals.css";

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument",
  display: "swap",
});

const arch = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-arch",
  display: "swap",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-space",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jet",
  display: "swap",
});

// Every HTML document needs a nonce that matches its own response policy.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "CLUB SZN — It's your SZN. | Chennai social community",
    template: "%s | CLUB SZN",
  },
  description: site.description,
  applicationName: site.name,
  keywords: ["CLUB SZN", "SZN", "Chennai events", "Chennai parties", "social community Chennai", "Diwali SZN"],
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_IN",
    title: "CLUB SZN — It's your SZN.",
    description: site.description,
  },
  twitter: {
    card: "summary_large_image",
    title: "CLUB SZN — It's your SZN.",
    description: site.description,
  },
};

export const viewport: Viewport = {
  themeColor: "#08070b",
  colorScheme: "dark",
};

/**
 * Bare document shell shared by the public site (app/(site)) and the admin
 * dashboard (app/admin). Each has its own layout with its own chrome.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${serif.variable} ${sans.variable} ${arch.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
