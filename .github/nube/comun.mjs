/* Saca lo que cambia en public/ tras el build y los bytes exactos del presupuesto. */
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
export function publicYBytes(SAL) {
  const l = execFileSync("git", ["status", "--porcelain", "--", "public"], { encoding: "utf8" }).split("\n").filter(Boolean);
  const inf = l.slice();
  for (const x of l) { const f = x.slice(3); if (!fs.statSync(f).isFile()) continue; const d = path.join(SAL, "pub", f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); }
  const s = fs.readFileSync("tests/presupuesto-rendimiento.test.mjs", "utf8").replace('const kb = (b) => (b / 1024).toFixed(0) + " KB";', 'const kb = (b) => b + " B";');
  fs.writeFileSync("tests/_bytes.mjs", s); const r = spawnSync("node", ["tests/_bytes.mjs"], { encoding: "utf8" }); fs.unlinkSync("tests/_bytes.mjs");
  inf.push(r.stdout + r.stderr);
  for (const t of ["check-syntax", "relevant-tests", "i18n-keys", "security"]) { const f = `tests/${t}.test.mjs`; if (!fs.existsSync(f)) { inf.push(f + " no existe"); continue; } const q = spawnSync("node", [f], { encoding: "utf8" }); inf.push(`${f} EXIT ${q.status}` + (q.status ? "\n" + (q.stdout + q.stderr).slice(-1500) : "")); }
  fs.writeFileSync(path.join(SAL, "informe.txt"), inf.join("\n"));
}
