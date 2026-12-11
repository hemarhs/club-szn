"use client";
import { useRef, useState } from "react";
import panel from "@/features/booking/BookingPanel.module.css";
import s from "./Account.module.css";
/** A perforated pass with a full-screen door view and downloadable image. */
export function MemberTicket({
  title,
  holder,
  code,
  tier,
  date,
  admits,
  used,
  qr,
}: {
  title: string;
  holder: string;
  code: string;
  tier: string;
  date: string;
  admits: number;
  used: boolean;
  qr: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [error, setError] = useState("");
  async function save() {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 900;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      const tokens = getComputedStyle(document.documentElement);
      ctx.fillStyle = tokens.getPropertyValue("--paper");
      ctx.fillRect(0, 0, 720, 900);
      ctx.fillStyle = tokens.getPropertyValue("--ink");
      ctx.font = "28px monospace";
      ctx.fillText("CLUB SZN", 40, 60);
      ctx.font = "48px serif";
      ctx.fillText(title, 40, 132, 640);
      ctx.font = "23px monospace";
      [holder, tier + " · Admit " + admits, date].forEach((v, i) => ctx.fillText(v, 40, 200 + i * 44, 640));
      const img = new Image();
      img.src = qr;
      await img.decode();
      ctx.drawImage(img, 140, 340, 440, 440);
      ctx.fillText(code, 40, 835, 640);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = "CLUB-SZN-" + code + ".png";
      a.click();
    } catch {
      setError("The ticket image could not be saved. You can still show your QR at the door.");
    }
  }
  return (
    <article className={panel.panel}>
      <div className={panel.stub}>
        <span>Club SZN</span>
        <span>Admit {admits}</span>
      </div>
      <h3 className={panel.title}>{title}</h3>
      <p>
        {tier} · {holder}
        <br />
        {date}
      </p>
      {used && <p className="chip">Checked in</p>}
      <img src={qr} width={104} height={104} alt="Ticket QR" />
      <code>{code}</code>
      <div className={panel.actions}>
        <button className="btn btn--primary btn--sm" onClick={() => dialog.current?.showModal()}>
          Show at door
        </button>
        <button className="btn btn--ghost btn--sm" onClick={save}>
          Save image
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <dialog className={s.door} ref={dialog} aria-label={"Ticket for " + title}>
        <form method="dialog">
          <button className="btn btn--ghost">Close</button>
        </form>
        <h2>{title}</h2>
        <img src={qr} alt="Scan this ticket at the door" />
        <code>{code}</code>
      </dialog>
    </article>
  );
}
