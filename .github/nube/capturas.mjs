// Con la prueba ya endurecida, en las dos webs. ¿Falla «el ojo esconde también la cifra de un aviso» por este arreglo, o ya fallaba a ratos? La misma prueba 60 veces con la beta y con el arreglo.
import { spawnSync, execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = path.resolve(process.argv[2]), BASE = "2e4e3431a"; fs.mkdirSync(sal, { recursive: true });
const corre = (o, a, m) => execFileSync(o, a, { stdio: "inherit", ...m });
const sha = execFileSync("git", ["ls-remote", "origin", "refs/heads/beta"], { encoding: "utf8" }).split(/\s/)[0]; if (!sha.startsWith(BASE)) throw new Error("la beta ya no es " + BASE);
const base = path.resolve("..", "base"); corre("git", ["worktree", "add", "--detach", base, sha]);
corre("cp", ["-r", "node_modules", base + "/node_modules"]); fs.copyFileSync("e2e/recibos-prototipo.spec.mjs", base + "/e2e/recibos-prototipo.spec.mjs"); corre(process.execPath, ["scripts/build-app.mjs"], { cwd: base });
const R = [];
for (const [nombre, d] of [["antes", base], ["despues", process.cwd()], ["antes-2", base], ["despues-2", process.cwd()]]) {
  const f = path.join(sal, nombre + ".txt"), s = fs.openSync(f, "w");
  spawnSync("npx", ["playwright", "test", "e2e/recibos-prototipo.spec.mjs", "-g", "aviso que ya está en pantalla", "--repeat-each=60", "--workers=4", "--retries=0", "--reporter=list", "--trace=retain-on-failure", "--output=" + path.join(sal, nombre)], { cwd: d, stdio: ["ignore", s, s] });
  const t = fs.readFileSync(f, "utf8"), l = nombre + ": " + (t.match(/^\s*\d+ (passed|failed).*$/gm) || ["?"]).map((x) => x.trim()).join(" · "); console.log(l); R.push(l);
}
fs.writeFileSync(path.join(sal, "resumen.txt"), R.join("\n") + "\n");
