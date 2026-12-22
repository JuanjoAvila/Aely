// Compila ya hecho por el paso Build: pasa las Node y devuelve public/ para commitearlo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const out = process.argv[2]; fs.mkdirSync(out + "/node", { recursive: true });
let mal = 0;
const corre = (n, a) => { const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1e8 });
  fs.writeFileSync(`${out}/node/${n}.txt`, (r.stdout || "") + (r.stderr || "") + "\nEXIT " + r.status);
  console.log("NODE", n, r.status); if (r.status !== 0) { mal++; console.log(((r.stdout || "") + (r.stderr || "")).slice(-1500)); } };
corre("lista-rapida", ["scripts/beta-rapida.mjs", "--base", "58254094bc073f55b98178443e8170ca4572631a"]);
corre("check-syntax", ["scripts/check-syntax.mjs"]);
for (const t of "beta-rapida ci-base-verde docs-frescura presupuesto-rendimiento release-notes-max relevant-tests i18n-keys security despensa plan-reparto month-budget-stats reserva-dinero widget-coherente backup-snapshot persist-commit state-merge-3way pull-sin-cambios merge-expenses-cloud goals-three-way pr297-r2-plan-sync fin04-plan-three-way recibo-invariante auth-disposal auth-disposal-fit backclose-history beta-veredictos".split(" "))
  corre(t, [`tests/${t}.test.mjs`]);
fs.writeFileSync(out + "/cambios.txt", spawnSync("git", ["status", "--short"], { encoding: "utf8" }).stdout);
const f = spawnSync("git", ["ls-files", "-m", "-o", "--exclude-standard", "public"], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
for (const x of f) { fs.mkdirSync(out + "/" + x.replace(/\/[^/]*$/, ""), { recursive: true }); fs.copyFileSync(x, out + "/" + x); }
console.log("public cambiado:", f.join(" ")); process.exit(mal ? 1 : 0);
