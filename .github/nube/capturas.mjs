/* Los dos moviles cruzando la medianoche, contra una pagina concreta, en calma y con la maquina cargada a proposito.
   No cambia la prueba: cuenta de cada caso los choques (escritura rechazada por version y repetida), las subidas y lo que falla. */
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawn, spawnSync } from "node:child_process";
const VARIANTE = "min";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP; fs.mkdirSync(SAL, { recursive: true });
if (VARIANTE === "leg") fs.copyFileSync(T + "/legible/index.html", "public/index.html");
if (VARIANTE === "pub") { const b = spawnSync("git", ["show", "cd70f032d5b3bfbb3b0bab576793e63ddc97cf73:public/index.html"], { maxBuffer: 1 << 28 }); if (b.status !== 0) process.exit(3); fs.writeFileSync("public/index.html", b.stdout); }
const lineas = [], apunta = l => { console.log(l); lineas.push(l); }; let mal = 0;
apunta("pagina " + VARIANTE + " " + spawnSync("sha256sum", ["public/index.html"], { encoding: "utf8" }).stdout.trim());
for (const [ronda, carga, veces] of [["calma", 0, 8], ["cargada", os.cpus().length * 3, 6]]) {
  const quemadores = Array.from({ length: carga }, () => spawn("node", ["-e", "for(;;);"], { stdio: "ignore" }));
  const out = path.resolve(T, "med-" + ronda), json = path.join(T, ronda + ".json");
  const r = spawnSync("npx", ["playwright", "test", "e2e/dos-moviles-medianoche.spec.mjs", "--project=chromium", "-g", "el atrasado sigue en la 4.26.320", "--workers=1", "--retries=0", "--repeat-each=" + veces], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 9 * 60e3, env: { ...process.env, MC_E2E_OUTPUT_DIR: out, MC_E2E_REPORT: json } });
  quemadores.forEach(q => q.kill("SIGKILL")); fs.writeFileSync(path.join(SAL, ronda + ".txt"), r.stdout + r.stderr); if (r.status !== 0 && !carga) mal++;
  apunta(`== ${ronda} (${carga} procesos quemando CPU) EXIT ${r.status}`);
  if (!fs.existsSync(json)) { apunta("sin informe"); continue; }
  const saca = s => [...(s.specs || []), ...(s.suites || []).flatMap(saca)];
  for (const s of JSON.parse(fs.readFileSync(json, "utf8")).suites.flatMap(saca)) for (const t of s.tests) for (const x of t.results) {
    const a = x.attachments.find(a => a.name === "dos-moviles-evidencia"); let e = null; try { e = JSON.parse(a.body ? Buffer.from(a.body, "base64") : fs.readFileSync(a.path)); } catch {}
    const q = e ? e.requests.filter(r => r.table === "app_state") : [];
    apunta([s.title.replace(/.*móviles: /, ""), x.status, Math.round(x.duration / 1000) + "s", "choques " + (e ? q.filter(r => r.conflict).map(r => r.actor).join("+") || 0 : "?"), "subidas " + q.filter(r => r.ok).length, "saldo " + (e && e.nube.accounts[0].value), "hist " + (e && e.nube.historico["acc:x"].map(p => p.day.slice(5) + "=" + p.value).join(" ")), x.status === "passed" ? "" : (x.errors[0]?.message || "").replace(/\x1b\[\d+m/g, "").split("\n").filter(Boolean).slice(0, 4).join(" / ")].join(" | "));
  }
}
fs.writeFileSync(path.join(SAL, "salida.txt"), lineas.join("\n"));
/* La comprobacion de pagina minificada del flujo compara al acabar. */
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(mal ? 1 : 0);
