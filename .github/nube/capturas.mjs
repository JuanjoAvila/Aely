/* Recibo a mano: la tabla entera y las baterías C1, C2, C3, C4 y C7 contra la publicada, cuatro a la vez. SPEC = nombre del lote. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawn, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), L = process.env.SPEC, SH = { shell: "/bin/bash" }; fs.mkdirSync(SAL, { recursive: true });
const saca = (sha, d) => { const p = path.join(T, d); fs.mkdirSync(p, { recursive: true }); execSync(`git archive ${sha} src scripts tests public package.json | tar -x -C ${p}`, SH); return p; };
const PUB = saca("2ed38bcc8", "pub"), P330 = L === "conv" ? saca("ffed72100", "p330") : "", CAND = saca("HEAD", "cand"); console.log("src de la candidata", execSync("git rev-parse HEAD:src").toString().trim());
for (const d of [PUB, CAND]) for (const f of fs.readdirSync(AQ)) if (/^chatin-/.test(f)) fs.copyFileSync(path.join(AQ, f), path.join(d, "tests", f));
const n = (q, f, args = [], env = {}) => [q, "node", [path.join(AQ, f + ".mjs"), PUB, CAND, ...args.map(String)], env];
const ch = ["59-account", "65-historical", "75-merge", "75-pending", "78-cap"].flatMap(t => [["ch-pub-" + t, "node", [`${PUB}/tests/chatin-${t}.mjs`], {}], ["ch-fin-" + t, "node", [`${CAND}/tests/chatin-${t}.mjs`], {}]]);
const mut = (f, k, de = 0) => Array.from({ length: 4 }, (_, j) => j + de).map(i => [`${f}-${i}`, "python3", [path.join(AQ, f + ".py.mjs"), saca("HEAD", f + i), String(i), String(k)], {}]);
const LOTES = {
  bat1: () => [n("tope", "tope"), n("c1", "bat", ["c1"]), n("c2a", "bat", ["c2", 8000]), n("c2b", "bat", ["c2", 8000, 1234]), n("c2c", "bat", ["c2", 8000, 5555]), n("c2d", "bat", ["c2", 8000, 77]), n("c7", "bat", ["c7"]), n("c3-0", "bat", ["c3", 0]),
    n("lim", "lim", ["x"]), n("sinv", "sinv", ["x"]), n("red", "red", ["x"]), n("red3-contestado", "red3", ["x"]), n("red3-pendiente", "red3", ["x"], { PEND: "1" }),
    n("n6480", "matriz"), n("dosb2", "dosb2"), n("n50", "tabla-rc"), n("n64", "t107"), n("n63", "t63"), n("union16", "union"), n("ida", "ida335"), ...ch],
  medida: () => [n("tope2", "tope2"), n("c7b", "bat7", ["c7"])],
  bat2a: () => [498, 499, 500].map(k => n("c3-" + k, "bat", ["c3", k])), bat2b: () => [...[0, 498, 499, 500].map(k => n("c4-" + k, "bat", ["c4", k], { PASO: "23" }))],
  cifra: () => [499, 498, 497, 500, 496, 495, 494, 0].map(k => n("cifra-" + k, "cifra", [k])),
  solo: () => [...[498, 499, 500].flatMap(k => [n("solo1-" + k, "solo", [k, 1]), n("solo5-" + k, "solo", [k, 5])]), ...[490, 495, 496, 497].map(k => n("solo5-" + k, "solo", [k, 5])), ...[0, 494, 495, 496, 497, 498, 499, 500].map(k => n("solo2-" + k, "solo", [k]))],
  decision: () => [0, 497, 498, 499, 500].map(k => n("decision-" + k, "decision", [k])),
  conv: () => [499, 503, 498, 0].flatMap(k => [["conv338-" + k, "node", [path.join(AQ, "conv.mjs"), PUB, CAND, "338", String(k)], {}], ["conv330-" + k, "node", [path.join(AQ, "conv.mjs"), P330, CAND, "330", String(k)], {}]]),
  antes: () => ["gemelo", "datos", "moviles", "calendario", "topes"].map(f => ["antes-" + f, "node", [path.join(AQ, "antes.mjs"), "--base", PUB, "--nueva", CAND, "--todo", "--solo", f], {}]),
  mut167: () => mut("mut167", 4),
  mut107a: () => mut("mut107", 8, 0), mut107b: () => mut("mut107", 8, 4), mut116: () => mut("mut116", 4),
  node: () => { fs.copyFileSync(T + "/legible/index.html", "public/index.html"); fs.copyFileSync(T + "/legible/sw.js", "public/sw.js");
    const re = /^(recibo|gemel|ob-|merge-expenses|refund|tr-|versiones-gasto|compras-ident|limite|plan-|fin[01]|fixed|hist-import|notas-sin|dinero|expense-id|persist-commit|pareja-nomina|source-action-recibo|gastos-|f937|reserva-dinero|cuenta|i18n|security|relevant|sync-manual|f116|pr297|metas-dinero|inicio-deps-ajustes|presupuesto-rendimiento)/;
    return [["syntax", "npm", ["run", "-s", "test:syntax"], {}], ...fs.readdirSync("tests").filter(f => /\.test\.mjs$/.test(f) && re.test(f)).map(f => [f.replace(".test.mjs", ""), "node", ["--test", "--test-reporter=tap", "tests/" + f], {}])]; } };
const cola = LOTES[L](); let mal = 0;
const uno = ([q, cmd, args, env]) => new Promise(ok => { const t0 = Date.now(), f = fs.createWriteStream(path.join(SAL, q + ".txt")), c = spawn(cmd, args, { env: { ...process.env, TZ: "Europe/Madrid", ...env } });
  c.stdout.pipe(f, { end: false }); c.stderr.pipe(f, { end: false }); c.on("close", e => { const l = `${q} EXIT ${e} ${Math.round((Date.now() - t0) / 1000)}s`; f.end("EXIT " + e + "\n"); console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n"); if (e !== 0) mal++; ok(); }); });
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
if (L === "node") fs.copyFileSync(T + "/min.html", "public/index.html");
process.exit(mal ? 1 : 0);
