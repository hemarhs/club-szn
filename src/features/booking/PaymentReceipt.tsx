import Link from "next/link";
import QRCode from "qrcode";
import { receiptSignature } from "@/server/crypto";
import { siteUrl } from "@/server/request";

export async function PaymentReceipt({ id }: { id: string }) {
  const path = `/receipt/${id}?s=${receiptSignature(id)}`;
  const image = await QRCode.toDataURL(new URL(path, siteUrl()).href, { width: 256, margin: 4 });
  return (
    <details>
      <summary>Payment receipt QR</summary>
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} width={192} height={192} alt="Scan to view the payment receipt" />
      </div>
      <Link href={path} prefetch={false} className="link-arrow">Open payment receipt</Link>
    </details>
  );
}
