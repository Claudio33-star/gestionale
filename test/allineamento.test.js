// La funzione del server contiene una copia di alcune funzioni dell'app (lettura dei calendari e decisione su
// cosa creare o annullare): il server non può caricare i file dell'app. Questa prova controlla che le due copie
// siano identiche: se ne cambi una, cambia anche l'altra.
// Uso: node test/allineamento.test.js
const fs = require('fs'), path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', '00-logica.js'), 'utf8');
const srv = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'sync-portali', 'index.ts'), 'utf8');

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
for (const n of ['linkValido', 'leggiIcs', 'pianoSync']) {
  const a = funzione(app, n), b = funzione(srv, n);
  ok(a && b && a === b, 'funzione ' + n + ': uguale nell\'app e nel server');
}
for (const n of ['pad2', 'toDate', 'fmtISO', 'addDays', 'diffDays', 'itDate']) {
  const a = costante(app, n), b = costante(srv, n);
  ok(a && b && a === b, 'aiuto ' + n + ': uguale nell\'app e nel server');
}
console.log(fail ? fail + ' FALLITI' : 'TUTTO OK');
process.exit(fail ? 1 : 0);
