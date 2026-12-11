"use client";
import { useEffect, useRef, useState } from "react";
import { authenticate } from "./auth-actions";
import f from "@/features/contact/ContactForm.module.css";
import s from "@/components/layout/LoginShell.module.css";

export function LoginForm({ ready, next, callbackError }: { ready: boolean; next: string; callbackError: boolean }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [method, setMethod] = useState<"password" | "send">("password");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState(callbackError ? "Google sign-in could not be completed. Please try again." : "");
  const codeInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  useEffect(() => { if (sent && !busy) codeInput.current?.focus(); }, [sent, busy]);

  function resetChallenge() {
    setPassword("");
    setCode("");
    setError("");
    setSent(false);
    setSeconds(0);
  }

  async function submit(action: Parameters<typeof authenticate>[0]) {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await authenticate(action, mode, identifier,
        action === "password" ? password : action === "verify" ? code : "", next);
      if (result.error) setError(result.error);
      else if (result.url) window.location.assign(result.url);
      else if (result.sent) {
        setSent(true);
        setPassword("");
        setCode("");
        setSeconds(60);
      }
    } catch {
      setError("Couldn’t reach the club. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "login" ? "Log in" : "Sign up";
  return (
    <>
      <div className={s.modes} role="group" aria-label="Account access">
        {(["login", "signup"] as const).map((item) => (
          <button key={item} type="button" aria-pressed={mode === item} disabled={busy}
            onClick={() => { if (mode !== item) { setMode(item); resetChallenge(); } }}>
            {item === "login" ? "Log in" : "Sign up"}
          </button>
        ))}
      </div>
      <h1 className="display display-m">{sent ? "Verify your code" : title}</h1>
      {!ready && <p className={f.notice}>Member login and signup will open when the club connects its account service.</p>}
      <form className={s.form} onSubmit={(event) => { event.preventDefault(); void submit(sent ? "verify" : method); }}>
        <fieldset className={s.step} disabled={busy}>
          {sent ? (
            <>
              <p>Enter the six-digit code sent to {identifier}.</p>
              <label className={f.field}>
                <span className={f.label}>One-time code</span>
                <input ref={codeInput} className={f.input} name="code" autoComplete="one-time-code"
                  inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              </label>
            </>
          ) : (
            <>
              <label className={f.field}>
                <span className={f.label}>Email or phone number</span>
                <input className={f.input} name="identifier" autoComplete="username" autoCapitalize="none"
                  spellCheck={false} required maxLength={160} value={identifier}
                  placeholder="Email or +91 mobile number" onChange={(e) => setIdentifier(e.target.value)} />
              </label>
              {method === "password" && (
                <label className={f.field}>
                  <span className={f.label}>Password</span>
                  <input className={f.input} name="password" type="password" required maxLength={256}
                    minLength={mode === "signup" ? 8 : undefined} placeholder={mode === "signup" ? "At least 8 characters" : undefined}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
              )}
            </>
          )}
          {error && <p className={f.error} role="alert">{error}</p>}
          <button className="btn btn--primary" disabled={!ready}>
            {busy ? "Please wait…" : sent ? "Verify code" : method === "send" ? "Send OTP" : title}
          </button>
          {sent ? (
            <>
              <button type="button" className="btn btn--ghost" disabled={!ready || seconds > 0}
                onClick={() => submit(method === "password" ? "resend-signup" : "send")}>
                {seconds ? "Resend in " + seconds + "s" : "Resend code"}
              </button>
              <button type="button" className={s.switchMethod} onClick={resetChallenge}>Change email or number</button>
            </>
          ) : (
            <>
              <button type="button" className={s.switchMethod}
                onClick={() => { setMethod(method === "password" ? "send" : "password"); resetChallenge(); }}>
                {method === "password" ? "Use a one-time code (OTP)" : "Use a password"}
              </button>
              <button type="button" className="btn btn--ghost" disabled={!ready} onClick={() => submit("google")}>
                Continue with Google
              </button>
            </>
          )}
        </fieldset>
      </form>
    </>
  );
}
