import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
let mal = 0, txt = "";
for (const f of ["beta-rapida", "relevant-tests"]) { const r = spawnSync("node", ["tests/" + f + ".test.mjs"], { encoding: "utf8" }); txt += `== ${f} ${r.status}\n${(r.stdout + r.stderr).slice(-3000)}\n`; mal += r.status ? 1 : 0; }
fs.writeFileSync(path.join(process.argv[2], "unit.txt"), txt); process.exit(mal ? 1 : 0);
