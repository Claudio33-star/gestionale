-- Quello che un progetto Supabase ha già e che le migrazioni del gestionale danno per scontato: i tre ruoli, lo schema "auth"
-- con gli utenti, il deposito cifrato (Vault), il timer (pg_cron) e le chiamate verso internet (pg_net).
-- Serve solo a test/migrazioni.sh, che prova le migrazioni su un database locale e vuoto: qui non c'è niente di vero.
-- Nomi, colonne e parametri ricalcano quelli di Supabase a dicembre 2026; il deposito finto non cifra.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth; create schema extensions; create schema vault; create schema net; create schema cron;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz, created_at timestamptz not null default now());
-- Chi sta chiamando: Supabase lo mette in "request.jwt.claims" a ogni richiesta.
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''), nullif(current_setting('request.jwt.claims', true), ''))::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

create publication supabase_realtime;
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ select 1::bigint $$;
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
language sql as $$ select 1::bigint $$;

create table vault.secrets (id uuid primary key default gen_random_uuid(), name text, description text not null default '', secret text not null, key_id uuid, nonce bytea,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index secrets_name_idx on vault.secrets (name) where name is not null;
create view vault.decrypted_secrets as select id, name, description, secret, secret as decrypted_secret, key_id, nonce, created_at, updated_at from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '', new_key_id uuid default null) returns uuid
language plpgsql as $$
declare nuovo uuid;
begin
  insert into vault.secrets (secret, name, description) values (new_secret, new_name, new_description) returning id into nuovo;
  return nuovo;
end $$;
create function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null, new_key_id uuid default null) returns void
language plpgsql as $$
begin
  update vault.secrets s set secret = coalesce(new_secret, s.secret), name = coalesce(new_name, s.name), description = coalesce(new_description, s.description), updated_at = now()
  where s.id = secret_id;
end $$;
