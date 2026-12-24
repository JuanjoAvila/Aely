// Unitarias que en el PC no llegaron a acabar, mas las propias de la pieza. En trozos a la vez.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const sal = process.argv[2]; mkdirSync(sal, { recursive: true });
const lista = ['beta-veredictos','pull-historico-entero','inicio-v42','bank-download-incomplete','retirada-bancaria','fin04-plan-three-way'];
// Estas leen la pagina legible: se pone la del commit y al final vuelve la minificada.
const min = readFileSync('public/index.html'); writeFileSync('public/index.html', execFileSync('git', ['show', 'HEAD:public/index.html'], { maxBuffer: 1 << 28 }));
let mal = 0; const cola = lista.slice(), res = [];
const una = (n) => new Promise((ok) => {
  const t0 = Date.now(), p = spawn(process.execPath, ['tests/' + n + '.test.mjs']); let o = '';
  p.stdout.on('data', (d) => o += d); p.stderr.on('data', (d) => o += d);
  const lim = setTimeout(() => { o += '\nCORTADA a los 15 min'; p.kill('SIGKILL'); }, 900000);
  p.on('close', (c) => { clearTimeout(lim); writeFileSync(sal + '/' + n + '.txt', o); if (c !== 0) mal++; const l = (c === 0 ? 'VERDE ' : 'ROJA ') + n + ' ' + Math.round((Date.now() - t0) / 1000) + 's'; res.push(l); console.log(l); ok(); });
});
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await una(cola.shift()); }));
writeFileSync('public/index.html', min); writeFileSync(sal + '/resumen.txt', res.join('\n')); process.exit(mal ? 1 : 0);
