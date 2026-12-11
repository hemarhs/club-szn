import { requireMember } from "@/server/member-auth";
import { ProfileForm } from "@/features/member/ProfileForm";
export default async function Profile() {
  const member = await requireMember("/account/profile");
  return <ProfileForm name={member.name} phone={member.phone} email={member.email} />;
}
