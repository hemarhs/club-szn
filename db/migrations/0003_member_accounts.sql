-- A verified Supabase identity owns one customer history. Existing guest
-- customers are linked on their first verified login to the same mailbox.
alter table customers add column auth_user_id uuid unique;
-- Staff access via OTP/OAuth requires an explicit operator-managed link.
alter table admin_users add column auth_user_id uuid unique;
