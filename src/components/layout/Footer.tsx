import Link from "next/link";
import { navigation, site } from "@/data/site";
import { Logo } from "@/components/ui/Logo";
import { ArrowUpRight, Instagram } from "@/components/ui/Icons";
import { FitText } from "@/components/fx/FitText";
import { LocalTime } from "@/components/fx/LocalTime";
import s from "./Footer.module.css";

export function Footer({ logoSrc }: { logoSrc: string | null }) {
  const year = new Date().getFullYear();
  const { email, phone } = site.contact;

  return (
    <footer className={s.footer}>
      <div className={s.glow} aria-hidden />
      <div className="container">
        <div className={s.top}>
          <div className={s.brand}>
            <Logo src={logoSrc} size={56} />
            <p className={s.line}>
              It&apos;s social <em>szn.</em>
            </p>
            <p className={s.desc}>{site.description}</p>
          </div>

          <nav className={s.col} aria-label="Footer">
            <p className={s.colTitle}>Index</p>
            <ul>
              {navigation.map((n, i) => (
                <li key={n.href}>
                  <Link href={n.href}>
                    <sup>0{i + 1}</sup>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className={s.col}>
            <p className={s.colTitle}>Follow</p>
            <ul>
              <li>
                <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className={s.ig}>
                  <Instagram /> {site.social.instagram.handle} <ArrowUpRight />
                </a>
              </li>
            </ul>
            <p className={s.colTitle} style={{ marginTop: 32 }}>
              Contact
            </p>
            <ul>
              {email && (
                <li>
                  <a href={`mailto:${email}`}>{email}</a>
                </li>
              )}
              {phone && (
                <li>
                  <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>
                </li>
              )}
              {!email && !phone && <li className={s.ph}>Contact details coming soon. Message us on Instagram.</li>}
              <li>
                <Link href="/contact">Contact page</Link>
              </li>
            </ul>
          </div>

          <div className={s.col}>
            <p className={s.colTitle}>Based in</p>
            <p className={s.city}>
              {site.location.city}, {site.location.country}
            </p>
            <p className={s.time}>
              Local time <LocalTime />
            </p>
          </div>
        </div>
      </div>

      <div className={s.wordmark} aria-hidden>
        <FitText fallback="27vw">CLUB SZN</FitText>
      </div>

      <div className="container">
        <div className={s.bottom}>
          <span>
            © {year} {site.name}. All rights reserved.
          </span>
          <span>Made in Chennai</span>
          <a href="#main" className={s.top2}>
            Back to top ↑
          </a>
        </div>
      </div>
    </footer>
  );
}
