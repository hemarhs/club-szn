-- Phone-only members have a verified Auth UUID and may have no email.
alter table customers alter column email drop not null;
alter table customers add constraint customers_have_identity
  check (email is not null or auth_user_id is not null);

-- Checkout collects a receipt address independent of the member's login.
alter table bookings add column receipt_email text;
