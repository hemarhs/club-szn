"use client";

import { useState } from "react";
import s from "./admin.module.css";

export function CopyText({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <input className={s.input} readOnly value={value} onFocus={(e) => e.currentTarget.select()} style={{ fontSize: 12 }} />
      <button
        type="button"
        className={`${s.btn} ${s.sm}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          } catch {
            /* select the field and copy manually */
          }
        }}
      >
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
