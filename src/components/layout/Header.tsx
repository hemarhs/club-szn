"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { navigation, site } from "@/data/site";
import { Logo } from "@/components/ui/Logo";
import { ArrowRight, Instagram, User } from "@/components/ui/Icons";
import { LocalTime } from "@/components/fx/LocalTime";
import { lockScroll } from "@/lib/scrollLock";
import { cx } from "@/lib/format";
import s from "./Header.module.css";

/** Text that rolls up to a duplicate of itself on hover. */
function Roll({ children }: { children: string }) {
  return (
    <span className={s.roll} data-text={children}>
      <span>{children}</span>
    </span>
  );
}

const easeIO = [0.76, 0, 0.24, 1] as const;
const ease = [0.16, 1, 0.3, 1] as const;

type AccountLink = { label: string; href: string; initial?: string };
export function Header({ logoSrc, account = { label: "Admin sign in", href: "/admin/login" } }: { logoSrc: string | null; account?:AccountLink }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1000px)");
    const close = () => setOpen(false);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [open]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 40);
      if (y > 360 && y > lastY.current + 4) setHidden(true);
      else if (y < lastY.current - 4 || y < 360) setHidden(false);
      lastY.current = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    const first = menuRef.current?.querySelector<HTMLElement>("a");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
      if (e.key === "Tab" && menuRef.current) {
        const els = [btnRef.current, ...menuRef.current.querySelectorAll<HTMLElement>("a")].filter(Boolean) as HTMLElement[];
        const i = els.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) {
          e.preventDefault();
          els[els.length - 1].focus();
        } else if (!e.shiftKey && i === els.length - 1) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className={cx(s.header, scrolled && !open && s.scrolled, hidden && !open && s.hidden, open && s.open)}>
        <div className={cx("container", s.inner)}>
          <Link href="/" className={s.brand} aria-label="CLUB SZN home">
            <Logo src={logoSrc} size={40} />
            <span className={s.word}>
              Club <b>SZN</b>
            </span>
          </Link>

          <nav className={s.nav} aria-label="Main">
            <ul>
              {navigation.map((item, i) => {
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link href={item.href} className={cx(s.navLink, active && s.active)} aria-current={active ? "page" : undefined}>
                      <sup>0{i + 1}</sup>
                      <Roll>{item.label}</Roll>
                      {active && <motion.span layoutId="nav-dot" className={s.dot} transition={{ duration: 0.6, ease }} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className={s.right}>
            <Link className={cx(s.ig,s.account)} href={account.href} aria-label={account.label} title={account.label}>{account.initial || <User />}</Link>
            <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className={s.ig} aria-label="CLUB SZN on Instagram">
              <Instagram />
            </a>
            <Link href="/events" className={s.cta}>
              <Roll>Explore events</Roll>
              <ArrowRight />
            </Link>
            <button
              ref={btnRef}
              type="button"
              className={s.menuBtn}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              <span className={s.menuLabel}>{open ? "Close" : "Menu"}</span>
              <span className={s.burger} aria-hidden>
                <span />
                <span />
              </span>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            ref={menuRef}
            className={s.overlay}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ clipPath: "circle(0% at calc(100% - 44px) 36px)" }}
            animate={{ clipPath: "circle(150% at calc(100% - 44px) 36px)" }}
            exit={{ clipPath: "circle(0% at calc(100% - 44px) 36px)" }}
            transition={{ duration: reduce ? 0 : 0.32, ease: easeIO }}
          >
            <div className={s.ovGlow} aria-hidden />
            <div className={s.ovTop}>
              <span>Index</span>
              <LocalTime />
            </div>
            <nav aria-label="Mobile" className={s.mNav}>
              <ul className={s.mList}>
                {[...navigation,account].map((item, i) => {
                  const active = isActive(item.href);
                  return (
                    <li key={item.href} className={s.mItem}>
                      <motion.div
                        initial={{ y: "110%", rotate: 4 }}
                        animate={{ y: 0, rotate: 0 }}
                        exit={{ y: "110%" }}
                        transition={{ duration: reduce ? 0 : 0.35, ease, delay: reduce ? 0 : 0.04 + i * 0.02 }}
                      >
                        <Link
                          href={item.href}
                          className={cx(s.mLink, active && s.mActive)}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setOpen(false)}
                        >
                          <small>0{i + 1}</small>
                          <span>{item.label}</span>
                          {active && <em>Here</em>}
                        </Link>
                      </motion.div>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <motion.div
              className={s.mFoot}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ delay: reduce ? 0 : 0.15, duration: reduce ? 0 : 0.25 }}
            >
              <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer">
                <Instagram /> {site.social.instagram.handle}
              </a>
              <span>
                {site.location.city}, {site.location.country}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
