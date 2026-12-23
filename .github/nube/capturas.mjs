/* Baterías C1-C7 del recibo 30/31 contra la publicada, cuatro a la vez. SPEC = nombre del lote. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawn, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), RAIZ = process.cwd(); fs.mkdirSync(SAL, { recursive: true });
const saca = (sha, d) => { const p = path.join(T, d); fs.mkdirSync(p, { recursive: true }); execSync(`git archive ${sha} | tar -x -C ${p}`, { shell: "/bin/bash" }); return p; };
const PUB = saca("eafaae5f9", "b"), W = path.join(T, "wt"); fs.existsSync(W) || fs.symlinkSync(RAIZ, W);
const M1 = process.env.SPEC === "reglas";
// Control: la candidata sin el arreglo del vaivén. C3 tiene que caer.
const SIN = path.join(T, "sin");
if (!M1) { execSync(`mkdir -p ${SIN} && cp -r src scripts public package.json ${SIN}/`, { shell: "/bin/bash" });
  const f = SIN + "/src/modules/08-motor-bank.js"; let t = fs.readFileSync(f, "utf8");
  for (const [de, a] of [["||fixedMarcaDeAlLado(s,e,y,m,today)&&fixedPaymentCruces(s,e,y,m).length)return e;", ")return e;"], ["||!fixedPaymentCruces(state,e,y,m).length)next=", "||true)next="]]) { if (t.split(de).length !== 2) throw Error("ancla del control"); t = t.replace(de, a); }
  fs.writeFileSync(f, t); }
if (M1) { fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  fs.writeFileSync("tests/_peso.mjs", fs.readFileSync("tests/presupuesto-rendimiento.test.mjs", "utf8").replace(/^  const kb = \(b\).*$/m, "  const kb = (b) => String(b);")); }
const b = (n, ...a) => [n, [path.join(AQ, a[0] + ".mjs"), ...a.slice(1)]], t = (n, f, env) => [n, ["tests/" + f + ".mjs"], env];
const LOTES = {
  reglas: [t("mutantes", "recibo-30-31.test"), t("historias", "recibo-30-31.test", { AELY_SOLO_CASOS: "1", AELY_HISTORIAS: "20000" }), t("peso", "_peso"), t("pago", "fixed-payment-state.test"), b("c1", "c1"), b("c2a", "c2", 4000, 1), b("c2b", "c2", 4000, 4001), b("c2c", "c2", 4000, 8001), b("c7", "c7"), ["lim3", [path.join(AQ, "lim3.mjs"), T]]],
  tiempo: [b("c4", "c4"), b("c3a", "c3", 2000, 1), b("c3b", "c3", 2000, 2001), b("c5-1", "c5", 1, 4), b("c5-2", "c5", 2, 4), [...b("control", "c3", 800, 1100), { CAND: SIN }]],
  tiempo2: [b("c3c", "c3", 2000, 4001), b("c3d", "c3", 2000, 6001), b("c5-3", "c5", 3, 4), b("c5-4", "c5", 4, 4)] };
const cola = LOTES[process.env.SPEC].slice(), res = []; let mal = 0;
const uno = ([n, args, env]) => new Promise(ok => { const t0 = Date.now(), f = fs.createWriteStream(path.join(SAL, n + ".txt")), c = spawn("node", args, { env: { ...process.env, TZ: "Europe/Madrid", CAND: RAIZ, PUB, ...env } });
  c.stdout.pipe(f, { end: false }); c.stderr.pipe(f, { end: false }); c.on("close", e => { f.end(); const l = `${n} EXIT ${e} ${Math.round((Date.now() - t0) / 1000)}s`; res.push(l); console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n");
    if (/^control/.test(n) ? e === 0 : e !== 0) mal++; ok(); }); });
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
if (M1) { fs.rmSync("tests/_peso.mjs"); fs.copyFileSync(T + "/min.html", "public/index.html"); }
process.exit(mal ? 1 : 0);
