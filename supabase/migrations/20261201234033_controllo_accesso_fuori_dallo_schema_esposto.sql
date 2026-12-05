-- Il controllo "chi ha fatto l'accesso è abilitato?" con i permessi elevati vive nello schema riservato, che non è raggiungibile da internet.
create function riservato.io_abilitato() returns boolean
language sql stable security definer set search_path = '' as $$
  select riservato.abilitato((select auth.uid()))
$$;
revoke all on function riservato.io_abilitato() from public;
grant usage on schema riservato to authenticated;
grant execute on function riservato.io_abilitato() to authenticated;

-- Quello che l'app può chiamare resta in "public", ma senza permessi elevati: si limita a girare la domanda.
create or replace function public.e_membro() returns boolean
language sql stable security invoker set search_path = '' as $$
  select riservato.io_abilitato()
$$;
revoke all on function public.e_membro() from public, anon, service_role;
grant execute on function public.e_membro() to authenticated;

-- Le tabelle riservate non hanno regole che aprono l'accesso: lo dichiaro in modo esplicito.
create policy nessun_accesso on riservato.membri for all using (false) with check (false);
create policy nessun_accesso on riservato.valori for all using (false) with check (false);
