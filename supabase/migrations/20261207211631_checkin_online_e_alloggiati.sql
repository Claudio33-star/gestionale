-- Check-in online degli ospiti e invio automatico delle schedine ad Alloggiati Web.
-- Questa modifica aggiunge soltanto: non toglie e non cambia niente di quello che c'era.

-- 1. Il link del check-in di una prenotazione contiene un codice segreto, scritto nella scheda (checkin.codice).
--    La funzione del server cerca la prenotazione per codice: l'indice rende la ricerca immediata.
create index docs_checkin_codice on public.docs ((data -> 'checkin' ->> 'codice'))
  where coll = 'prenotazioni' and (data -> 'checkin' ->> 'codice') is not null;

-- 2. Credenziali di Alloggiati Web (utente, password e chiave del servizio web), una per struttura.
--    Stanno nel deposito cifrato del database (Vault). Chi usa il gestionale le può scrivere, togliere e sapere se ci sono:
--    non le può rileggere. Le legge solo la funzione del server che parla con il portale della Polizia.
--    Come per il controllo dell'accesso, la parte con i permessi elevati vive nello schema riservato, che non è raggiungibile
--    da internet, e ogni funzione controlla da sé chi la sta chiamando.
create function riservato.alloggiati_salva(struttura text, utente text, password text, wskey text, tipo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  nome text := 'alloggiati-' || struttura;
  valore text;
  esistente uuid;
begin
  if not riservato.abilitato((select auth.uid())) then raise exception 'non autorizzato'; end if;
  if struttura is null or struttura !~ '^[A-Za-z0-9_-]{1,80}$' then raise exception 'struttura non valida'; end if;
  utente := btrim(coalesce(utente, '')); password := coalesce(password, ''); wskey := btrim(coalesce(wskey, ''));
  if char_length(utente) not between 1 and 60 or char_length(password) not between 1 and 200 or char_length(wskey) not between 1 and 400 then
    raise exception 'dati mancanti';
  end if;
  valore := jsonb_build_object('utente', utente, 'password', password, 'wskey', wskey,
    'tipo', case when tipo = 'appartamenti' then 'appartamenti' else 'struttura' end, 'salvato', now())::text;
  select s.id into esistente from vault.secrets s where s.name = nome;
  if esistente is null then
    perform vault.create_secret(valore, nome, 'Credenziali di Alloggiati Web');
  else
    perform vault.update_secret(esistente, valore, nome, 'Credenziali di Alloggiati Web');
  end if;
  return true;
end $$;

-- Togliere il collegamento: le credenziali vengono sostituite da un contenuto vuoto.
create function riservato.alloggiati_togli(struttura text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  esistente uuid;
begin
  if not riservato.abilitato((select auth.uid())) then raise exception 'non autorizzato'; end if;
  select s.id into esistente from vault.secrets s where s.name = 'alloggiati-' || struttura;
  if esistente is not null then
    perform vault.update_secret(esistente, '{}', 'alloggiati-' || struttura, 'Credenziali di Alloggiati Web (tolte)');
  end if;
  return true;
end $$;

-- Per l'app: quali strutture sono collegate, con quale utente e da quando. Mai la password né la chiave.
create function riservato.alloggiati_stato() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not riservato.abilitato((select auth.uid())) then return null; end if;
  return coalesce((
    select jsonb_object_agg(substr(s.name, 12), jsonb_build_object(
      'utente', s.decrypted_secret::jsonb ->> 'utente', 'tipo', s.decrypted_secret::jsonb ->> 'tipo', 'salvato', s.decrypted_secret::jsonb ->> 'salvato'))
    from vault.decrypted_secrets s
    where s.name like 'alloggiati-%' and coalesce(s.decrypted_secret::jsonb ->> 'utente', '') <> ''), '{}'::jsonb);
end $$;

-- Per la funzione del server che invia le schedine: le credenziali di una struttura.
-- Risponde solo al server: a chiunque altro, anche a una persona abilitata, non restituisce niente.
create function riservato.alloggiati_credenziali(struttura text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.jwt() ->> 'role') is distinct from 'service_role' then return null; end if;
  return (select s.decrypted_secret::jsonb from vault.decrypted_secrets s where s.name = 'alloggiati-' || struttura);
end $$;

grant execute on function riservato.alloggiati_salva(text, text, text, text, text) to authenticated;
grant execute on function riservato.alloggiati_togli(text) to authenticated;
grant execute on function riservato.alloggiati_stato() to authenticated;
grant usage on schema riservato to service_role;
grant execute on function riservato.alloggiati_credenziali(text) to service_role;

-- Quello che si può chiamare da fuori resta in "public", senza permessi elevati: si limita a girare la richiesta.
create function public.alloggiati_salva(struttura text, utente text, password text, wskey text, tipo text default 'struttura') returns boolean
language sql security invoker set search_path = '' as $$
  select riservato.alloggiati_salva(struttura, utente, password, wskey, tipo)
$$;
create function public.alloggiati_togli(struttura text) returns boolean
language sql security invoker set search_path = '' as $$
  select riservato.alloggiati_togli(struttura)
$$;
create function public.alloggiati_stato() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select riservato.alloggiati_stato()
$$;
create function public.alloggiati_credenziali(struttura text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select riservato.alloggiati_credenziali(struttura)
$$;

-- Collaudo: prova tutto con valori finti, come farebbero una persona abilitata, il server e un estraneo.
-- Gira dentro un passo che alla fine viene sempre annullato, quindi non lascia traccia.
-- Se qualcosa non torna l'errore esce, e l'intera modifica non viene applicata.
do $collaudo$
declare
  membro uuid;
  s jsonb;
  c jsonb;
begin
  select u.id into membro from auth.users u join riservato.membri m on m.email = lower(u.email)
    where u.email_confirmed_at is not null order by u.created_at limit 1;
  if membro is null then raise notice 'collaudo saltato: non c''è ancora nessuna persona abilitata'; return; end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', membro, 'role', 'authenticated')::text, true);
    perform riservato.alloggiati_salva('collaudo', ' UTENTE-DI-PROVA ', 'password-di-prova', 'chiave-di-prova', 'struttura');
    perform riservato.alloggiati_salva('collaudo', 'UTENTE-DI-PROVA-2', 'password-di-prova-2', ' chiave-di-prova-2 ', 'appartamenti');
    s := riservato.alloggiati_stato();
    if s -> 'collaudo' ->> 'utente' is distinct from 'UTENTE-DI-PROVA-2' or s -> 'collaudo' ->> 'tipo' is distinct from 'appartamenti'
       or (s -> 'collaudo')::text like '%password%' or (s -> 'collaudo')::text like '%chiave%' then
      raise exception 'collaudo: stato inatteso';
    end if;
    if (select count(*) from vault.secrets v where v.name = 'alloggiati-collaudo') <> 1 then raise exception 'collaudo: il secondo salvataggio ha creato un doppione'; end if;
    if riservato.alloggiati_credenziali('collaudo') is not null then raise exception 'collaudo: una persona abilitata riesce a rileggere le credenziali'; end if;
    -- Il server le rilegge.
    perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    c := riservato.alloggiati_credenziali('collaudo');
    if c ->> 'utente' is distinct from 'UTENTE-DI-PROVA-2' or c ->> 'password' is distinct from 'password-di-prova-2' or c ->> 'wskey' is distinct from 'chiave-di-prova-2' then
      raise exception 'collaudo: il server non rilegge le credenziali salvate';
    end if;
    -- Tolte le credenziali, la struttura non risulta più collegata e il server non trova più niente da usare.
    perform set_config('request.jwt.claims', json_build_object('sub', membro, 'role', 'authenticated')::text, true);
    perform riservato.alloggiati_togli('collaudo');
    if riservato.alloggiati_stato() ? 'collaudo' then raise exception 'collaudo: le credenziali non sono state tolte'; end if;
    perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    if coalesce(riservato.alloggiati_credenziali('collaudo') ->> 'password', '') <> '' then raise exception 'collaudo: dopo averle tolte la password è ancora lì'; end if;
    -- Una persona che ha fatto l'accesso ma non è abilitata resta fuori.
    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    if riservato.alloggiati_stato() is not null then raise exception 'collaudo: una persona non abilitata vede lo stato'; end if;
    begin
      perform riservato.alloggiati_salva('collaudo', 'u', 'p', 'k', 'struttura');
      raise exception 'collaudo: una persona non abilitata ha potuto salvare';
    exception when others then
      if sqlerrm <> 'non autorizzato' then raise; end if;
    end;
    raise exception 'collaudo superato';
  exception when others then
    if sqlerrm <> 'collaudo superato' then raise; end if;
  end;
end $collaudo$;
