/* Baterías C1-C7 del recibo 30/31 contra la publicada, cuatro a la vez. SPEC = nombre del lote. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawn, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), RAIZ = process.cwd(); fs.mkdirSync(SAL, { recursive: true });
const saca = (sha, d) => { const p = path.join(T, d); fs.mkdirSync(p, { recursive: true }); execSync(`git archive ${sha} | tar -x -C ${p}`, { shell: "/bin/bash" }); return p; };
const PUB = saca("eafaae5f9", "b"), W = path.join(T, "wt"); fs.existsSync(W) || fs.symlinkSync(RAIZ, W);
const M1 = process.env.SPEC === "reglas", P331 = M1 ? 0 : saca("0604fac51", "m1"), P332 = M1 ? 0 : saca("bff4cdffe", "m2");
if (M1) { fs.copyFileSync(T + "/legible/index.html", "public/index.html");
  fs.writeFileSync("tests/_peso.mjs", fs.readFileSync("tests/presupuesto-rendimiento.test.mjs", "utf8").replace(/^  const kb = \(b\).*$/m, "  const kb = (b) => String(b);")); }
const b = (n, ...a) => [n, [path.join(AQ, a[0] + ".mjs"), ...a.slice(1)]], t = (n, f, env) => [n, ["tests/" + f + ".mjs"], env];
const LOTES = {
  reglas: [t("mutantes", "recibo-30-31.test"), t("historias", "recibo-30-31.test", { AELY_SOLO_CASOS: "1", AELY_HISTORIAS: "20000" }), t("peso", "_peso"), b("c1", "c1"), b("c2a", "c2", 4000, 1), b("c2b", "c2", 4000, 4001), b("c2c", "c2", 4000, 8001), b("c7", "c7"), ["lim3", [path.join(AQ, "lim3.mjs"), T]]],
  tiempo: [b("c4", "c4"), b("c3a", "c3", 2000, 1), b("c3b", "c3", 2000, 2001), b("c3c", "c3", 2000, 4001), ...[1, 2, 3, 4].map(i => b("c5-" + i, "c5", i, 4)), [...b("control1", "c3", 800, 1), { CAND: P331 }], [...b("control2", "c3", 800, 1), { CAND: P332 }]] };
const cola = LOTES[process.env.SPEC].slice(), res = []; let mal = 0;
const uno = ([n, args, env]) => new Promise(ok => { const t0 = Date.now(), f = fs.createWriteStream(path.join(SAL, n + ".txt")), c = spawn("node", args, { env: { ...process.env, TZ: "Europe/Madrid", CAND: RAIZ, PUB, ...env } });
  c.stdout.pipe(f, { end: false }); c.stderr.pipe(f, { end: false }); c.on("close", e => { f.end(); const l = `${n} EXIT ${e} ${Math.round((Date.now() - t0) / 1000)}s`; res.push(l); console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n");
    if (/^control/.test(n) ? e === 0 : e !== 0) mal++; ok(); }); });
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
if (M1) { fs.rmSync("tests/_peso.mjs"); fs.copyFileSync(T + "/min.html", "public/index.html"); }
process.exit(mal ? 1 : 0);
