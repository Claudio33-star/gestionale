-- Può creare un account solo chi ha l'email nell'elenco delle persone abilitate.
create function riservato.solo_membri() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null or not exists (select 1 from riservato.membri where email = lower(new.email)) then
    raise exception 'indirizzo non abilitato';
  end if;
  return new;
end $$;
revoke all on function riservato.solo_membri() from public;
create trigger solo_membri before insert on auth.users for each row execute function riservato.solo_membri();
