import Link from "next/link";
import { ArrowRight } from "@/components/ui/Icons";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { site } from "@/data/site";
import { findAsset } from "@/lib/media";

export default function NotFound() {
  const logoSrc = findAsset(site.assets.logo);
  return (
    <>
    <Header logoSrc={logoSrc} />
    <main id="main">
    <section
      className="container"
      style={{ minHeight: "88svh", display: "grid", alignContent: "center", gap: 28, paddingTop: "var(--header-h)" }}
    >
      <p className="section-num">404</p>
      <h1 className="caps caps-xl">
        Wrong <span className="serif-i metal">SZN.</span>
      </h1>
      <p className="lede">This page doesn&apos;t exist, or it has moved. Let&apos;s get you back to the party.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link href="/" className="btn btn--primary">
          Back home <ArrowRight />
        </Link>
        <Link href="/events" className="btn btn--ghost">
          Explore Events
        </Link>
      </div>
    </section>
    </main>
    <Footer logoSrc={logoSrc} />
    </>
  );
}
