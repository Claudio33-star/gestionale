// Prova della funzione del server (supabase/functions/sync-portali) con un finto archivio e finti calendari:
// nessun contatto con il database vero né con Booking o Airbnb.
// Uso: node test/funzione.test.js
const fs = require('fs'), path = require('path');
let src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'sync-portali', 'index.ts'), 'utf8');
src = src.replace(/^import .*$/m, '').replace('Deno.serve(', 'globalThis.__servi = (');
const mod = new Function('fetch', 'AbortSignal', 'Deno', src + '; return { esegui, leggiIcs, linkValido, pianoSync, archivioSupabase, chiaveServer, addDays };')(null, AbortSignal, { env: { get: () => undefined } });
const OGGI = '2026-12-02';
const g = n => mod.addDays(OGGI, n), c = n => g(n).replace(/-/g, '');
const ics = evs => 'BEGIN:VCALENDAR\r\n' + evs.map(([a, b, s]) => `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${c(a)}\r\nDTEND;VALUE=DATE:${c(b)}\r\nSUMMARY:${s}\r\nEND:VEVENT\r\n`).join('') + 'END:VCALENDAR';
const A = 'https://www.airbnb.it/calendar/ical/1.ics?s=x', B = 'https://ical.booking.com/v1/export?t=y';
let feeds = { [A]: ics([[5, 8, 'Reserved'], [12, 14, 'Airbnb (Not available)']]), [B]: ics([[5, 8, 'CLOSED - Not available'], [10, 12, 'CLOSED - Not available'], [20, 23, 'CLOSED - Not available']]) };
let docs = [
  { coll: 'unita', id: 'p1', data: { nome: 'Camera 1', icalAirbnb: A, icalBooking: B } },
  { coll: 'unita', id: 'p2', data: { nome: 'Camera 2', icalBooking: 'https://ical.booking.com/v1/export?t=manca' } },
  { coll: 'unita', id: 'p3', data: { nome: 'Camera 3', icalBooking: 'https://esempio.it/calendario' } },
  { coll: 'unita', id: 'p4', data: { nome: 'Camera 4' } },
  { coll: 'prenotazioni', id: 'm', v: 'v0', data: { unitaId: 'p1', arrivo: g(20), partenza: g(23), referente: 'PROVA Diretta', stato: 'confermata', canale: 'diretto' } },
  { coll: 'prenotazioni', id: 'vecchia', v: 'v0', data: { unitaId: 'p1', arrivo: g(-200), partenza: g(-197), referente: 'PROVA Vecchia', stato: 'confermata', canale: 'diretto' } },
];
let n = 0, letture = [];
const archivio = {
  leggi: async da => { letture.push(da); return { unita: docs.filter(x => x.coll === 'unita').map(r => ({ ...r.data, id: r.id })), prenotazioni: docs.filter(x => x.coll === 'prenotazioni' && x.data.partenza > da).map(r => ({ ...JSON.parse(JSON.stringify(r.data)), id: r.id, versione: r.v })) }; },
  crea: async (id, doc) => { if (docs.some(x => x.coll === 'prenotazioni' && x.id === id)) return null; const v = 'v' + (++n); docs.push({ coll: 'prenotazioni', id, v, data: doc }); return v; },
  aggiorna: async (id, doc, versione) => { const r = docs.find(x => x.coll === 'prenotazioni' && x.id === id); if (!r || r.v !== versione) return null; r.data = doc; r.v = 'v' + (++n); return r.v; },
  salvaStato: async doc => { docs = docs.filter(x => !(x.coll === 'stato' && x.id === 'sync')).concat([{ coll: 'stato', id: 'sync', data: doc }]); return true; },
};
let durante = null;
const scarica = async url => { if (durante) durante(); if (!(url in feeds)) throw new Error('il portale ha risposto con errore 404'); return feeds[url]; };
const stato = () => docs.filter(r => r.coll === 'prenotazioni').map(r => r.id.replace(/\d{4}-\d{2}-\d{2}/g, 'D') + ' ' + r.data.referente + ' ' + r.data.stato).sort();
let fail = 0; const ok = (x, t, e) => { if (!x) fail++; console.log((x ? 'ok   ' : 'FAIL ') + t + (e !== undefined ? ' -> ' + JSON.stringify(e) : '')); };
(async () => {
  let r = await mod.esegui(archivio, OGGI, '2026-12-02T10:00:00Z', scarica);
  ok(r.nuove === 2 && r.annullate === 0 && r.errori === 2, 'prima lettura: 2 nuove, 2 calendari non letti', r.nuove + '/' + r.annullate + '/' + r.errori);
  ok(JSON.stringify(stato()) === JSON.stringify(['ic-airbnb-p1-D-D Airbnb prenotazione confermata', 'ic-booking-p1-D-D Occupata su Booking confermata', 'm PROVA Diretta confermata', 'vecchia PROVA Vecchia confermata']), 'prenotazioni create senza doppioni', stato());
  ok(r.esiti['p2:booking'].ok === false && /404/.test(r.esiti['p2:booking'].errore) && /non è un calendario/.test(r.esiti['p3:booking'].errore), 'errori spiegati per calendario', [r.esiti['p2:booking'].errore, r.esiti['p3:booking'].errore]);
  ok(Object.keys(r.esiti).sort().join() === 'p1:airbnb,p1:booking,p2:booking,p3:booking', 'un esito per ogni calendario collegato, nessuno per le unità senza link', Object.keys(r.esiti));
  ok(docs.some(x => x.coll === 'stato' && x.id === 'sync' && x.data.ultimo === '2026-12-02T10:00:00Z'), 'esito salvato per l\'app');
  ok(letture[0] === g(-61), 'legge solo le prenotazioni recenti e future', letture[0]);
  const creata = docs.find(x => x.id.startsWith('ic-booking-p1'));
  ok(creata && !('versione' in creata.data) && !('id' in creata.data) && creata.data.sync.daCompletare === true, 'la scheda creata non contiene campi di servizio');
  r = await mod.esegui(archivio, OGGI, '2026-12-02T10:15:00Z', scarica);
  ok(r.nuove === 0 && stato().length === 4, 'seconda lettura: niente di nuovo');
  feeds[B] = ics([[5, 8, 'CLOSED - Not available'], [20, 23, 'CLOSED - Not available']]);
  // Una modifica arrivata dall'app mentre il server sta leggendo: la prenotazione non va toccata in questo giro.
  durante = () => { const x = docs.find(y => y.id.startsWith('ic-booking-p1')); if (x && x.v !== 'modificata') { x.v = 'modificata'; x.data = { ...x.data, referente: 'PROVA Modificata a mano' }; } };
  r = await mod.esegui(archivio, OGGI, '2026-12-02T10:20:00Z', scarica);
  ok(r.annullate === 0 && stato().includes('ic-booking-p1-D-D PROVA Modificata a mano confermata'), 'modifica contemporanea dall\'app: il server non la sovrascrive', stato());
  durante = null;
  r = await mod.esegui(archivio, OGGI, '2026-12-02T10:30:00Z', scarica);
  const ann = docs.find(x => x.id.startsWith('ic-booking-p1'));
  ok(r.annullate === 1 && ann.data.stato === 'cancellata' && ann.data.referente === 'PROVA Modificata a mano' && ann.data.sync.sparita === OGGI && !('versione' in ann.data), 'periodo sparito da Booking: annullata al giro dopo, senza perdere la modifica', stato());
  feeds[B] = ics([[5, 8, 'CLOSED - Not available'], [10, 12, 'CLOSED - Not available'], [20, 23, 'CLOSED - Not available']]);
  r = await mod.esegui(archivio, OGGI, '2026-12-02T10:45:00Z', scarica);
  ok(stato().includes('ic-booking-p1-D-D PROVA Modificata a mano confermata') && !docs.find(x => x.id.startsWith('ic-booking-p1')).data.sync.sparita, 'periodo ricomparso: ripristinata', stato());
  ok(stato().includes('vecchia PROVA Vecchia confermata'), 'le prenotazioni passate non vengono toccate');

  // Booking unisce due prenotazioni attaccate in un blocco solo: chi usa l'app le separa in due schede.
  const base = [[5, 8, 'CLOSED - Not available'], [10, 12, 'CLOSED - Not available'], [20, 23, 'CLOSED - Not available']];
  feeds[B] = ics(base.concat([[30, 35, 'CLOSED - Not available']]));
  r = await mod.esegui(archivio, OGGI, '2026-12-02T11:00:00Z', scarica);
  const bl = docs.find(x => x.id === 'ic-booking-p1-' + g(30) + '-' + g(35));
  ok(r.nuove === 1 && !!bl, 'blocco nuovo di cinque notti: una scheda sola', stato());
  bl.data = { ...bl.data, partenza: g(32), referente: 'PROVA Prima', sync: { ...bl.data.sync, al: g(32), daCompletare: false } }; bl.v = 'divisa';
  docs.push({ coll: 'prenotazioni', id: 'xseconda', v: 'v0', data: { unitaId: 'p1', arrivo: g(32), partenza: g(35), referente: 'PROVA Seconda', stato: 'confermata', canale: 'booking', sync: { canale: 'booking', auto: true, dal: g(32), al: g(35) } } });
  r = await mod.esegui(archivio, OGGI, '2026-12-02T11:15:00Z', scarica);
  ok(r.nuove === 0 && r.annullate === 0 && stato().length === 6, 'blocco diviso a mano in due prenotazioni: nessun doppione, nessun annullamento', stato());
  feeds[B] = ics(base.concat([[30, 37, 'CLOSED - Not available']]));
  r = await mod.esegui(archivio, OGGI, '2026-12-02T11:30:00Z', scarica);
  const coda = docs.find(x => x.id === 'ic-booking-p1-' + g(35) + '-' + g(37));
  ok(r.nuove === 1 && r.annullate === 0 && !!coda && coda.data.arrivo === g(35), 'prenotazione nuova attaccata al blocco: scheda solo per le due notti nuove', stato());
  feeds[B] = ics(base.concat([[30, 32, 'CLOSED - Not available'], [35, 37, 'CLOSED - Not available']]));
  r = await mod.esegui(archivio, OGGI, '2026-12-02T11:45:00Z', scarica);
  ok(r.annullate === 1 && docs.find(x => x.id === 'xseconda').data.stato === 'cancellata' && bl.data.stato === 'confermata' && coda.data.stato === 'confermata', 'cancellata sul portale la prenotazione di mezzo: annullata solo quella', stato());

  // L'archivio vero, provato con un finto database che risponde a pagine come quello reale.
  const righe = []; for (let i = 0; i < 2350; i++) righe.push({ coll: 'prenotazioni', id: 'r' + String(i).padStart(5, '0'), updated_at: 't' + i, data: { partenza: i < 100 ? '2020-01-01' : '2030-01-01' } });
  righe.push({ coll: 'unita', id: 'u1', updated_at: 't', data: { nome: 'U' } });
  const chiamate = [];
  const db = { from: () => { const f = { filtri: [], da: 0, a: 1e9 }; const o = {
    select: () => o, eq: (k, v) => { f.filtri.push(x => (k === 'coll' ? x.coll : k === 'id' ? x.id : x[k]) === v); return o; }, gt: (k, v) => { f.filtri.push(x => x.data.partenza > v); return o; },
    order: () => o, range: (da, a) => { f.da = da; f.a = a; return o; },
    then: ok2 => { const tutte = righe.filter(x => f.filtri.every(q => q(x))); chiamate.push(f.da + '-' + f.a); return Promise.resolve({ data: tutte.slice(f.da, Math.min(f.a + 1, f.da + 1000)), error: null, count: tutte.length }).then(ok2); } }; return o; } };
  const letto = await mod.archivioSupabase(db).leggi('2026-01-01');
  ok(letto.unita.length === 1 && letto.prenotazioni.length === 2250 && new Set(letto.prenotazioni.map(p => p.id)).size === 2250 && letto.prenotazioni[0].versione === 't100', 'archivio vero: legge a pagine tutte le righe, senza doppioni', [letto.unita.length, letto.prenotazioni.length, chiamate]);
  console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
  process.exitCode = fail ? 1 : 0;
})();
