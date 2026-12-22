// beta-sources: 1/8 2/8 a la vez, cada trozo en su copia del arbol (los dos escriben public/index.html)
import { spawn, execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const corre = (o, a, m) => execFileSync(o, a, { stdio: "inherit", ...m });
const N = ["1/8","2/8"];
const uno = (t) => new Promise((ok) => {
  const d = path.resolve("..", "trozo-" + t.replace("/", "-")); corre("git", ["worktree", "add", "--detach", d, "HEAD"]);
  corre("cp", ["-r", "node_modules", d + "/node_modules"]); fs.rmSync(d + "/.github/workflows/nube.yml"); fs.rmSync(d + "/.github/nube", { recursive: true });
  const t314 = d + "/tests/beta-sources.test.mjs"; fs.writeFileSync(t314, fs.readFileSync(t314, "utf8").replace(/sourceRama314=sourceAt\("[0-9a-f]+"\)/, 'sourceRama314=sourceAt("HEAD")')); // el commit de verdad aun no esta en GitHub; HEAD lleva los mismos ficheros
  const f = path.join(sal, "beta-sources-" + t.replace("/", "-") + ".txt"), s = fs.openSync(f, "w"), ya = Date.now();
  spawn(process.execPath, ["scripts/run-tests.mjs", "--part", "beta-sources", "--shard", t], { cwd: d, stdio: ["ignore", s, s] })
    .on("close", (c) => { const l = "EXIT beta-sources " + t + " " + c + " (" + Math.round((Date.now() - ya) / 1000) + " s)"; console.log(l); if (c) console.log(fs.readFileSync(f, "utf8").slice(-6000)); ok([l, c]); });
});
const R = await Promise.all(N.map(uno)); fs.writeFileSync(path.join(sal, "trozos.txt"), R.map((r) => r[0]).join("\n") + "\n"); process.exit(R.some((r) => r[1]) ? 1 : 0);
