// Red-vuelve sobre fa2bccc45: tres paquetes construidos como en paq.sh y 8 casos de red.mjs, de 2 en 2. El arbol de esta rama es el de la 399 (5a9a89e83).
import { execSync, spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const SAL = path.resolve(process.argv[2]), AQUI = path.resolve(".github/nube"), T = process.env.RUNNER_TEMP, PK = T + "/pk/", R = process.cwd(); fs.mkdirSync(PK, { recursive: true });
const sh = (c, cwd = R) => execSync(c, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
const V = { 330: "ffed72100", fa2b: "fa2bccc4541a1515f9392cf82298fec293eece88", 399: "HEAD" }; let info = "";
for (const [n, sha] of Object.entries(V)) { const w = `${T}/w-${n}`; sh(`git worktree add --detach ${w} ${sha}`); fs.symlinkSync(R + "/node_modules", w + "/node_modules");
  for (const g of ["build-app", "stamp-version", "minify-html", "csp-sellar"]) console.log(n, g, sh(`node scripts/${g}.mjs`, w).trim().split("\n").pop());
  fs.cpSync(w + "/public", PK + n, { recursive: true }); const h = fs.readFileSync(PK + n + "/index.html", "utf8");
  info += `${n} ${sh("git rev-parse HEAD", w).trim()} ${(h.match(/APP_VERSION: ?"([^"]+)"/) || [])[1]} md5 ${crypto.createHash("md5").update(h).digest("hex")}\n`; }
fs.writeFileSync(SAL + "/paquetes.txt", info); console.log(info);
const casos = ["330_fa2b_index", "330_fa2b_app", "330_fa2b_trozos", "330_fa2b_instala", "330_fa2b_sincopia", "330_fa2b_limpio", "fa2b_399_trozos", "fa2b_399_limpio"];
for (let i = 0; i < casos.length; i += 2) spawnSync(process.execPath, [AQUI + "/tanda.mjs", SAL, String(9410 + i), ...casos.slice(i, i + 2)], { stdio: "inherit", env: { ...process.env, REDV_CL: T + "/w-fa2b", REDV_PK: PK } });
const ex = fs.readFileSync(SAL + "/exits.txt", "utf8"); console.log(ex); process.exit((ex.match(/ EXIT 0 /g) || []).length === casos.length ? 0 : 1);
