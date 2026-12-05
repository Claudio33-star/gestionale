-- Archivio del gestionale: una riga per ogni scheda (struttura, unità, prenotazione, impostazione, tabella, stato delle letture).
create table public.docs (
  coll text not null check (char_length(coll) between 1 and 40),
  id text not null check (char_length(id) between 1 and 200),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);

-- Dati riservati al server. Lo schema "riservato" non è esposto a internet: l'app non può leggerlo, nemmeno dopo l'accesso.
create schema riservato;
revoke all on schema riservato from public;
-- Chi può usare il gestionale: l'elenco delle email abilitate.
create table riservato.membri (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  aggiunto timestamptz not null default now()
);
-- Valori che conosce solo il server (per esempio il segreto del timer).
create table riservato.valori (chiave text primary key, valore text not null);
alter table riservato.membri enable row level security;
alter table riservato.valori enable row level security;

-- È abilitata la persona che ha confermato la propria email e la cui email compare nell'elenco.
create function riservato.abilitato(utente uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join riservato.membri m on m.email = lower(u.email)
    where u.id = utente and u.email_confirmed_at is not null
  )
$$;
revoke all on function riservato.abilitato(uuid) from public;

-- Per l'app: "chi ha fatto l'accesso è abilitato?"
create function public.e_membro() returns boolean
language sql stable security definer set search_path = '' as $$
  select riservato.abilitato((select auth.uid()))
$$;
revoke all on function public.e_membro() from public, anon;
grant execute on function public.e_membro() to authenticated, service_role;

-- Per la funzione del server che legge i portali: riconosce il timer dal suo segreto e le persone abilitate.
create function public.timer_valido(segreto text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(char_length(segreto) >= 32, false)
     and exists (select 1 from riservato.valori where chiave = 'timer' and valore = segreto)
$$;
create function public.utente_abilitato(utente uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select riservato.abilitato(utente)
$$;
revoke all on function public.timer_valido(text) from public, anon, authenticated;
revoke all on function public.utente_abilitato(uuid) from public, anon, authenticated;
grant execute on function public.timer_valido(text) to service_role;
grant execute on function public.utente_abilitato(uuid) to service_role;

-- Regole di accesso all'archivio: solo le persone abilitate, e solo dopo l'accesso.
alter table public.docs enable row level security;
revoke all on table public.docs from anon, authenticated;
grant select, insert, update, delete on table public.docs to authenticated;
create policy docs_solo_membri on public.docs for all to authenticated
  using ((select public.e_membro())) with check ((select public.e_membro()));

-- Ogni modifica aggiorna la data della riga.
create function public.tocca_data() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
revoke all on function public.tocca_data() from public, anon, authenticated;
create trigger docs_tocca before update on public.docs for each row execute function public.tocca_data();

-- Aggiornamenti dal vivo tra i dispositivi.
alter publication supabase_realtime add table public.docs;
