import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { requireMember } from "@/server/member-auth";
import { findAsset } from "@/lib/media";
import { site } from "@/data/site";
import { AccountTabs } from "@/features/member/AccountTabs";
import s from "@/features/member/Account.module.css";
export const metadata = { title: "Your account", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
/** Members keep the club's public navigation around their own records. */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember(),
    logo = findAsset(site.assets.logo);
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header
        logoSrc={logo}
        account={{
          label: "Account",
          href: "/account",
          initial: (member.name || member.email || member.phone || "M")[0].toUpperCase(),
        }}
      />
      <main id="main" className={"container " + s.page}>
        <p className="section-num">Club SZN · Members</p>
        <h1 className="caps caps-m">
          Your <em className="serif-i">account.</em>
        </h1>
        <AccountTabs />
        {children}
      </main>
      <Footer logoSrc={logo} />
    </>
  );
}
