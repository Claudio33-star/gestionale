-- Email per gli ordini: la chiave del servizio (Resend) con cui il gestionale manda da solo l'ordine della biancheria alla lavanderia.
-- Questa modifica aggiunge soltanto: non toglie e non cambia niente di quello che c'era.
--
-- La chiave è una sola per tutto il gestionale e sta nel deposito cifrato del database (Vault), come quella dell'assistente per gli ospiti.
-- Chi usa il gestionale la può scrivere, togliere e sapere se c'è: non la può rileggere. La legge solo la funzione del server "posta".
-- La parte con i permessi elevati vive nello schema riservato, che non è raggiungibile da internet, e ogni funzione controlla da sé chi la chiama.
-- L'indirizzo da cui partono le email e quello a cui arrivano le risposte stanno nella tabella che c'è già (scheda impostazioni/posta).
create function riservato.posta_salva(chiave text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  valore text;
  esistente uuid;
begin
  if not riservato.abilitato((select auth.uid())) then raise exception 'non autorizzato'; end if;
  chiave := btrim(coalesce(chiave, ''));
  -- Solo caratteri stampabili, senza spazi: uno spazio invisibile incollato con la chiave la renderebbe inutilizzabile senza che si veda.
  if char_length(chiave) not between 20 and 400 or chiave !~ '^[!-~]+$' then raise exception 'chiave non valida'; end if;
  valore := jsonb_build_object('chiave', chiave, 'salvato', now())::text;
  select s.id into esistente from vault.secrets s where s.name = 'posta';
  if esistente is null then
    perform vault.create_secret(valore, 'posta', 'Chiave del servizio che manda le email degli ordini');
  else
    perform vault.update_secret(esistente, valore, 'posta', 'Chiave del servizio che manda le email degli ordini');
  end if;
  return true;
end $$;

-- Togliere la chiave: viene sostituita da un contenuto vuoto, e da lì nessuna email parte più.
create function riservato.posta_togli() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  esistente uuid;
begin
  if not riservato.abilitato((select auth.uid())) then raise exception 'non autorizzato'; end if;
  select s.id into esistente from vault.secrets s where s.name = 'posta';
  if esistente is not null then
    perform vault.update_secret(esistente, '{}', 'posta', 'Chiave del servizio che manda le email degli ordini (tolta)');
  end if;
  return true;
end $$;

-- Per l'app: la chiave c'è, e da quando. Mai la chiave.
create function riservato.posta_stato() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s jsonb;
begin
  if not riservato.abilitato((select auth.uid())) then return null; end if;
  select v.decrypted_secret::jsonb into s from vault.decrypted_secrets v where v.name = 'posta';
  if coalesce(s ->> 'chiave', '') = '' then return jsonb_build_object('collegato', false); end if;
  return jsonb_build_object('collegato', true, 'salvato', s ->> 'salvato');
end $$;

-- Per la funzione del server che manda le email: la chiave.
-- Risponde solo al server: a chiunque altro, anche a una persona abilitata, non restituisce niente.
create function riservato.posta_chiave() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.jwt() ->> 'role') is distinct from 'service_role' then return null; end if;
  return (select v.decrypted_secret::jsonb ->> 'chiave' from vault.decrypted_secrets v where v.name = 'posta');
end $$;

grant execute on function riservato.posta_salva(text) to authenticated;
grant execute on function riservato.posta_togli() to authenticated;
grant execute on function riservato.posta_stato() to authenticated;
grant execute on function riservato.posta_chiave() to service_role;

-- Quello che si può chiamare da fuori resta in "public", senza permessi elevati: si limita a girare la richiesta.
create function public.posta_salva(chiave text) returns boolean
language sql security invoker set search_path = '' as $$
  select riservato.posta_salva(chiave)
$$;
create function public.posta_togli() returns boolean
language sql security invoker set search_path = '' as $$
  select riservato.posta_togli()
$$;
create function public.posta_stato() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select riservato.posta_stato()
$$;
-- La chiave esce solo se a chiederla è davvero il server. La funzione riservata guarda il ruolo scritto nel gettone della richiesta;
-- qui si guarda anche il ruolo con cui la richiesta è entrata nel database, che nessuno può darsi da solo. Serve perché lo schema
-- riservato non basta a tenere fuori gli altri: da PostgreSQL 18 il permesso sullo schema viene controllato solo la prima volta
-- che una connessione usa questa funzione, e le connessioni sono condivise tra tutte le richieste.
create function public.posta_chiave() returns text
language sql stable security invoker set search_path = '' as $$
  select case when current_user = 'service_role' then riservato.posta_chiave() end
