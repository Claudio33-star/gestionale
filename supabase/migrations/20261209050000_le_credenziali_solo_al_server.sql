-- Le credenziali di Alloggiati Web escono solo se a chiederle è davvero il server: una protezione in più, uguale a quella
-- della chiave dell'assistente. Non tocca dati né credenziali, e per il server non cambia niente.
--
-- Fin qui lo garantivano due cose: la funzione riservata guarda il ruolo scritto nel gettone della richiesta, e lo schema riservato
-- è chiuso a chi non ha fatto l'accesso. Ma da PostgreSQL 18 il permesso sullo schema viene controllato solo la prima volta che una
-- connessione usa la funzione pubblica, e le connessioni sono condivise tra tutte le richieste: resta il solo controllo sul gettone.
-- Qui la funzione pubblica, che si limita a girare la richiesta, guarda anche il ruolo con cui la richiesta è entrata nel database,
-- che nessuno può darsi da solo. La funzione riservata resta com'è.
create or replace function public.alloggiati_credenziali(struttura text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when current_user = 'service_role' then riservato.alloggiati_credenziali(struttura) end
$$;

-- Collaudo con valori finti, su una struttura che non esiste. Gira dentro un passo che alla fine viene sempre annullato,
-- quindi non lascia traccia e non legge nessuna credenziale vera. Se qualcosa non torna l'errore esce, e la modifica non viene applicata.
do $collaudo$
declare
  membro uuid;
begin
  select u.id into membro from auth.users u join riservato.membri m on m.email = lower(u.email)
    where u.email_confirmed_at is not null order by u.created_at limit 1;
  if membro is null then raise notice 'collaudo saltato: non c''è ancora nessuna persona abilitata'; return; end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', membro, 'role', 'authenticated')::text, true);
    perform riservato.alloggiati_salva('collaudo', 'UTENTE-DI-PROVA', 'password-di-prova', 'chiave-di-prova', 'struttura');
    -- Con il gettone del server la funzione riservata risponde, come prima.
    perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
    if riservato.alloggiati_credenziali('collaudo') ->> 'password' is distinct from 'password-di-prova' then raise exception 'collaudo: la funzione riservata non rilegge le credenziali salvate'; end if;
    -- La funzione pubblica non si fida del solo gettone: chi sta applicando questa modifica non è entrato nel database come server.
    if public.alloggiati_credenziali('collaudo') is not null then raise exception 'collaudo: la funzione pubblica dà le credenziali a chi non è entrato come server'; end if;
    raise exception 'collaudo superato';
  exception when others then
    if sqlerrm <> 'collaudo superato' then raise; end if;
  end;
end $collaudo$;
