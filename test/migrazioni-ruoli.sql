-- Chi può fare che cosa con le funzioni che custodiscono un segreto (la chiave dell'assistente, le credenziali di Alloggiati Web),
-- chiamate come le chiamano l'app e il server: attraverso le funzioni di "public", con il ruolo e il gettone che mette Supabase.
-- I collaudi dentro le migrazioni provano le funzioni dello schema riservato; qui si prova la strada intera, ruolo per ruolo.
-- Tutto gira in una transazione che alla fine viene annullata. Stampa una riga per controllo: "ok" oppure "NO". Valori di fantasia.
\pset tuples_only on
\pset format unaligned
begin;
create temp table esiti (n serial, bene boolean, testo text) on commit drop;

-- Fa una domanda con il ruolo e il gettone dati, e restituisce la risposta come testo: "(niente)" se non torna niente, "ERRORE: ..." se viene rifiutata.
create function pg_temp.come(ruolo text, gettone jsonb, domanda text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claims', gettone::text, true);
  execute format('set local role %I', ruolo);
  begin execute domanda into r; exception when others then r := 'ERRORE: ' || sqlerrm; end;
  reset role;
  return coalesce(r, '(niente)');
end $$;
create function pg_temp.atteso(testo text, ottenuto text, atteso text) returns void language sql as $$
  insert into esiti (bene, testo) values (ottenuto is not distinct from atteso, testo || case when ottenuto is not distinct from atteso then '' else ' -> ' || coalesce(ottenuto, 'null') end) $$;

do $controlli$
declare
  membro jsonb := (select jsonb_build_object('sub', u.id, 'role', 'authenticated') from auth.users u where u.email = 'titolare@example.com');
  altro jsonb := jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated');
  server jsonb := '{"role":"service_role"}';
  nessuno jsonb := '{"role":"anon"}';
  chiuso text := 'ERRORE: permission denied for schema riservato';
  q text;
begin
  if membro is null then raise exception 'nel database di prova manca la persona abilitata'; end if;

  -- ----- La chiave dell'assistente per gli ospiti -----
  perform pg_temp.atteso('assistente: all''inizio non risulta nessuna chiave', pg_temp.come('authenticated', membro, 'select public.assistente_stato()::text'), '{"collegato": false}');
  perform pg_temp.atteso('assistente: una persona abilitata salva la chiave', pg_temp.come('authenticated', membro, $$select public.assistente_salva('chiave-finta-di-prova-0000000001')::text$$), 'true');
  perform pg_temp.atteso('assistente: lo stato dice che c''è, e da quando', pg_temp.come('authenticated', membro, $$select (public.assistente_stato() - 'salvato')::text || ' ' || (public.assistente_stato() ? 'salvato')::text$$), '{"collegato": true} true');
  perform pg_temp.atteso('assistente: nello stato la chiave non c''è', pg_temp.come('authenticated', membro, $$select (public.assistente_stato()::text like '%finta%')::text$$), 'false');
  perform pg_temp.atteso('assistente: chi l''ha scritta non la può rileggere', pg_temp.come('authenticated', membro, 'select public.assistente_chiave()'), '(niente)');
  perform pg_temp.atteso('assistente: nemmeno chiamando la funzione riservata', pg_temp.come('authenticated', membro, 'select riservato.assistente_chiave()'), '(niente)');
  perform pg_temp.atteso('assistente: il server la legge', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), 'chiave-finta-di-prova-0000000001');
  perform pg_temp.atteso('assistente: una persona non abilitata non vede lo stato', pg_temp.come('authenticated', altro, 'select public.assistente_stato()::text'), '(niente)');
  perform pg_temp.atteso('assistente: una persona non abilitata non legge la chiave', pg_temp.come('authenticated', altro, 'select public.assistente_chiave()'), '(niente)');
  perform pg_temp.atteso('assistente: una persona non abilitata non salva', pg_temp.come('authenticated', altro, $$select public.assistente_salva('chiave-finta-di-prova-0000000002')::text$$), 'ERRORE: non autorizzato');
  perform pg_temp.atteso('assistente: una persona non abilitata non toglie', pg_temp.come('authenticated', altro, 'select public.assistente_togli()::text'), 'ERRORE: non autorizzato');
  foreach q in array array['select public.assistente_stato()::text', 'select public.assistente_chiave()', $$select public.assistente_salva('chiave-finta-di-prova-0000000003')::text$$, 'select public.assistente_togli()::text'] loop
    perform pg_temp.atteso('assistente: senza accesso non si entra (' || substring(q from 'assistente_[a-z]+') || ')', pg_temp.come('anon', nessuno, q), chiuso);
  end loop;
  perform pg_temp.atteso('assistente: senza accesso non si entra nemmeno dichiarandosi il server', pg_temp.come('anon', server, 'select public.assistente_chiave()'), chiuso);
  perform pg_temp.atteso('assistente: dopo i tentativi la chiave è ancora quella', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), 'chiave-finta-di-prova-0000000001');
  perform pg_temp.atteso('assistente: una chiave nuova prende il posto della vecchia', pg_temp.come('authenticated', membro, $$select public.assistente_salva('chiave-finta-di-prova-0000000004')::text$$), 'true');
  perform pg_temp.atteso('assistente: il server legge quella nuova', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), 'chiave-finta-di-prova-0000000004');
  perform pg_temp.atteso('assistente: nel deposito c''è un solo segreto', (select count(*)::text from vault.secrets where name = 'assistente'), '1');
  perform pg_temp.atteso('assistente: una persona abilitata toglie la chiave', pg_temp.come('authenticated', membro, 'select public.assistente_togli()::text'), 'true');
  perform pg_temp.atteso('assistente: tolta la chiave non risulta più collegato', pg_temp.come('authenticated', membro, 'select public.assistente_stato()::text'), '{"collegato": false}');
  perform pg_temp.atteso('assistente: tolta la chiave il server non trova niente', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), '(niente)');
  perform pg_temp.atteso('assistente: nel deposito non resta nessuna chiave', (select count(*)::text from vault.secrets where secret like '%finta-di-prova%'), '0');

  -- ----- Le credenziali di Alloggiati Web -----
  perform pg_temp.atteso('alloggiati: all''inizio nessuna struttura è collegata', pg_temp.come('authenticated', membro, 'select public.alloggiati_stato()::text'), '{}');
  perform pg_temp.atteso('alloggiati: una persona abilitata collega una struttura', pg_temp.come('authenticated', membro, $$select public.alloggiati_salva('s1', 'UTENTE-FINTO', 'password-finta', 'chiave-web-finta')::text$$), 'true');
  perform pg_temp.atteso('alloggiati: lo stato dice utente e tipo, mai password e chiave',
    pg_temp.come('authenticated', membro, $$select ((public.alloggiati_stato() -> 's1') - 'salvato')::text || ' ' || (public.alloggiati_stato()::text ~ 'password-finta|chiave-web-finta')::text$$), '{"tipo": "struttura", "utente": "UTENTE-FINTO"} false');
  perform pg_temp.atteso('alloggiati: chi le ha scritte non le può rileggere', pg_temp.come('authenticated', membro, $$select public.alloggiati_credenziali('s1')::text$$), '(niente)');
  perform pg_temp.atteso('alloggiati: il server le legge', pg_temp.come('service_role', server, $$select public.alloggiati_credenziali('s1') ->> 'password'$$), 'password-finta');
  perform pg_temp.atteso('alloggiati: una persona non abilitata non vede lo stato', pg_temp.come('authenticated', altro, 'select public.alloggiati_stato()::text'), '(niente)');
  perform pg_temp.atteso('alloggiati: una persona non abilitata non collega', pg_temp.come('authenticated', altro, $$select public.alloggiati_salva('s1', 'x', 'y', 'z')::text$$), 'ERRORE: non autorizzato');
  perform pg_temp.atteso('alloggiati: una persona non abilitata non scollega', pg_temp.come('authenticated', altro, $$select public.alloggiati_togli('s1')::text$$), 'ERRORE: non autorizzato');
  foreach q in array array['select public.alloggiati_stato()::text', $$select public.alloggiati_credenziali('s1')::text$$, $$select public.alloggiati_salva('s1', 'x', 'y', 'z')::text$$, $$select public.alloggiati_togli('s1')::text$$] loop
    perform pg_temp.atteso('alloggiati: senza accesso non si entra (' || substring(q from 'alloggiati_[a-z]+') || ')', pg_temp.come('anon', nessuno, q), chiuso);
  end loop;
  perform pg_temp.atteso('alloggiati: una persona abilitata scollega la struttura', pg_temp.come('authenticated', membro, $$select public.alloggiati_togli('s1')::text$$), 'true');
  perform pg_temp.atteso('alloggiati: scollegata, non risulta più', pg_temp.come('authenticated', membro, 'select public.alloggiati_stato()::text'), '{}');
  perform pg_temp.atteso('alloggiati: scollegata, il server non trova più le credenziali', pg_temp.come('service_role', server, $$select coalesce(public.alloggiati_credenziali('s1') ->> 'password', '(niente)')$$), '(niente)');

  -- ----- L'archivio: senza accesso, o senza essere abilitati, non si legge e non si scrive -----
  insert into public.docs (coll, id, data) values ('strutture', 'prova', '{"nome": "Struttura di prova"}');
  perform pg_temp.atteso('archivio: una persona abilitata legge', pg_temp.come('authenticated', membro, $$select count(*)::text from public.docs where coll = 'strutture'$$), '1');
  perform pg_temp.atteso('archivio: una persona abilitata scrive', pg_temp.come('authenticated', membro, $$with x as (insert into public.docs (coll, id, data) values ('conversazioni', 'prova', '{}') returning 1) select count(*)::text from x$$), '1');
  perform pg_temp.atteso('archivio: una persona non abilitata non vede niente', pg_temp.come('authenticated', altro, 'select count(*)::text from public.docs'), '0');
  perform pg_temp.atteso('archivio: una persona non abilitata non scrive', pg_temp.come('authenticated', altro, $$insert into public.docs (coll, id, data) values ('strutture', 'altra', '{}')$$), 'ERRORE: new row violates row-level security policy for table "docs"');
  perform pg_temp.atteso('archivio: senza accesso non si legge', pg_temp.come('anon', nessuno, 'select count(*)::text from public.docs'), 'ERRORE: permission denied for table docs');
  perform pg_temp.atteso('archivio: il server legge e scrive', pg_temp.come('service_role', server, $$with x as (update public.docs set data = '{"n": 1}' where coll = 'conversazioni' and id = 'prova' returning 1) select count(*)::text from x$$), '1');
  perform pg_temp.atteso('archivio: senza accesso non si chiede chi è abilitato', pg_temp.come('anon', nessuno, 'select public.utente_abilitato(gen_random_uuid())::text'), 'ERRORE: permission denied for function utente_abilitato');
  perform pg_temp.atteso('archivio: il server chiede chi è abilitato', pg_temp.come('service_role', server, format('select public.utente_abilitato(%L)::text', membro ->> 'sub')), 'true');
end $controlli$;

select case when bene then 'ok   ' else 'NO   ' end || testo from esiti order by n;
rollback;
