// inicio-v42-rendimiento: base, arbol anterior al arreglo 6 y final, alternados en la misma maquina. Todas las cifras, no solo si pasa.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const sh = (c) => execFileSync("bash", ["-c", c], { stdio: "inherit" }), D = path.resolve("..", "versiones");
sh(`mkdir -p ${D} && cp -r public ${D}/final`);
for (const [n, c] of [["base", "2e4e3431a"], ["sin6", "7255b6570"]]) sh(`git cat-file -e ${c} 2>/dev/null || git fetch --depth=1 origin ${c} || true; mkdir -p ${D}/w-${n} && git archive ${c} | tar -x -C ${D}/w-${n} && ln -s $PWD/node_modules ${D}/w-${n}/node_modules && cd ${D}/w-${n} && node scripts/build-app.mjs && cp -r public ${D}/${n}`);
const s = "e2e/inicio-v42-rendimiento.spec.mjs", a = fs.readFileSync(s, "utf8"), b = a.replace("await testInfo.attach(", 'console.log("CIFRAS "+JSON.stringify({e:evidence.entry,d:evidence.drag.fps,i:interaction.ms,largos:entry.filter(x=>x>32).map(Math.round)}));await testInfo.attach(');
if (a === b) throw new Error("sin cifras"); fs.writeFileSync(s, b);
const out = []; const di = (t) => { console.log(t); out.push(t); fs.writeFileSync(sal + "/fps.txt", out.join("\n") + "\n"); };
for (let n = 1; n <= 12; n++) for (const v of n % 2 ? ["base", "sin6", "final"] : ["final", "sin6", "base"]) {
  sh(`rm -rf public && cp -r ${D}/${v} public`);
  const r = spawnSync("npx", ["playwright", "test", s, "--project=chromium", "--workers=1", "--retries=0"], { encoding: "utf8", maxBuffer: 1e8 });
  di(`${v} ${n} EXIT ${r.status} ` + ((r.stdout.match(/CIFRAS .*/) || [])[0] || "SIN CIFRAS " + (r.stdout.match(/Error: .*/) || [""])[0]));
}
