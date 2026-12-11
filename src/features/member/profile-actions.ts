"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { phoneSchema } from "@/server/bookings";
import { memberAuth, requireMember } from "@/server/member-auth";
export async function saveProfile(_: string, fd: FormData) {
  const member = await requireMember("/account/profile");
  const name = z.string().trim().min(2).max(80).safeParse(fd.get("name"));
  const phone = z.union([z.literal(""), phoneSchema]).safeParse(fd.get("phone"));
  if (!name.success || !phone.success)
    return "Enter a name and a valid Indian mobile number, or leave the phone field empty.";
  await db()`update customers set name=${name.data},phone=${phone.data},updated_at=now() where id=${member.id} and auth_user_id=${member.auth_user_id}`;
  revalidatePath("/account", "layout");
  return "Profile saved.";
}
export async function memberSignOut() {
  const client = await memberAuth();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("Sign-out could not be completed.");
  redirect("/login");
}
