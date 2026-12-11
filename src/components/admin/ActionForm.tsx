"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import s from "./admin.module.css";

type Result = { ok: true; data?: unknown; message?: string } | { ok: false; error: string; fields?: Record<string, string> };
export type FormAction = (fd: FormData) => Promise<Result>;

function useSubmit(action: FormAction, opts: { success?: string; redirectTo?: string; onDone?: () => void; reset?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  function submit(form: HTMLFormElement) {
    const fd = new FormData(form);
    setError(null);
    setFields({});
    start(async () => {
      try {
        const res = await action(fd);
        if (res.ok) {
          setToast({ tone: "ok", text: res.message ?? opts.success ?? "Saved." });
          if (opts.reset) form.reset();
          opts.onDone?.();
          const data = res.data as { redirect?: string } | undefined;
          if (data?.redirect) router.push(data.redirect);
          else if (opts.redirectTo) router.push(opts.redirectTo);
          else router.refresh();
        } else {
          setError(res.error);
          setFields(res.fields ?? {});
        }
      } catch {
        setError("Couldn't reach the server. Check your connection and try again.");
      }
    });
  }
  return { pending, error, fields, toast, submit };
}

function Toast({ toast }: { toast: { tone: "ok" | "bad"; text: string } | null }) {
  if (!toast) return null;
  return (
    <div className={s.toast} data-tone={toast.tone} role="status">
      {toast.text}
    </div>
  );
}

/** Inline form bound to a server action, with pending, error and success feedback. */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  pendingLabel = "Saving…",
  success,
  redirectTo,
  reset,
  variant = "primary",
  className,
  sticky,
  submitDisabled = false,
  extraActions,
}: {
  action: FormAction;
  children?: React.ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  success?: string;
  redirectTo?: string;
  reset?: boolean;
  variant?: "primary" | "danger" | "success" | "default";
  className?: string;
  sticky?: boolean;
  submitDisabled?: boolean;
  extraActions?: React.ReactNode;
}) {
  const { pending, error, fields, toast, submit } = useSubmit(action, { success, redirectTo, reset });
  return (
    <form
      className={className ?? s.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!submitDisabled && !pending) submit(e.currentTarget);
      }}
      aria-busy={pending}
    >
      {children}
      {Object.keys(fields).length > 0 && (
        <ul className={s.fieldError} style={{ margin: 0, paddingLeft: 16 }}>
          {Object.entries(fields).map(([k, v]) => (
            <li key={k}>{v}</li>
          ))}
        </ul>
      )}
      {error && Object.keys(fields).length === 0 && (
        <div className={s.notice} data-tone="bad" role="alert">
          {error}
        </div>
      )}
      <div className={s.formActions} data-sticky={sticky}>
        <button type="submit" className={`${s.btn} ${variant !== "default" ? s[variant] : ""}`} disabled={pending || submitDisabled}>
          {pending ? pendingLabel : submitLabel}
        </button>
        {extraActions}
      </div>
      <Toast toast={toast} />
    </form>
  );
}

/** A button that opens a confirmation dialog containing the action's form. */
export function ActionDialog({
  action,
  trigger,
  title,
  description,
  children,
  submitLabel = "Confirm",
  pendingLabel = "Working…",
  success,
  redirectTo,
  variant = "primary",
  triggerVariant,
  small,
  disabled,
}: {
  action: FormAction;
  trigger: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  submitLabel?: string;
  pendingLabel?: string;
  success?: string;
  redirectTo?: string;
  variant?: "primary" | "danger" | "success";
  triggerVariant?: "primary" | "danger" | "success" | "ghost";
  small?: boolean;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { pending, error, fields, toast, submit } = useSubmit(action, {
    success,
    redirectTo,
    onDone: () => ref.current?.close(),
  });
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className={`${s.btn} ${triggerVariant ? s[triggerVariant] : ""} ${small ? s.sm : ""}`}
        onClick={() => ref.current?.showModal()}
      >
        {trigger}
      </button>
      <dialog ref={ref} className={s.dialog} aria-labelledby={undefined}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <div className={s.dialogHead}>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <div className={s.dialogBody}>
            {children}
            {Object.entries(fields).map(([k, v]) => (
              <p key={k} className={s.fieldError}>
                {v}
              </p>
            ))}
            {error && Object.keys(fields).length === 0 && (
              <div className={s.notice} data-tone="bad" role="alert">
                {error}
              </div>
            )}
            <div className={s.formActions} style={{ justifyContent: "flex-end" }}>
              <button type="button" className={`${s.btn} ${s.ghost}`} onClick={() => ref.current?.close()} disabled={pending}>
                Cancel
              </button>
              <button type="submit" className={`${s.btn} ${s[variant]}`} disabled={pending}>
                {pending ? pendingLabel : submitLabel}
              </button>
            </div>
          </div>
        </form>
      </dialog>
      <Toast toast={toast} />
    </>
  );
}
