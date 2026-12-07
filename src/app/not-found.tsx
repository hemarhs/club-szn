import Link from "next/link";
import { ArrowRight } from "@/components/ui/Icons";

export default function NotFound() {
  return (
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
  );
}
