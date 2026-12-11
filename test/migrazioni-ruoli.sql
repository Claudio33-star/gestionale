-- Chi può fare che cosa con le funzioni che custodiscono un segreto (la chiave dell'assistente, la chiave delle email degli ordini, le credenziali di Alloggiati Web),
-- chiamate come le chiamano l'app e il server: attraverso le funzioni di "public", con il ruolo e il gettone che mette Supabase.
-- I collaudi dentro le migrazioni provano le funzioni dello schema riservato; qui si prova la strada intera, ruolo per ruolo.
-- Tutto gira in una transazione che alla fine viene annullata. Stampa una riga per controllo: "ok" oppure "NO". Valori di fantasia.
--
-- Tutti i controlli girano nella stessa connessione, come succede online, dove le connessioni sono condivise tra le richieste.
-- Conta, perché da PostgreSQL 18 il permesso sullo schema riservato viene controllato solo la prima volta che una connessione usa
-- una funzione di "public": se prima l'ha usata una persona con l'accesso, chi arriva dopo senza accesso non viene più fermato lì
-- (fino alla versione 17 sì, ogni volta). Per questo chi non ha fatto l'accesso può essere respinto in due modi, e vanno bene tutti
-- e due: dallo schema ("permission denied") oppure dalla funzione riservata, che controlla da sé chi la chiama. Quello che non deve
-- succedere mai è che ottenga qualcosa.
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
-- Il risultato deve essere uno di quelli attesi.
create function pg_temp.atteso(testo text, ottenuto text, variadic attesi text[]) returns void language sql as $$
  insert into esiti (bene, testo) values (ottenuto = any (attesi), testo || case when ottenuto = any (attesi) then '' else ' -> ' || coalesce(ottenuto, 'null') end) $$;

do $controlli$
declare
  membro jsonb := (select jsonb_build_object('sub', u.id, 'role', 'authenticated') from auth.users u where u.email = 'titolare@example.com');
  altro jsonb := jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated');
  server jsonb := '{"role":"service_role"}';
  nessuno jsonb := '{"role":"anon"}';
  chiuso text := 'ERRORE: permission denied for schema riservato';
  rifiutato text := 'ERRORE: non autorizzato';
  q text;
begin
  if membro is null then raise exception 'nel database di prova manca la persona abilitata'; end if;

  -- ----- I permessi, letti dal catalogo: non dipendono da chi ha usato prima la connessione -----
  perform pg_temp.atteso('permessi: lo schema riservato è chiuso a chi non ha fatto l''accesso', has_schema_privilege('anon', 'riservato', 'usage')::text, 'false');
  perform pg_temp.atteso('permessi: lo schema riservato è aperto a chi ha fatto l''accesso e al server (le funzioni controllano da sé chi chiama)',
    has_schema_privilege('authenticated', 'riservato', 'usage')::text || ' ' || has_schema_privilege('service_role', 'riservato', 'usage')::text, 'true true');
  perform pg_temp.atteso('permessi: l''elenco delle persone abilitate e i valori del server non si leggono, nemmeno con l''accesso',
    (has_table_privilege('anon', 'riservato.membri', 'select') or has_table_privilege('authenticated', 'riservato.membri', 'select')
     or has_table_privilege('anon', 'riservato.valori', 'select') or has_table_privilege('authenticated', 'riservato.valori', 'select'))::text, 'false');
  perform pg_temp.atteso('permessi: l''archivio non si legge e non si scrive senza accesso',
    (has_table_privilege('anon', 'public.docs', 'select') or has_table_privilege('anon', 'public.docs', 'insert') or has_table_privilege('anon', 'public.docs', 'update') or has_table_privilege('anon', 'public.docs', 'delete'))::text, 'false');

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
  perform pg_temp.atteso('assistente: una persona non abilitata non salva', pg_temp.come('authenticated', altro, $$select public.assistente_salva('chiave-finta-di-prova-0000000002')::text$$), rifiutato);
  perform pg_temp.atteso('assistente: una persona non abilitata non toglie', pg_temp.come('authenticated', altro, 'select public.assistente_togli()::text'), rifiutato);
  -- A questo punto la connessione ha già usato tutte le funzioni: è il caso in cui, da PostgreSQL 18, lo schema non ferma più nessuno.
  perform pg_temp.atteso('assistente: senza accesso lo stato non si vede', pg_temp.come('anon', nessuno, 'select public.assistente_stato()::text'), chiuso, '(niente)');
  perform pg_temp.atteso('assistente: senza accesso la chiave non si legge', pg_temp.come('anon', nessuno, 'select public.assistente_chiave()'), chiuso, '(niente)');
  perform pg_temp.atteso('assistente: senza accesso non si salva', pg_temp.come('anon', nessuno, $$select public.assistente_salva('chiave-finta-di-prova-0000000003')::text$$), chiuso, rifiutato);
  perform pg_temp.atteso('assistente: senza accesso non si toglie', pg_temp.come('anon', nessuno, 'select public.assistente_togli()::text'), chiuso, rifiutato);
  -- Il gettone da solo non basta: conta il ruolo con cui si è entrati nel database, che nessuno può darsi da solo.
  perform pg_temp.atteso('assistente: senza accesso la chiave non si legge nemmeno con un gettone che dice "server"', pg_temp.come('anon', server, 'select public.assistente_chiave()'), chiuso, '(niente)');
  perform pg_temp.atteso('assistente: con l''accesso la chiave non si legge nemmeno con un gettone che dice "server"', pg_temp.come('authenticated', server, 'select public.assistente_chiave()'), '(niente)');
  perform pg_temp.atteso('assistente: dopo i tentativi la chiave è ancora quella', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), 'chiave-finta-di-prova-0000000001');
  perform pg_temp.atteso('assistente: una chiave nuova prende il posto della vecchia', pg_temp.come('authenticated', membro, $$select public.assistente_salva('chiave-finta-di-prova-0000000004')::text$$), 'true');
  perform pg_temp.atteso('assistente: il server legge quella nuova', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), 'chiave-finta-di-prova-0000000004');
  perform pg_temp.atteso('assistente: nel deposito c''è un solo segreto', (select count(*)::text from vault.secrets where name = 'assistente'), '1');
  perform pg_temp.atteso('assistente: una persona abilitata toglie la chiave', pg_temp.come('authenticated', membro, 'select public.assistente_togli()::text'), 'true');
  perform pg_temp.atteso('assistente: tolta la chiave non risulta più collegato', pg_temp.come('authenticated', membro, 'select public.assistente_stato()::text'), '{"collegato": false}');
  perform pg_temp.atteso('assistente: tolta la chiave il server non trova niente', pg_temp.come('service_role', server, 'select public.assistente_chiave()'), '(niente)');
  perform pg_temp.atteso('assistente: nel deposito non resta nessuna chiave', (select count(*)::text from vault.secrets where secret like '%finta-di-prova%'), '0');

  -- ----- La chiave del servizio che manda le email degli ordini -----
  perform pg_temp.atteso('posta: all''inizio non risulta nessuna chiave', pg_temp.come('authenticated', membro, 'select public.posta_stato()::text'), '{"collegato": false}');
  perform pg_temp.atteso('posta: una persona abilitata salva la chiave', pg_temp.come('authenticated', membro, $$select public.posta_salva('re_finta_di_prova_000000000001')::text$$), 'true');
  perform pg_temp.atteso('posta: lo stato dice che c''è, e da quando', pg_temp.come('authenticated', membro, $$select (public.posta_stato() - 'salvato')::text || ' ' || (public.posta_stato() ? 'salvato')::text$$), '{"collegato": true} true');
  perform pg_temp.atteso('posta: nello stato la chiave non c''è', pg_temp.come('authenticated', membro, $$select (public.posta_stato()::text like '%finta%')::text$$), 'false');
  perform pg_temp.atteso('posta: chi l''ha scritta non la può rileggere', pg_temp.come('authenticated', membro, 'select public.posta_chiave()'), '(niente)');
  perform pg_temp.atteso('posta: nemmeno chiamando la funzione riservata', pg_temp.come('authenticated', membro, 'select riservato.posta_chiave()'), '(niente)');
  perform pg_temp.atteso('posta: il server la legge', pg_temp.come('service_role', server, 'select public.posta_chiave()'), 're_finta_di_prova_000000000001');
  perform pg_temp.atteso('posta: la chiave delle email non prende il posto di quella dell''assistente, e viceversa',
    (select string_agg(name || '=' || (secret like '%re_finta_di_prova%')::text, ' ' order by name) from vault.secrets where name in ('assistente', 'posta')), 'assistente=false posta=true');
  perform pg_temp.atteso('posta: una chiave con gli spazi non si salva', pg_temp.come('authenticated', membro, $$select public.posta_salva('re_finta con gli spazi_0000000001')::text$$), 'ERRORE: chiave non valida');
  perform pg_temp.atteso('posta: una persona non abilitata non vede lo stato', pg_temp.come('authenticated', altro, 'select public.posta_stato()::text'), '(niente)');
  perform pg_temp.atteso('posta: una persona non abilitata non legge la chiave', pg_temp.come('authenticated', altro, 'select public.posta_chiave()'), '(niente)');
  perform pg_temp.atteso('posta: una persona non abilitata non salva', pg_temp.come('authenticated', altro, $$select public.posta_salva('re_finta_di_prova_000000000002')::text$$), rifiutato);
  perform pg_temp.atteso('posta: una persona non abilitata non toglie', pg_temp.come('authenticated', altro, 'select public.posta_togli()::text'), rifiutato);
  perform pg_temp.atteso('posta: senza accesso lo stato non si vede', pg_temp.come('anon', nessuno, 'select public.posta_stato()::text'), chiuso, '(niente)');
  perform pg_temp.atteso('posta: senza accesso la chiave non si legge', pg_temp.come('anon', nessuno, 'select public.posta_chiave()'), chiuso, '(niente)');
  perform pg_temp.atteso('posta: senza accesso non si salva', pg_temp.come('anon', nessuno, $$select public.posta_salva('re_finta_di_prova_000000000003')::text$$), chiuso, rifiutato);
  perform pg_temp.atteso('posta: senza accesso non si toglie', pg_temp.come('anon', nessuno, 'select public.posta_togli()::text'), chiuso, rifiutato);
  perform pg_temp.atteso('posta: senza accesso la chiave non si legge nemmeno con un gettone che dice "server"', pg_temp.come('anon', server, 'select public.posta_chiave()'), chiuso, '(niente)');
  perform pg_temp.atteso('posta: con l''accesso la chiave non si legge nemmeno con un gettone che dice "server"', pg_temp.come('authenticated', server, 'select public.posta_chiave()'), '(niente)');
  perform pg_temp.atteso('posta: dopo i tentativi la chiave è ancora quella', pg_temp.come('service_role', server, 'select public.posta_chiave()'), 're_finta_di_prova_000000000001');
  perform pg_temp.atteso('posta: una chiave nuova prende il posto della vecchia', pg_temp.come('authenticated', membro, $$select public.posta_salva('re_finta_di_prova_000000000004')::text$$), 'true');
  perform pg_temp.atteso('posta: il server legge quella nuova', pg_temp.come('service_role', server, 'select public.posta_chiave()'), 're_finta_di_prova_000000000004');
  perform pg_temp.atteso('posta: nel deposito c''è un solo segreto', (select count(*)::text from vault.secrets where name = 'posta'), '1');
  perform pg_temp.atteso('posta: una persona abilitata toglie la chiave', pg_temp.come('authenticated', membro, 'select public.posta_togli()::text'), 'true');
  perform pg_temp.atteso('posta: tolta la chiave non risulta più collegata', pg_temp.come('authenticated', membro, 'select public.posta_stato()::text'), '{"collegato": false}');
  perform pg_temp.atteso('posta: tolta la chiave il server non trova niente', pg_temp.come('service_role', server, 'select public.posta_chiave()'), '(niente)');
  perform pg_temp.atteso('posta: nel deposito non resta nessuna chiave', (select count(*)::text from vault.secrets where secret like '%re_finta_di_prova%'), '0');

  -- ----- Le credenziali di Alloggiati Web -----
  perform pg_temp.atteso('alloggiati: all''inizio nessuna struttura è collegata', pg_temp.come('authenticated', membro, 'select public.alloggiati_stato()::text'), '{}');
  perform pg_temp.atteso('alloggiati: una persona abilitata collega una struttura', pg_temp.come('authenticated', membro, $$select public.alloggiati_salva('s1', 'UTENTE-FINTO', 'password-finta', 'chiave-web-finta')::text$$), 'true');
  perform pg_temp.atteso('alloggiati: lo stato dice utente e tipo, mai password e chiave',
    pg_temp.come('authenticated', membro, $$select ((public.alloggiati_stato() -> 's1') - 'salvato')::text || ' ' || (public.alloggiati_stato()::text ~ 'password-finta|chiave-web-finta')::text$$), '{"tipo": "struttura", "utente": "UTENTE-FINTO"} false');
  perform pg_temp.atteso('alloggiati: chi le ha scritte non le può rileggere', pg_temp.come('authenticated', membro, $$select public.alloggiati_credenziali('s1')::text$$), '(niente)');
  perform pg_temp.atteso('alloggiati: il server le legge', pg_temp.come('service_role', server, $$select public.alloggiati_credenziali('s1') ->> 'password'$$), 'password-finta');
  perform pg_temp.atteso('alloggiati: una persona non abilitata non vede lo stato', pg_temp.come('authenticated', altro, 'select public.alloggiati_stato()::text'), '(niente)');
  perform pg_temp.atteso('alloggiati: una persona non abilitata non legge le credenziali', pg_temp.come('authenticated', altro, $$select public.alloggiati_credenziali('s1')::text$$), '(niente)');
  perform pg_temp.atteso('alloggiati: una persona non abilitata non collega', pg_temp.come('authenticated', altro, $$select public.alloggiati_salva('s1', 'x', 'y', 'z')::text$$), rifiutato);
  perform pg_temp.atteso('alloggiati: una persona non abilitata non scollega', pg_temp.come('authenticated', altro, $$select public.alloggiati_togli('s1')::text$$), rifiutato);
  perform pg_temp.atteso('alloggiati: senza accesso lo stato non si vede', pg_temp.come('anon', nessuno, 'select public.alloggiati_stato()::text'), chiuso, '(niente)');
  perform pg_temp.atteso('alloggiati: senza accesso le credenziali non si leggono', pg_temp.come('anon', nessuno, $$select public.alloggiati_credenziali('s1')::text$$), chiuso, '(niente)');
  perform pg_temp.atteso('alloggiati: senza accesso non si collega', pg_temp.come('anon', nessuno, $$select public.alloggiati_salva('s1', 'x', 'y', 'z')::text$$), chiuso, rifiutato);
  perform pg_temp.atteso('alloggiati: senza accesso non si scollega', pg_temp.come('anon', nessuno, $$select public.alloggiati_togli('s1')::text$$), chiuso, rifiutato);
  perform pg_temp.atteso('alloggiati: senza accesso le credenziali non si leggono nemmeno con un gettone che dice "server"', pg_temp.come('anon', server, $$select public.alloggiati_credenziali('s1')::text$$), chiuso, '(niente)');
  perform pg_temp.atteso('alloggiati: con l''accesso le credenziali non si leggono nemmeno con un gettone che dice "server"', pg_temp.come('authenticated', server, $$select public.alloggiati_credenziali('s1')::text$$), '(niente)');
  perform pg_temp.atteso('alloggiati: dopo i tentativi le credenziali sono ancora quelle', pg_temp.come('service_role', server, $$select public.alloggiati_credenziali('s1') ->> 'utente'$$), 'UTENTE-FINTO');
  perform pg_temp.atteso('alloggiati: una persona abilitata scollega la struttura', pg_temp.come('authenticated', membro, $$select public.alloggiati_togli('s1')::text$$), 'true');
  perform pg_temp.atteso('alloggiati: scollegata, non risulta più', pg_temp.come('authenticated', membro, 'select public.alloggiati_stato()::text'), '{}');
  perform pg_temp.atteso('alloggiati: scollegata, il server non trova più le credenziali', pg_temp.come('service_role', server, $$select coalesce(public.alloggiati_credenziali('s1') ->> 'password', '(niente)')$$), '(niente)');

  -- ----- L'archivio: senza accesso, o senza essere abilitati, non si legge e non si scrive -----
  insert into public.docs (coll, id, data) values ('strutture', 'prova', '{"nome": "Struttura di prova"}');
  perform pg_temp.atteso('archivio: una persona abilitata legge', pg_temp.come('authenticated', membro, $$select count(*)::text from public.docs where coll = 'strutture'$$), '1');
  perform pg_temp.atteso('archivio: una persona abilitata scrive', pg_temp.come('authenticated', membro, $$with x as (insert into public.docs (coll, id, data) values ('conversazioni', 'prova', '{}') returning 1) select count(*)::text from x$$), '1');
  perform pg_temp.atteso('archivio: una persona non abilitata non vede niente', pg_temp.come('authenticated', altro, 'select count(*)::text from public.docs'), '0');
  perform pg_temp.atteso('archivio: una persona non abilitata non scrive', pg_temp.come('authenticated', altro, $$insert into public.docs (coll, id, data) values ('strutture', 'altra', '{}')$$), 'ERRORE: new row violates row-level security policy for table "docs"');
  perform pg_temp.atteso('archivio: una persona non abilitata non cambia e non cancella', pg_temp.come('authenticated', altro, $$with x as (update public.docs set data = '{}' returning 1), y as (delete from public.docs returning 1) select ((select count(*) from x) + (select count(*) from y))::text$$), '0');
  perform pg_temp.atteso('archivio: senza accesso non si legge', pg_temp.come('anon', nessuno, 'select count(*)::text from public.docs'), 'ERRORE: permission denied for table docs');
  perform pg_temp.atteso('archivio: senza accesso non si scrive', pg_temp.come('anon', nessuno, $$insert into public.docs (coll, id, data) values ('strutture', 'altra', '{}')$$), 'ERRORE: permission denied for table docs');
  perform pg_temp.atteso('archivio: il server legge e scrive', pg_temp.come('service_role', server, $$with x as (update public.docs set data = '{"n": 1}' where coll = 'conversazioni' and id = 'prova' returning 1) select count(*)::text from x$$), '1');
  perform pg_temp.atteso('archivio: dopo i tentativi la struttura di prova è ancora al suo posto', (select data ->> 'nome' from public.docs where coll = 'strutture' and id = 'prova'), 'Struttura di prova');
  perform pg_temp.atteso('archivio: senza accesso non si chiede chi è abilitato', pg_temp.come('anon', nessuno, 'select public.utente_abilitato(gen_random_uuid())::text'), 'ERRORE: permission denied for function utente_abilitato');
  perform pg_temp.atteso('archivio: con l''accesso non si chiede chi è abilitato, né il segreto del timer', pg_temp.come('authenticated', membro, 'select public.utente_abilitato(gen_random_uuid())::text') || ' / ' || pg_temp.come('authenticated', membro, $$select public.timer_valido('x')::text$$),
    'ERRORE: permission denied for function utente_abilitato / ERRORE: permission denied for function timer_valido');
  perform pg_temp.atteso('archivio: il server chiede chi è abilitato', pg_temp.come('service_role', server, format('select public.utente_abilitato(%L)::text', membro ->> 'sub')), 'true');
end $controlli$;

select case when bene then 'ok   ' else 'NO   ' end || testo from esiti order by n;
rollback;
