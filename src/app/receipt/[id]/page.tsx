import { notFound } from "next/navigation";
import { z } from "zod";
import { receiptSignature, safeEqual } from "@/server/crypto";
import { db } from "@/server/db";
import { dateTime, inr } from "@/lib/money";
import { PAYMENT_STATUS } from "@/lib/status";
import s from "@/features/booking/Checkout.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment receipt", referrer: "no-referrer" as const, robots: { index: false, follow: false } };

export default async function ReceiptPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  const [{ id }, { s: signature }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success || typeof signature !== "string" || !safeEqual(receiptSignature(id), signature)) notFound();
  const [payment] = await db()<{ amount_paise: number; status: "verified" | "refund_pending" | "refunded"; verified_at: Date }[]>`
    select amount_paise, status, verified_at from payments
    where id = ${id} and verified_at is not null and status in ('verified', 'refund_pending', 'refunded')`;
  if (!payment) notFound();
  return (
    <main className={`container ${s.page}`}>
      <h1>CLUB SZN payment receipt</h1>
      <dl className={s.kv}>
        <div><dt>Payment ID</dt><dd>{id}</dd></div>
        <div><dt>Amount paid</dt><dd>{inr(payment.amount_paise)}</dd></div>
        <div><dt>Status</dt><dd>{PAYMENT_STATUS[payment.status]}</dd></div>
        <div><dt>Verified</dt><dd>{dateTime(payment.verified_at)} IST</dd></div>
      </dl>
    </main>
  );
}
