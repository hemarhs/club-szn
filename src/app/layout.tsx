import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Serif, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { site } from "@/data/site";
import { findAsset } from "@/lib/media";
import { SmoothScroll } from "@/components/fx/SmoothScroll";
import { Cursor } from "@/components/fx/Cursor";
import { Preloader } from "@/components/fx/Preloader";
import "./globals.css";

// Decides before first paint whether the opening sequence plays (once per session).
const introScript = `try{var d=document.documentElement;if(!sessionStorage.getItem("szn-intro")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.classList.add("intro-playing")}}catch(e){}`;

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

const sans = Space_Grotesk({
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const logoSrc = findAsset(site.assets.logo);
  return (
    <html lang="en-IN" className={`${serif.variable} ${sans.variable} ${arch.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header logoSrc={logoSrc} />
        <main id="main">{children}</main>
        <Footer logoSrc={logoSrc} />
        <Preloader />
        <Cursor />
        <SmoothScroll />
      </body>
    </html>
  );
}
