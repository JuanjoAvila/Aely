/* 1) inc1710 con la cuenta de escrituras al dia (48: entra `aviso`), sobre la minificada.
   2) dos-moviles-relojes (b) con el reloj puesto antes de la medianoche UTC, antes de la de Madrid y a mediodia,
      en la 4.26.343 y en la 4.26.330 (legibles): ¿la vuelta de escrituras es nueva? */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, RAIZ = process.cwd(); let mal = 0; const res = [];
const sh = (c, cwd = RAIZ, env = {}) => spawnSync("bash", ["-c", "set -o pipefail; " + c], { stdio: "inherit", cwd, env: { ...process.env, ...env } }).status;
const cambia = (f, a, b, n) => { const s = fs.readFileSync(f, "utf8"); if (s.split(a).length !== n + 1) throw Error("ancla distinta: " + a + " en " + f); fs.writeFileSync(f, s.split(a).join(b)); };
const INC = "e2e/inc1710-reload-fallback-delay.spec.mjs", REL = "e2e/dos-moviles-relojes.spec.mjs";
cambia(INC, "expect(probes).toHaveLength(47)", 'expect(probes.map(p=>p.name)).toContain("aviso");expect(probes).toHaveLength(48)', 1);
{ const e = sh(`npx playwright test ${INC} --project=chromium --workers=2 --retries=0 2>&1 | tee ${T}/inc1710.txt`); res.push("inc1710 con 48 y aviso, minificada: EXIT " + e); if (e) mal = 1; }
for (const [v, sha] of [["343", "4736607c50aa982377d0fb98ad192713830fb79a"], ["330", "ffed721008921b69897b0c7c2fe115302f948a81"]]) {
  const d = path.join(T, "v" + v); fs.mkdirSync(d);
  if (sh(`git archive ${sha} | tar x -C ${d} && ln -s ${RAIZ}/node_modules ${d}/node_modules && cp -r ${RAIZ}/.git ${d}/.git && node scripts/build-app.mjs`.replace("&& node scripts", `&& cd ${d} && node scripts`))) { res.push(v + ": no compila"); mal = 1; continue; }
  const f = path.join(d, REL);
  cambia(f, "if(skew[actor])", "", 1); cambia(f, ",skew[actor])", ",BASE+(skew[actor]||0))", 1);
  cambia(f, "async function dosMoviles(browser,baseURL,info,skew){", "async function dosMoviles(browser,baseURL,info,skew){const BASE=Date.parse(new Date().toISOString().slice(0,11)+process.env.RELOJ+'Z')-Date.now();", 1);
  for (const [n, h] of [["mediodia", "12:00:00.000"], ["medianoche UTC", "23:59:10.000"], ["medianoche Madrid", "22:59:10.000"]]) {
    fs.rmSync(path.join(d, "test-results"), { recursive: true, force: true });
    const e = sh(`npx playwright test ${REL} -g "control, B con" --project=chromium --workers=1 --retries=0 --repeat-each=2 2>&1 | tee ${T}/r-${v}-${h.slice(0, 2)}.txt`, d, { RELOJ: h });
    const evs = fs.existsSync(path.join(d, "test-results")) ? fs.readdirSync(path.join(d, "test-results"), { recursive: true }).filter(x => x.endsWith("evidencia.json")) : [];
    const dat = evs.map(x => { const j = JSON.parse(fs.readFileSync(path.join(d, "test-results", x), "utf8")); return "subidas " + j.requests.filter(r => r.table === "app_state" && r.method === "PATCH").length + ", choques " + j.requests.filter(r => r.conflict).length + ", saldo final " + j.nube.accounts[0].value + ", errores " + j.errors.length; });
    res.push(`${v} ${n}: EXIT ${e} | ${dat.join(" | ")}`);
    if (n === "mediodia" && e) mal = 1;
  }
}
fs.mkdirSync(SAL, { recursive: true }); fs.writeFileSync(path.join(SAL, "salida.txt"), res.join("\n") + "\n"); for (const x of fs.readdirSync(T)) if (/^(inc1710|r-).*\.txt$/.test(x)) fs.copyFileSync(path.join(T, x), path.join(SAL, x));
console.log(res.join("\n")); process.exit(mal);
