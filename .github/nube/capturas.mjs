/* Baterías del calendario de suscripciones contra la publicada, cuatro a la vez. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawn, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), RAIZ = process.cwd(); fs.mkdirSync(SAL, { recursive: true });
const PUB = path.join(T, "pub"); fs.mkdirSync(PUB, { recursive: true }); execSync(`git archive eafaae5f9 | tar -x -C ${PUB}`, { shell: "/bin/bash" });
fs.copyFileSync(T + "/legible/index.html", "public/index.html");
const b = (n, ...a) => [n, [path.join(AQ, a[0] + ".mjs"), ...a.slice(1).map(String)]];
const cola = process.env.SPEC === "mutantes" ? [b("c9-mutantes", "c9", "mutantes"), ...["la cuenta no se mira", "sin cuenta vale", "la retención vale", "un suelto basta", "las parecidas de otra", "el último, sea", "la subida de su cuenta", "la baja no mira", "un parecido suelto", "el viejo por medio", "el mismo día vale", "lo retenido da", "una serie de un", "el parecido suelto entra"].map((q, i) => b("mutante-" + (i + 1), "c6", "mutantes", q))]
  : [["prueba", ["--test", "tests/calendario-subs.test.mjs"]], b("antes", "antes", "--base", PUB, "--nueva", RAIZ, "--todo"), b("c9", "c9"), b("c7", "c7"), b("c8", "c8"), b("c6", "c6"), b("c4", "c4"), b("c135", "c135"),
    b("azar-1", "azar", 6000, 1), b("azar-7", "azar", 6000, 7), ...[11, 12, 13, 14].map(q => b("azar-cuentas-" + q, "azar", 5000, q, "cuentas"))];
let mal = 0;
const uno = ([n, args]) => new Promise(ok => { const t0 = Date.now(), f = fs.createWriteStream(path.join(SAL, n + ".txt")), c = spawn("node", args, { env: { ...process.env, TZ: "Europe/Madrid", CAND: RAIZ, PUB } });
  c.stdout.pipe(f, { end: false }); c.stderr.pipe(f, { end: false }); c.on("close", e => { f.end(); const l = `${n} EXIT ${e} ${Math.round((Date.now() - t0) / 1000)}s`; console.log(l); fs.appendFileSync(path.join(SAL, "resumen.txt"), l + "\n"); if (e !== 0) mal++; ok(); }); });
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
