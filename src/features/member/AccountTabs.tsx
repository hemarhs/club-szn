"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import s from "@/components/ui/SectionNav.module.css";
/** Route-linked account tabs share the public section indicator. */
export function AccountTabs() {
  const path = usePathname(),
    reduce = useReducedMotion();
  return (
    <nav aria-label="Member account" style={{ display: "flex", minWidth: 0 }}>
      <div className={s.pill}>
        {["Tickets", "Bookings", "Profile"].map((name) => {
          const href = "/account/" + name.toLowerCase(),
            active = path === href || (path === "/account" && name === "Tickets");
          return (
            <Link
              href={href}
              key={href}
              aria-current={active ? "page" : undefined}
              className={active ? s.on : undefined}
            >
              {active && (
                <motion.span
                  layoutId="account-tab"
                  className={s.ind}
                  transition={{ duration: reduce ? 0 : 0.35 }}
                />
              )}
              <span className={s.lbl}>{name}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
