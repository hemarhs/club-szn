import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { LightField } from "@/components/fx/LightField";
import { LocalTime } from "@/components/fx/LocalTime";
import { site } from "@/data/site";
import { findAsset } from "@/lib/media";
import s from "./LoginShell.module.css";

/** A common entrance for members and the team working Backstage. */
export function LoginShell({ staff = false, children }: { staff?: boolean; children: React.ReactNode }) {
  return (
    <main id="main" className={s.shell}>
      <section className={s.hero}>
        <LightField beams={4} intensity={0.5} interactive={false} />
        <Link className={s.brand} href="/" aria-label="Club SZN home">
          <Logo src={findAsset(site.assets.logo)} size={42} />
          <span>
            CLUB <b>SZN</b>
          </span>
        </Link>
        <div className={s.title}>
          <p className="section-num">Club SZN · {staff ? "Team" : "Members"}</p>
          <p className="caps caps-l">
            {staff ? "Back" : "It’s your "}
            <em className="serif-i metal">{staff ? "stage." : "SZN."}</em>
          </p>
        </div>
        <div className={s.rail}>
          <span>Chennai, IN</span>
          <LocalTime />
        </div>
      </section>
      <section className={s.formSide}>
        <div className={s.panel}>{children}</div>
      </section>
    </main>
  );
}
