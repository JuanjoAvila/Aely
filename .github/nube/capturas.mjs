// unit: 1/3 2/3 3/3 a la vez, cada trozo en su copia del arbol (los dos escriben public/index.html)
import { spawn, execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const corre = (o, a, m) => execFileSync(o, a, { stdio: "inherit", ...m });
corre("sudo", ["npm", "install", "-g", "deno@2.9.9"]); // fija: la 2.9.10 salio el 22/12 a las 16:18 y su paquete de Linux llego despues; con «deno@2» el run 51093955456 murio al instalar, sin correr una prueba
const N = ["1/3","2/3","3/3"];
const uno = (t) => new Promise((ok) => {
  const d = path.resolve("..", "trozo-" + t.replace("/", "-")); corre("git", ["worktree", "add", "--detach", d, "HEAD"]);
  corre("cp", ["-r", "node_modules", d + "/node_modules"]); fs.rmSync(d + "/.github/workflows/nube.yml"); fs.rmSync(d + "/.github/nube", { recursive: true });
  const f = path.join(sal, "unit-" + t.replace("/", "-") + ".txt"), s = fs.openSync(f, "w"), ya = Date.now();
  spawn(process.execPath, ["scripts/run-tests.mjs", "--part", "unit", "--shard", t], { cwd: d, stdio: ["ignore", s, s] })
    .on("close", (c) => { const l = "EXIT unit " + t + " " + c + " (" + Math.round((Date.now() - ya) / 1000) + " s)"; console.log(l); if (c) console.log(fs.readFileSync(f, "utf8").slice(-6000)); ok([l, c]); });
});
const R = await Promise.all(N.map(uno)); fs.writeFileSync(path.join(sal, "trozos.txt"), R.map((r) => r[0]).join("\n") + "\n"); process.exit(R.some((r) => r[1]) ? 1 : 0);
