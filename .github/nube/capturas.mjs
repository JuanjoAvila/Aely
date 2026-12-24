/* Las tres pruebas corregidas en la pagina legible y en la minificada, y las mismas con el fallo metido a proposito (mut-*). */
import fs from "node:fs"; import path from "node:path"; import { spawnSync, execFileSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, Q = process.env.SPEC; fs.mkdirSync(SAL, { recursive: true });
const min = /minificada/.test(Q), base = fs.readFileSync(min ? T + "/min.html" : T + "/legible/index.html", "utf8"), L = []; let mal = 0;
const di = l => { console.log(l); L.push(l); };
const corre = (nombre, html, args, rojo) => { fs.writeFileSync("public/index.html", html);
  const r = spawnSync("npx", ["playwright", "test", ...args, "--project=chromium", "--workers=2", "--retries=0"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/t-" + nombre, MC_E2E_REPORT: T + "/t.json" } });
  const s = r.stdout + r.stderr; fs.writeFileSync(path.join(SAL, nombre + ".txt"), s); const bien = rojo ? r.status !== 0 && rojo.test(s) : r.status === 0; if (!bien) mal = 1;
  di(`== ${nombre} EXIT ${r.status} ${rojo ? "(tiene que fallar) " : ""}${bien ? "BIEN" : "MAL"}`);
  (r.stdout.match(/^\s+(✘ .*|\d+ (passed|failed|skipped|flaky).*)$/gm) || []).forEach(x => di(x.trim())); [...new Set(s.match(/Error: .*/g) || [])].slice(0, 6).forEach(x => di("   " + x)); };
const TAB = "e2e/tableta-ancho.spec.mjs", SPL = "e2e/splash.spec.mjs", MED = "e2e/dos-moviles-medianoche.spec.mjs";
if (!/^mut/.test(Q)) {
  corre("tableta", base, [TAB]); corre("splash", base, [SPL]); corre("medianoche", base, [MED]);
  corre("medianoche-viejos-x4", base, [MED, "-g", "sigue en la 4.26", "--repeat-each=4"]);
} else {
  const alante = marcas => { let h = base, quitados = ""; for (const m of marcas) { const t = [...h.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].find(x => x[0].includes(m)); if (!t) throw Error("sin " + m); h = h.slice(0, t.index) + h.slice(t.index + t[0].length); if (!quitados.includes(t[0])) quitados += t[0]; } const c = h.indexOf("</head>"); return h.slice(0, c) + quitados + h.slice(c); };
  const RE = "__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED", RD = "__reactContainer$";
  corre("react-delante", alante([RE]), [SPL], /Error: React tiene que ir después del splash/);
  corre("reactdom-delante", alante([RD]), [SPL], /Error: React(DOM)? tiene que ir después del splash/);
  const sup = /<script\b[^>]*vendor\/supabase\.min\.js[^>]*><\/script>/.exec(base);
  di("supabase: " + (sup ? sup[0].slice(0, 120) : "se carga desde un script"));
  const sinRegla = base.replace(/html\.mc-dvh-fijo\s*\{[^}]*\}/, ""); if (sinRegla === base) throw Error("sin regla");
  corre("tableta-sin-regla", sinRegla, [TAB, "-g", "columna de Gastos"], /26\.3 o menos/);
  const pub = execFileSync("git", ["show", "cd70f032d5b3bfbb3b0bab576793e63ddc97cf73:public/index.html"], { maxBuffer: 1 << 28 }).toString();
  if (!min) corre("medianoche-con-la-320-entera", pub, [MED], /failed/);
}
fs.writeFileSync("public/index.html", fs.readFileSync(T + "/min.html"));
fs.writeFileSync(path.join(SAL, "salida.txt"), L.join("\n")); process.exit(mal);
