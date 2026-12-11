// Le funzioni del server contengono una copia di alcune funzioni dell'app: il server non può caricare i file dell'app.
// - sync-portali: lettura dei calendari e decisione su cosa creare o annullare;
// - checkin: pulizia e controllo dei dati che gli ospiti scrivono da soli;
// - posta: il testo, l'oggetto e le impostazioni dell'email che manda l'ordine alla lavanderia.
// In più, per l'assistente, le regole lette dall'app e dalla funzione devono dare lo stesso risultato, e la chat ha una copia di numeroDaChiamare.
// Questa prova controlla che le copie siano identiche: se ne cambi una, cambia anche l'altra.
// Uso: node test/allineamento.test.js
const fs = require('fs'), path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '00-logica.js'), 'utf8');
const server = nome => fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', nome, 'index.ts'), 'utf8');

// Il testo di una funzione "function nome(...) { ... }", senza il rientro iniziale.
function funzione(testo, nome) {
  const i = testo.indexOf('function ' + nome + '(');
  if (i < 0) return null;
  const inizioRiga = testo.lastIndexOf('\n', i) + 1, rientro = ' '.repeat(i - inizioRiga);
  const fine = testo.indexOf('\n' + rientro + '}\n', i);
  if (fine < 0) return null;
  return testo.slice(inizioRiga, fine + rientro.length + 2).split('\n').map(r => r.slice(rientro.length)).join('\n');
}
// Una riga "const nome = ...;".
const costante = (testo, nome) => { const m = testo.match(new RegExp('^\\s*const ' + nome + ' = .*$', 'm')); return m ? m[0].trim() : null; };

let fail = 0;
const ok = (c, t) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + t); };
const COPIE = {
  'sync-portali': { funzioni: ['linkValido', 'leggiIcs', 'pianoSync'], aiuti: ['pad2', 'toDate', 'fmtISO', 'addDays', 'diffDays', 'itDate'] },
  'checkin': { funzioni: ['normNome', 'schedinaRiga', 'ckTipi', 'ckAperto', 'ckPulisci'], aiuti: ['pad2', 'toDate', 'fmtISO', 'addDays', 'diffDays', 'itDate', 'SPECIALI', 'normDoc', 'fisso', 'CAPI', 'CK_MAX', 'ckCodice'] },
  /* posta: il testo e l'oggetto dell'email alla lavanderia, e come si leggono le impostazioni per mandarla. */
  'posta': { funzioni: ['mgMessaggio', 'mgOggetto', 'mgPosta', 'mgContatto'], aiuti: ['pad2', 'toDate', 'fmtISO', 'addDays', 'dow', 'MESI_PREZZI', 'MG_GIORNI', 'mgGiorno', 'mgNetto', 'mgNum', 'mgData', 'mgEmail'] },
};
for (const [nome, c] of Object.entries(COPIE)) {
  const srv = server(nome);
  for (const n of c.funzioni) {
    const a = funzione(app, n), b = funzione(srv, n);
    ok(a && b && a === b, nome + ', funzione ' + n + ': uguale nell\'app e nel server');
  }
  for (const n of c.aiuti) {
    const a = costante(app, n), b = costante(srv, n);
    ok(a && b && a === b, nome + ', aiuto ' + n + ': uguale nell\'app e nel server');
  }
}
// Il numero che compone il pulsante «Chiama» della chat: la pagina degli ospiti ne ha una copia, il gestionale la usa per l'anteprima.
{
  const chat = fs.readFileSync(path.join(__dirname, '..', 'src', 'chat', 'js', '20-pagina.js'), 'utf8');
  const a = funzione(app, 'numeroDaChiamare'), b = funzione(chat, 'numeroDaChiamare');
  ok(a && b && a === b, 'chat, numeroDaChiamare: uguale nel gestionale e nella pagina degli ospiti');
}
// Le regole dell'assistente (attivo, qualità, limite al giorno) si leggono in due posti: nell'app (astRegole) e nella funzione (regole).
// Non sono una copia dello stesso testo, ma devono dare lo stesso risultato: altrimenti lo schermo dice una cosa e il server ne fa un'altra.
{
  const js = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '695-assistente.js'), 'utf8'), ts = server('assistente');
  const inApp = new Function('S', costante(js, 'AST_MODELLI') + '\n' + funzione(js, 'astRegole') + '\nreturn astRegole;')({ d: { impostazioni: {} } });
  const nelServer = new Function(costante(ts, 'MODELLI') + '\n' + funzione(ts, 'regole') + '\nreturn regole;')();
  const casi = [undefined, null, {}, { attivo: true }, { attivo: 'true' }, { attivo: 1 }, { modello: 'claude-haiku-5-5' }, { modello: 'claude-sonnet-5-5' }, { modello: 'gpt' }, { modello: '' }];
  for (const m of [undefined, null, '', ' ', 0, '0', -1, -3, 0.5, 1, 1.9, '1', 40, '40', 150, 2000, 2001, 5000, 99999, 'tanti', NaN, Infinity, true, [3], {}]) casi.push({ attivo: true, modello: 'claude-opus-5-5', maxGiorno: m });
  const diversi = casi.filter(c => JSON.stringify(inApp(c)) !== JSON.stringify(nelServer(c)));
  ok(!diversi.length, 'assistente: le regole (accensione, qualità, limite al giorno) danno lo stesso risultato nell\'app e nel server, su ' + casi.length + ' casi' + (diversi.length ? ': diversi ' + JSON.stringify(diversi.slice(0, 3)) : ''));
  ok(inApp({ maxGiorno: 0 }).maxGiorno === 150 && nelServer({ maxGiorno: -3 }).maxGiorno === 150 && nelServer({ maxGiorno: 40 }).maxGiorno === 40, 'assistente: un limite vuoto, a zero o negativo vale quello di partenza, 150');
}
console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
process.exit(fail ? 1 : 0);
