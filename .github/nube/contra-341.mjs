/* antes.mjs --todo y f174 contra la 341, que se saca de la rama temporal nube-b341. Datos inventados. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, AQ = path.resolve(".github/nube"), SH = { shell: "/bin/bash" };
const di = l => { console.log(l); fs.appendFileSync(path.join(SAL, "salida.txt"), l + "\n"); };
const saca = (r, d) => { const p = path.join(T, d); fs.mkdirSync(p, { recursive: true }); execSync(`git archive ${r} src scripts tests public package.json VERSION | tar -x -C ${p}`, SH); return p; };
const arb = r => execSync(`git rev-parse ${r}:src ${r}:public`).toString().trim().split("\n").join(" "), B = "origin/claude/nube-b341";
di("base " + arb(B)); di("nueva " + arb("HEAD"));
if (arb(B) !== "08b10bfb05473e67a0f78ec2fcf9197d620e69c8 06a27578596d59ccaa55c3bbfae39761a12493cc") { di("la base NO es la 957ccdaf9"); process.exit(2); }
const V = saca(B, "p341"), N = saca("HEAD", "p343"); let mal = 0;
const corre = (q, a, toca) => { const r = spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid" } }); fs.writeFileSync(path.join(SAL, q + ".txt"), r.stdout + r.stderr + "\nEXIT " + r.status + "\n");
  console.log((r.stdout + r.stderr).slice(-3500)); di(q + " EXIT " + r.status + " (toca " + toca + ")"); if (r.status !== toca) mal++; };
if (process.env.SPEC === "antes") corre("antes", [AQ + "/antes.mjs", "--base", V, "--nueva", N, "--todo"], 0);
else { corre("f174-F343-343", [AQ + "/f174.mjs", "F:" + N + "/public", N + "/public"], 0); corre("f174-343-343", [AQ + "/f174.mjs", N + "/public", N + "/public"], 0); corre("f174-F341-341", [AQ + "/f174.mjs", "F:" + V + "/public", V + "/public"], 1); }
process.exitCode = mal ? 1 : 0;
