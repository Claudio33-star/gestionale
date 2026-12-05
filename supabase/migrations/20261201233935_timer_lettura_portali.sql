-- Timer: ogni 15 minuti il database chiama la funzione che legge Booking e Airbnb.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Il segreto con cui la funzione riconosce il timer: nasce qui dentro e non esce mai dal database.
insert into riservato.valori (chiave, valore)
values ('timer', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (chiave) do nothing;

-- Ai minuti 3, 18, 33 e 48 di ogni ora.
select cron.schedule('leggi-portali', '3-59/15 * * * *', $job$
  select net.http_post(
    url := 'https://cgfiwegaleixldezwbyk.supabase.co/functions/v1/sync-portali',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_Du0IFsIRiwAh21E9f0f-9g_yOhfLtLA', 'x-timer', (select valore from riservato.valori where chiave = 'timer')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);
