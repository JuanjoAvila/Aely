// Bateria de dinero (antes.mjs --todo) contra la beta de la que sale la ardilla (4.26.351, como parche: aun no esta en GitHub). Datos inventados. No toca public/.
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execSync } from "node:child_process";
const S = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SH = { shell: "/bin/bash" }; fs.mkdirSync(S, { recursive: true });
const di = l => { console.log(l); fs.appendFileSync(path.join(S, "salida.txt"), l + "\n"); };
const { default: PARCHE, src: SRC } = await import("./base-351.mjs");
for (const n of ["base", "nueva"]) execSync("mkdir -p " + T + "/" + n + " && git archive HEAD src scripts tests public package.json VERSION | tar -x -C " + T + "/" + n, SH);
execSync("git init -q . && git apply --whitespace=nowarn - && git add src", { ...SH, cwd: T + "/base", input: PARCHE, maxBuffer: 1 << 28 });
const h = execSync("git write-tree --prefix=src/", { ...SH, cwd: T + "/base" }).toString().trim(); di("LA BASE ES LA 351: " + (h === SRC ? "si" : "NO " + h)); if (h !== SRC) process.exit(1);
di("VERSION base " + fs.readFileSync(T + "/base/VERSION", "utf8").trim() + " nueva " + fs.readFileSync(T + "/nueva/VERSION", "utf8").trim());
di("src distintos: " + spawnSync("diff", ["-rq", T + "/base/src", T + "/nueva/src"], { encoding: "utf8" }).stdout.trim().replace(/\n/g, " ; "));
const r = spawnSync("node", [path.resolve(".github/nube/antes.mjs"), "--base", T + "/base", "--nueva", T + "/nueva", "--todo"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, TZ: "Europe/Madrid" } });
const t = (r.stdout || "") + (r.stderr || ""); fs.writeFileSync(path.join(S, "antes.txt"), t + "\nEXIT " + r.status + "\n"); console.log(t.slice(-6000)); di("antes EXIT " + r.status + " (toca 0)");
process.exit(r.status === 0 ? 0 : 1);
