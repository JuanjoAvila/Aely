import fs from "node:fs"; import { spawnSync } from "node:child_process";
const SAL = process.argv[2]; let mal = 0; fs.mkdirSync(SAL, { recursive: true });
for (const f of ["auth-disposal", "auth-disposal-fit"]) { const r = spawnSync("node", [`tests/${f}.test.mjs`], { encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status) { mal = 1; console.log(r.stdout.slice(-2500), r.stderr.slice(-2500)); } const s = `${f} EXIT ${r.status}`; console.log(s); fs.appendFileSync(SAL + "/salida.txt", s + "\n"); }
process.exit(mal);
