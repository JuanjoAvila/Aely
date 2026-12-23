/* Pruebas de Node en paralelo con public/ recien construido; cada salida, a su fichero. */
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"); fs.mkdirSync(SAL, { recursive: true });
const cola = [...["5/8","6/8","7/8","8/8"].map(x => ["tests/beta-sources.test.mjs", x]), ["tests/auth-disposal-fit.test.mjs"], ["tests/auth-disposal.test.mjs"]]; let mal = 0;
const uno = ([f, trozo]) => new Promise(r => { const n = path.basename(f, ".test.mjs") + (trozo ? "-" + trozo.replace("/", "de") : ""), t = Date.now(), o = fs.createWriteStream(path.join(SAL, n + ".txt"));
  const p = spawn("node", [f], { env: { ...process.env, TZ: "Europe/Madrid", ...(trozo ? { BETA_SOURCES_SHARD: trozo } : {}) } }); p.stdout.pipe(o, { end: false }); p.stderr.pipe(o, { end: false });
  p.on("close", c => { if (c !== 0) mal++; const l = `${n} EXIT ${c} ${Math.round((Date.now() - t) / 1000)}s`; if (c !== 0 || trozo || true) console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n"); r(); }); });
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
console.log("rojos", mal); process.exit(mal ? 1 : 0);
