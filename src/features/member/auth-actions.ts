"use server";
import { z } from "zod";
import { memberAuth, memberAuthReady, finishLogin } from "@/server/member-auth";
import { memberNext } from "@/lib/member-auth";
import { rateLimit, requestMeta, siteUrl } from "@/server/request";
import { sha256 } from "@/server/crypto";
import { UserError } from "@/server/errors";

type Reply = { error?: string; sent?: boolean; url?: string };
type Method = "password" | "send" | "verify" | "google" | "resend-signup";

export async function authenticate(
  method: Method,
  mode: "login" | "signup",
  identifier: string,
  secret: string,
  next: string,
): Promise<Reply> {
  if (!memberAuthReady()) return { error: "Member authentication is waiting for configuration." };
  try {
    const client = await memberAuth();
    if (method === "google") {
      const callback = new URL("/auth/callback", siteUrl());
      callback.searchParams.set("next", memberNext(next));
      const { data, error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callback.href },
      });
      return error ? { error: "Google sign-in is unavailable." } : { url: data.url };
    }

    if (!["login", "signup"].includes(mode) || typeof identifier !== "string" || identifier.length > 160)
      return { error: "Enter an email address or mobile number." };
    const value = identifier.trim();
    const email = value.includes("@") ? value.toLowerCase() : "";
    const digits = value.replace(/[\s()-]/g, "");
    const phone = /^[6-9]\d{9}$/.test(digits) ? "+91" + digits : digits;
    if (email ? !z.email().safeParse(email).success : !/^\+[1-9]\d{7,14}$/.test(phone))
      return { error: "Enter a valid email or a mobile number with its country code." };
    const identity = email ? { email } : { phone };
    const { ip } = await requestMeta();
    const sending = method === "send" || method === "resend-signup" || (mode === "signup" && method === "password");
    const bucket = sending ? "send" : "attempt";
    if (!(await rateLimit("member-" + bucket + "-ip:" + sha256(ip), sending ? 20 : 60, 600)).allowed ||
        !(await rateLimit("member-" + bucket + ":" + sha256(email || phone), sending ? 4 : 15, 600)).allowed)
      return { error: "Too many attempts. Try again in ten minutes." };

    if (method === "send" || method === "resend-signup") {
      const { error } = method === "resend-signup"
        ? await client.auth.resend(email ? { type: "signup", email } : { type: "sms", phone })
        : await client.auth.signInWithOtp({ ...identity, options: { shouldCreateUser: mode === "signup" } });
      return error ? { error: "Couldn’t send a code. Check your details and try again." } : { sent: true };
    }
    if (method === "verify") {
      if (typeof secret !== "string" || !/^\d{6}$/.test(secret)) return { error: "Enter the six-digit code." };
      const { data, error } = await client.auth.verifyOtp(email
        ? { type: "email", email, token: secret }
        : { type: "sms", phone, token: secret });
      if (error || !data.user || !data.session) return { error: "That code is invalid or expired." };
      return { url: await finishLogin(data.user, next) };
    }
    if (method !== "password" || typeof secret !== "string" || !secret || secret.length > 256)
      return { error: "Enter a valid password." };
    if (mode === "signup" && secret.length < 8) return { error: "Use at least eight characters for your password." };
    const credentials = { ...identity, password: secret };
    const { data, error } = mode === "signup"
      ? await client.auth.signUp(credentials)
      : await client.auth.signInWithPassword(credentials);
    if (error) return { error: mode === "login" ? "Check your login details and try again." : "Couldn’t create the account. Check your details or try logging in." };
    if (mode === "signup" && !data.session) return { sent: true };
    if (!data.user || !data.session) return { error: "Please verify your account to continue." };
    return { url: await finishLogin(data.user, next) };
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Authentication could not be completed. Please try again." };
  }
}
