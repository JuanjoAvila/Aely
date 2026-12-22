// Rojo A (modo-pruebas «activate»): la misma prueba, muchas veces, en base y final con la prueba de antes, y en final con la de ahora. Dice que tabla era cada escritura con reduceMotion.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const sh = (c) => execFileSync("bash", ["-c", c], { stdio: "inherit" });
sh("npx playwright install chromium --with-deps");
const B = "2e4e3431aece0d5dde39b6d10d62902d8fb09f07", V = "68205d305";
sh(`D=$PWD/../w-base; git fetch -q --depth=1 origin ${B} && git worktree add --detach $D FETCH_HEAD && ln -s $PWD/node_modules $D/node_modules && ! grep -q mcl-abre $D/public/index.html && echo BASE-PUESTA`);
const base = path.resolve("../w-base"), S = "e2e/modo-pruebas.spec.mjs", ahora = fs.readFileSync(S, "utf8"), antes = ahora.replace("e.table==='app_state'&&e.payload?.data?.settings?.reduceMotion===true)).toBe(false)", "e.payload?.data?.settings?.reduceMotion===true)).toBe(false)");
if (antes === ahora) throw new Error("la prueba de antes no sale");
const pasa = (n, cwd, texto, rep) => {
  fs.writeFileSync(path.join(cwd, S), texto);
  const r = spawnSync("npx", ["playwright", "test", S, "-g", "window fence Settings activate", "--workers=4", "--retries=0", "--repeat-each=" + rep, "--output=tr-" + n], { cwd, encoding: "utf8", maxBuffer: 1e8 });
  fs.writeFileSync(`${sal}/${n}.txt`, r.stdout + r.stderr);
  const tablas = {};
  for (const d of fs.readdirSync(path.join(cwd, "tr-" + n))) { const f = path.join(cwd, "tr-" + n, d, "whole-window.json"); if (!fs.existsSync(f)) continue; const j = JSON.parse(fs.readFileSync(f)), c = j.events.find((e) => e.kind === "confirm" && e.boot === 1);
    for (const e of j.events) if (e.kind === "write" && e.boot === 1 && e.payload?.data?.settings?.reduceMotion === true) { const k = `${c ? "pasa" : "ROJO"} ${e.table} seed=${e.hasSeed} flag=${e.flag}`; tablas[k] = (tablas[k] || 0) + 1; } }
  console.log("EXIT " + n, r.status, (r.stdout.match(/^\s*\d+ (passed|failed).*$/gm) || []).join(" "), JSON.stringify(tablas)); return r.status; };
pasa("base-antes", base, antes, 40); pasa("final-antes", process.cwd(), antes, 40);
process.exitCode = pasa("final-ahora", process.cwd(), ahora, 40);
