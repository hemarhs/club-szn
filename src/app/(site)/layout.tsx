import { getAdmin } from "@/server/auth";
import { isDbConfigured } from "@/server/db";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { siteLogo } from "@/server/siteImages";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [logoSrc, staff] = await Promise.all([siteLogo(), isDbConfigured() ? getAdmin() : null]);
  const account = staff
    ? { label: "Backstage", href: "/admin", initial: (staff.name || staff.email)[0].toUpperCase() }
    : undefined;
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header logoSrc={logoSrc} account={account} />
      <main id="main">{children}</main>
      <Footer logoSrc={logoSrc} />
    </>
  );
}
