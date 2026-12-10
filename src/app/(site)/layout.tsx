import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { site } from "@/data/site";
import { findAsset } from "@/lib/media";
import { SmoothScroll } from "@/components/fx/SmoothScroll";
import { Preloader } from "@/components/fx/Preloader";

// Decides before first paint whether the opening sequence plays (once per session).
const introScript = `try{var d=document.documentElement;if(!sessionStorage.getItem("szn-intro")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.classList.add("intro-playing")}}catch(e){}`;

/** Public website chrome: header, footer, opening sequence and smooth scroll. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const logoSrc = findAsset(site.assets.logo);
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: introScript }} />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header logoSrc={logoSrc} />
      <main id="main">{children}</main>
      <Footer logoSrc={logoSrc} />
      <Preloader />
      <SmoothScroll />
    </>
  );
}
