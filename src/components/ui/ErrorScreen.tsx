"use client";

import { useEffect } from "react";

/** Shown when a page fails on the server (for example the database didn't answer in time). */
export function ErrorScreen({ error, reset, home }: { error: Error & { digest?: string }; reset: () => void; home: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div
      role="alert"
      style={{
        minHeight: "80svh",
        display: "grid",
        placeItems: "center",
        padding: "calc(var(--header-h, 72px) + 24px) 24px 48px",
        background: "#08070b",
        color: "#f1eee9",
        fontFamily: "var(--font-sans, system-ui, sans-serif)",
      }}
    >
      <div style={{ maxWidth: 460, display: "grid", gap: 16 }}>
        <p style={{ fontFamily: "var(--font-mono, monospace)", fontSize: 11, letterSpacing: ".16em", textTransform: "uppercase", color: "#a98bff", margin: 0 }}>
          Something went wrong
        </p>
        <h1 style={{ fontSize: 28, lineHeight: 1.15, margin: 0, fontWeight: 600 }}>This page couldn&rsquo;t load right now.</h1>
        <p style={{ margin: 0, color: "rgba(241,238,233,.7)", lineHeight: 1.55 }}>
          The server took too long or hit an error. Please try again in a moment.
          {error.digest ? <span style={{ display: "block", marginTop: 8, fontSize: 12, opacity: 0.6 }}>Reference: {error.digest}</span> : null}
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button
            onClick={reset}
            style={{ padding: "12px 20px", borderRadius: 999, border: 0, background: "#f1eee9", color: "#08070b", fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
          <a href={home} style={{ padding: "12px 20px", borderRadius: 999, border: "1px solid rgba(255,255,255,.2)", color: "#f1eee9", textDecoration: "none" }}>
            Go to start
          </a>
        </div>
      </div>
    </div>
  );
}
