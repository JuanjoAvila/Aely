/* f147, recibo de nombre corto: antes.mjs entero contra la publicada y contra la base, mutantes y pruebas de Node. SPEC = lote. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawn, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), L = process.env.SPEC, SH = { shell: "/bin/bash" }, guarda = path.join(T, "sal"); fs.mkdirSync(guarda, { recursive: true });
const saca = (sha, d) => { const p = path.join(T, d); fs.mkdirSync(p, { recursive: true }); execSync(`git archive ${sha} src scripts tests public package.json | tar -x -C ${p}`, SH); return p; };
const antes = (base, q) => [q, "node", [path.join(AQ, "antes.mjs"), "--base", base, "--nueva", saca("HEAD", "cand"), "--todo"]];
console.log("src de la candidata", execSync("git rev-parse HEAD:src").toString().trim());
const LOTES = {
  bat337: () => [antes(saca("eafaae5f9", "pub"), "antes-337")],
  // La base no está subida: es la candidata con el cambio deshecho, y se comprueba su huella.
  bat52: () => { const p = saca("HEAD", "b52"); execSync(`git init -q . && git apply ${path.join(AQ, "base52.patch.mjs")}`, { ...SH, cwd: p }); const h = execSync("git hash-object --no-filters src/modules/08-motor-bank.js", { cwd: p }).toString().trim(); console.log("motor de la base", h); if (h !== "6ffcb926e178b8a5876980bbb72afe43ac9a5def") throw Error("la base no es 52e56c2e6"); return [antes(p, "antes-52e56c2e6")]; },
  mut: () => [0, 1, 2, 3].map(i => ["mut-" + i, "python3", [path.join(AQ, "mut147.py.mjs"), saca("HEAD", "mut" + i), String(i), "4"]]),
  node: () => { fs.copyFileSync(T + "/legible/index.html", "public/index.html"); fs.copyFileSync(T + "/legible/sw.js", "public/sw.js");
    const re = /^(recibo|gemel|ob-|merge-expenses|refund|tr-|versiones-gasto|compras-ident|limite|plan-|fin[01]|fixed|hist-import|notas-sin|dinero|expense-id|persist-commit|pareja-nomina|source-action-recibo|gastos-|f937|reserva-dinero|cuenta|i18n|security|relevant|sync-manual|f116|pr297|metas-dinero|inicio-deps-ajustes|presupuesto-rendimiento)/;
    return [["syntax", "npm", ["run", "-s", "test:syntax"]], ...fs.readdirSync("tests").filter(f => /\.test\.mjs$/.test(f) && re.test(f)).map(f => [f.replace(".test.mjs", ""), "node", ["--test", "--test-reporter=tap", "tests/" + f]])]; } };
const cola = LOTES[L](); let mal = 0;
const uno = ([q, cmd, args]) => new Promise(ok => { const t0 = Date.now(), f = fs.createWriteStream(path.join(guarda, q + ".txt")), c = spawn(cmd, args, { env: { ...process.env, TZ: "Europe/Madrid" } });
  c.stdout.pipe(f, { end: false }); c.stderr.pipe(f, { end: false }); c.on("close", e => { const l = `${q} EXIT ${e} ${Math.round((Date.now() - t0) / 1000)}s`; f.end("EXIT " + e + "\n"); console.log(l); fs.appendFileSync(path.join(guarda, "resumen.txt"), l + "\n"); if (e !== 0) mal++; ok(); }); });
await Promise.all([0, 1, 2, 3].map(async () => { while (cola.length) await uno(cola.shift()); }));
if (L === "node") fs.copyFileSync(T + "/min.html", "public/index.html");
fs.mkdirSync(SAL, { recursive: true }); for (const f of fs.readdirSync(guarda)) fs.copyFileSync(path.join(guarda, f), path.join(SAL, f));
process.exit(mal ? 1 : 0);
