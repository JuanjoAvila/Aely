// Unitarias que en el PC no llegaron a acabar, mas las propias de la pieza. En trozos a la vez.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const sal = process.argv[2]; mkdirSync(sal, { recursive: true });
const lista = ['auth-disposal-fit','beta-veredictos','pull-historico-entero','sync-memoria','inicio-v42','bank-download-incomplete','payment-evidence-ui','recibos-husos','retirada-bancaria','refund-polarity','chat-ardilla','mes-recibo','mes-recibo-superficies','dia-uno-madrid','fin04-plan-three-way','auth-disposal','relevant-tests'];
let mal = 0; const cola = lista.slice(), res = [];
const una = (n) => new Promise((ok) => {
  const t0 = Date.now(), p = spawn(process.execPath, ['tests/' + n + '.test.mjs']); let o = '';
  p.stdout.on('data', (d) => o += d); p.stderr.on('data', (d) => o += d);
  const lim = setTimeout(() => { o += '\nCORTADA a los 15 min'; p.kill('SIGKILL'); }, 900000);
  p.on('close', (c) => { clearTimeout(lim); writeFileSync(sal + '/' + n + '.txt', o); if (c !== 0) mal++; const l = (c === 0 ? 'VERDE ' : 'ROJA ') + n + ' ' + Math.round((Date.now() - t0) / 1000) + 's'; res.push(l); console.log(l); ok(); });
});
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await una(cola.shift()); }));
writeFileSync(sal + '/resumen.txt', res.join('\n')); process.exit(mal ? 1 : 0);
