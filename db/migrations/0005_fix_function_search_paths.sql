-- Keep audit and expiry behavior independent of the caller's search_path.
-- Only expiry needs the application tables. List pg_temp last explicitly so
-- PostgreSQL does not search temporary tables before the intended tables.
alter function public.forbid_audit_change() set search_path = pg_catalog, pg_temp;
alter function public.expire_stale_holds() set search_path = pg_catalog, public, pg_temp;
