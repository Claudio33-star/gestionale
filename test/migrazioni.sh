#!/bin/sh
# Prova le migrazioni del database in locale, senza toccare quello vero.
# Crea un PostgreSQL temporaneo e vuoto, ci mette quello che un progetto Supabase ha già (test/finto-supabase.sql), applica
# tutte le migrazioni di supabase/migrations/ in ordine, ognuna in una transazione sua, poi controlla chi può fare che cosa
# (test/migrazioni-ruoli.sql) e alla fine butta via tutto. Nel database di prova c'è una persona abilitata di fantasia:
# così le migrazioni che hanno un collaudo dentro lo eseguono davvero, come nel progetto vero.
#   sh test/migrazioni.sh    esce con 0 se va tutto bene, con 1 se una migrazione o un controllo fallisce,
#                            con 2 se qui non si può provare (manca PostgreSQL): l'ultima riga allora comincia con SALTATA
cd "$(dirname "$0")/.." || exit 1
# I programmi di PostgreSQL: quelli indicati con PG_BIN (per provare un'altra versione), altrimenti quelli del sistema.
BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
[ -x "$BIN/initdb" ] || BIN=$(dirname "$(command -v initdb 2>/dev/null || echo /manca/initdb)")
if [ ! -x "$BIN/initdb" ] || ! command -v psql >/dev/null 2>&1; then echo "SALTATA: qui non c'è PostgreSQL (su Ubuntu: apt-get install postgresql)"; exit 2; fi
# PostgreSQL non parte con l'utente amministratore del computer: in quel caso lavora l'utente "postgres".
if [ "$(id -u)" = "0" ]; then
  id postgres >/dev/null 2>&1 || { echo "SALTATA: manca l'utente postgres"; exit 2; }
  come() { su postgres -s /bin/sh -c "$1"; }
else
  come() { sh -c "$1"; }
fi
D=$(come "mktemp -d /tmp/migrazioni.XXXXXX" 2>/dev/null) || { echo "SALTATA: non riesco a creare una cartella temporanea"; exit 2; }
T=$(mktemp) || exit 2
PORTA=54329
fine() { come "$BIN/pg_ctl -D $D/dati -m immediate stop" >/dev/null 2>&1; come "rm -rf $D"; rm -f "$T"; }
trap fine EXIT
# Il database temporaneo ascolta solo su un file dentro la sua cartella: da fuori non è raggiungibile.
come "$BIN/initdb -D $D/dati -U postgres --auth=trust -E UTF8 --locale=C" >/dev/null 2>&1 \
  && come "$BIN/pg_ctl -D $D/dati -l $D/registro.log -o \"-c listen_addresses='' -c unix_socket_directories=$D -p $PORTA\" -w start" >/dev/null 2>&1 \
  || { echo "SALTATA: il database temporaneo non parte"; exit 2; }
sql() { come "psql -h $D -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1 -q --single-transaction"; }
esito=0
echo "     $(come "psql -h $D -p $PORTA -U postgres -d postgres -Atc 'show server_version'" 2>/dev/null | sed 's/^/PostgreSQL /')"
sql < test/finto-supabase.sql > "$T" 2>&1 || { echo "NO   il finto Supabase non si crea"; grep -m3 "ERROR" "$T"; exit 1; }
for f in $(ls supabase/migrations/*.sql | sort); do
  nome=$(basename "$f")
  # pg_cron e pg_net in locale non ci sono: al loro posto ci sono le funzioni finte di test/finto-supabase.sql.
  if grep -v -E "^create extension if not exists pg_(cron|net) " "$f" | sql > "$T" 2>&1; then
    if grep -q "collaudo saltato" "$T"; then echo "NO   $nome: il collaudo non è stato eseguito"; esito=1; else echo "ok   $nome"; fi
  else
    echo "NO   $nome"; grep -m4 -E "ERROR|CONTEXT" "$T"; esito=1; break
  fi
  # Appena esiste l'elenco delle persone abilitate, come nel progetto vero: una persona che ha confermato l'email.
  sql > "$T" 2>&1 <<'SQL' || { echo "NO   non riesco a creare la persona abilitata di prova"; grep -m3 "ERROR" "$T"; esito=1; break; }
do $$ begin
  if to_regclass('riservato.membri') is not null and not exists (select 1 from riservato.membri) then
    insert into riservato.membri (email) values ('titolare@example.com');
    insert into auth.users (email, email_confirmed_at) values ('titolare@example.com', now());
  end if;
end $$;
SQL
done
if [ $esito -eq 0 ]; then
  if come "psql -h $D -p $PORTA -U postgres -d postgres -v ON_ERROR_STOP=1 -q" < test/migrazioni-ruoli.sql > "$T" 2>&1; then
    grep "^NO " "$T" && esito=1
    echo "ok   $(grep -c '^ok ' "$T") controlli su chi può fare che cosa"
  else
    echo "NO   i controlli sui permessi non sono arrivati in fondo"; grep -m4 -E "ERROR|CONTEXT" "$T"; esito=1
  fi
fi
[ $esito -eq 0 ] && echo "TUTTO OK" || echo "QUALCOSA NON VA nelle migrazioni"
exit $esito
