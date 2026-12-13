import Image from "next/image";
import s from "./Logo.module.css";

/**
 * Brand mark. The server resolves the uploaded brand logo or bundled file.
 * Until then it renders a simple typographic stand-in — it does not
 * attempt to recreate or alter the real logo.
 */
export function Logo({ src, size = 44 }: { src: string | null; size?: number }) {
  return (
    <span className={s.logo} style={{ ["--size" as string]: `${size}px` }}>
      {src ? (
        <Image src={src} alt="CLUB SZN logo" width={size * 2} height={size * 2} className={s.img} priority />
      ) : (
        <span className={s.mark} aria-label="SZN. (logo placeholder)">
          SZN.
        </span>
      )}
    </span>
  );
}
