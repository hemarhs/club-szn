import "server-only";
import QRCode from "qrcode";

export async function paymentRequest(upiId: string, merchant: string, paymentId: string, code: string, amountPaise: number) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: merchant,
    tr: paymentId.replaceAll("-", ""),
    tn: code,
    am: (amountPaise / 100).toFixed(2),
    cu: "INR",
  });
  const href = "upi://pay?" + params.toString().replaceAll("+", "%20");
  return { href, image: await QRCode.toDataURL(href, { width: 320, margin: 4 }) };
}
