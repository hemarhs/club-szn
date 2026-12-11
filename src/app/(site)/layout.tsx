import { getMember } from "@/server/member-auth";
import { getAdmin } from "@/server/auth";
import { isDbConfigured } from "@/server/db";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { site } from "@/data/site";
import { findAsset } from "@/lib/media";
import { SmoothScroll } from "@/components/fx/SmoothScroll";
import { Preloader } from "@/components/fx/Preloader";

/** Public website chrome: header, footer, opening sequence and smooth scroll. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const logoSrc = findAsset(site.assets.logo);
  const [member, staff] = await Promise.all([getMember(), isDbConfigured() ? getAdmin() : null]);
  const account = staff
    ? { label: "Backstage", href: "/admin", initial: (staff.name || staff.email)[0].toUpperCase() }
    : member
      ? { label: "Account", href: "/account", initial: (member.name || member.email || member.phone || "M")[0].toUpperCase() }
      : undefined;
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header logoSrc={logoSrc} account={account} />
      <main id="main">{children}</main>
      <Footer logoSrc={logoSrc} />
      <Preloader />
      <SmoothScroll />
    </>
  );
}
