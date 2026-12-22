// Traza fotograma a fotograma, en WebKit, de «se agacha sobre la carga»: que hacen la cortina, ella y la cabecera de Inicio. Final y base, mismas pruebas.
import fs from "node:fs"; import path from "node:path"; import { execFileSync, spawnSync } from "node:child_process";
const sal = path.resolve(process.argv[2]); fs.mkdirSync(sal, { recursive: true });
const sh = (c) => execFileSync("bash", ["-c", c], { stdio: "inherit" });
sh("npx playwright install webkit --with-deps");
const cam = (f, ...p) => { let s = fs.readFileSync(f, "utf8"); for (const [a, b] of p) { if (!s.includes(a)) throw new Error("no esta: " + a); s = s.replace(a, () => b); } fs.writeFileSync(f, s); };
cam("playwright.ios.config.mjs", ['trace: "off",', 'trace: "off", serviceWorkers: "block",']);
cam("e2e/ardilla-novedades.spec.mjs",
  ["const foto = () => {", `const TR = window.__tr = [], an = (L) => L.map((x) => [x.animationName || x.transitionProperty || "js", x.playState, x.pending ? 1 : 0, x.startTime === null ? null : Math.round(x.startTime), x.currentTime === null ? null : Math.round(x.currentTime), Math.round(x.effect.getComputedTiming().endTime)]);
    const foto = () => {
      { const l = q("#mc-load"), e = q("body>.ard"), b = q(".ardilla"), m = e && new DOMMatrix(getComputedStyle(e).transform), s = e && e.querySelector(".ard-salto");
        if (TR.length < 2000 && !document.documentElement.classList.contains("mc-cargando") && (l || e)) TR.push({ t: Math.round(performance.now()), tl: Math.round(document.timeline.currentTime), op: l ? +(+getComputedStyle(l).opacity).toFixed(2) : null, pe: l ? getComputedStyle(l).pointerEvents : null, vu: v.vuelos.length, e: e ? [Math.round(m.e), Math.round(m.f), s ? getComputedStyle(s).transform.slice(0, 60) : ""] : null, ea: e ? an(e.getAnimations()) : [], la: l ? an(l.getAnimations()) : [], ca: b ? an(document.getAnimations().filter((x) => x.effect.target.contains(b))) : [] }); }`],
  ["    const v = await enVuelo(page);\n    expect(v.vuelos).toEqual([true]);", `    const v = await enVuelo(page);
    fs.appendFileSync(process.env.TRAZA, JSON.stringify({ que: test.info().project.name + " " + test.info().title, v: { abre: v.abre, agacha: v.agacha, toca: v.toca, espera: v.espera }, tr: await page.evaluate(() => window.__tr) }) + "\\n");
    expect(v.vuelos).toEqual([true]);`]);
fs.writeFileSync("e2e/ardilla-novedades.spec.mjs", 'import fs from "node:fs";\n' + fs.readFileSync("e2e/ardilla-novedades.spec.mjs", "utf8"));
const pasa = (v, n) => { const r = spawnSync("npx", ["playwright", "test", "--config=playwright.ios.config.mjs", "ardilla-novedades.spec.mjs", "-g", "recién salida, como en la app|hilo ocupado justo", "--project=webkit", "--project=webkit-ipad", "--workers=1", "--retries=0", "--repeat-each=" + n], { encoding: "utf8", maxBuffer: 1e8, env: { ...process.env, TRAZA: `${sal}/traza-${v}.jsonl` } });
  fs.writeFileSync(`${sal}/webkit-${v}.txt`, r.stdout + r.stderr); console.log("EXIT " + v, r.status, (r.stdout.match(/^\s*\d+ (passed|failed|skipped).*$/gm) || []).join(" "), r.stdout.slice(-1500)); };
pasa("final", 8);
sh("D=$PWD/../w-base; git fetch -q --depth=1 origin 2e4e3431aece0d5dde39b6d10d62902d8fb09f07 && git worktree add --detach $D FETCH_HEAD && ln -s $PWD/node_modules $D/node_modules && (cd $D && node scripts/build-app.mjs) && rm -rf public && cp -r $D/public public && ! grep -q mcl-abre public/index.html && echo BASE-PUESTA");
pasa("base", 6);