$$;

-- Collaudo: prova tutto con una chiave finta, come farebbero una persona abilitata, il server e un estraneo.
-- Gira dentro un passo che alla fine viene sempre annullato, quindi non lascia traccia.
-- Se qualcosa non torna l'errore esce, e l'intera modifica non viene applicata.
do $collaudo$
declare
  membro uuid;
  s jsonb;
begin
  select u.id into membro from auth.users u join riservato.membri m on m.email = lower(u.email)
    where u.email_confirmed_at is not null order by u.created_at limit 1;
  if membro is null then raise notice 'collaudo saltato: non c''è ancora nessuna persona abilitata'; return; end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', membro, 'role', 'authenticated')::text, true);
    if (riservato.posta_stato() ->> 'collegato')::boolean is distinct from false then raise exception 'collaudo: risulta una chiave che nessuno ha scritto'; end if;
    perform riservato.posta_salva('  chiave-finta-di-collaudo-0001  ');
    perform riservato.posta_salva('chiave-finta-di-collaudo-0002');
    s := riservato.posta_stato();
    if (s ->> 'collegato')::boolean is distinct from true or s ->> 'salvato' is null or s::text like '%collaudo%' then raise exception 'collaudo: stato inatteso'; end if;
    if (select count(*) from vault.secrets v where v.name = 'posta') <> 1 then raise exception 'collaudo: il secondo salvataggio ha creato un doppione'; end if;
    if riservato.posta_chiave() is not null then raise exception 'collaudo: una persona abilitata riesce a rileggere la chiave'; end if;
    begin
      perform riservato.posta_salva('corta');
      raise exception 'collaudo: è stata accettata una chiave troppo corta';
    exception when others then
      if sqlerrm <> 'chiave non valida' then raise; end if;
    end;
    begin
      perform riservato.posta_salva('chiave finta con gli spazi in mezzo');
      raise exception 'collaudo: è stata accettata una chiave con gli spazi';
    exception when others then
      if sqlerrm <> 'chiave non valida' then raise; end if;
    end;
    begin
      perform riservato.posta_salva('chiave-finta-di-collaudo-0004' || chr(8203));
      raise exception 'collaudo: è stata accettata una chiave con uno spazio invisibile';
    exception when others then
      if sqlerrm <> 'chiave non valida' then raise; end if;
    end;
    -- Il server la rilegge.
    perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    if riservato.posta_chiave() is distinct from 'chiave-finta-di-collaudo-0002' then raise exception 'collaudo: il server non rilegge la chiave salvata'; end if;
    -- La funzione pubblica non si fida del solo gettone: chi sta applicando questa modifica non è entrato nel database come server.
    if public.posta_chiave() is not null then raise exception 'collaudo: la funzione pubblica dà la chiave a chi non è entrato come server'; end if;
    -- Tolta la chiave, non risulta più collegata e il server non trova più niente da usare.
    perform set_config('request.jwt.claims', json_build_object('sub', membro, 'role', 'authenticated')::text, true);
    perform riservato.posta_togli();
    if (riservato.posta_stato() ->> 'collegato')::boolean is distinct from false then raise exception 'collaudo: la chiave non è stata tolta'; end if;
    perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    if coalesce(riservato.posta_chiave(), '') <> '' then raise exception 'collaudo: dopo averla tolta la chiave è ancora lì'; end if;
    -- Una persona che ha fatto l'accesso ma non è abilitata resta fuori.
    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    if riservato.posta_stato() is not null then raise exception 'collaudo: una persona non abilitata vede lo stato'; end if;
    begin
      perform riservato.posta_salva('chiave-finta-di-collaudo-0003');
      raise exception 'collaudo: una persona non abilitata ha potuto salvare';
    exception when others then
      if sqlerrm <> 'non autorizzato' then raise; end if;
    end;
    begin
      perform riservato.posta_togli();
      raise exception 'collaudo: una persona non abilitata ha potuto togliere la chiave';
    exception when others then
      if sqlerrm <> 'non autorizzato' then raise; end if;
    end;
    raise exception 'collaudo superato';
  exception when others then
    if sqlerrm <> 'collaudo superato' then raise; end if;
  end;
end $collaudo$;
