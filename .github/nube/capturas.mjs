/* 342, SPEC = rojo | verde | registro. rojo: deshace el cambio de src, construye y corre las dos pruebas (tienen que fallar). verde: lo mismo con el cambio.
   Las dos con las cifras a la vista (px y cuadros). registro: dependencias nuevas sin vigilar y todo lo que genera el build en public/. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process"; import cambio from "./cambio.mjs";
const S = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP, que = process.env.SPEC; fs.mkdirSync(S, { recursive: true });
const corre = (c, a, o = {}) => { const r = spawnSync(c, a, { encoding: "utf8", maxBuffer: 1 << 28, ...o }); console.log((r.stdout + r.stderr).slice(-60000)); return r; };
const deshaz = (d) => { fs.writeFileSync(T + "/c.patch", cambio); if (corre("git", ["apply", "-R", T + "/c.patch"], { cwd: d }).status) throw Error("no se deshace el cambio"); };
const cambia = (f, a, b) => { const t = fs.readFileSync(f, "utf8"); if (t.split(a).length !== 2) throw Error("ancla distinta: " + a); fs.writeFileSync(f, t.replace(a, () => b)); };
let e = 0;
if (que === "registro") {
  corre("node", ["scripts/build-app.mjs"]);
  const L = corre("git", ["status", "--porcelain", "-z", "public"]).stdout.split("\0").map((x) => x.slice(3)).filter(Boolean).concat("public/beta-delivery.json");
  for (const f of new Set(L)) if (fs.existsSync(f) && fs.statSync(f).isFile()) { fs.mkdirSync(path.dirname(path.join(S, f)), { recursive: true }); fs.copyFileSync(f, path.join(S, f)); }
  const D = T + "/antes"; corre("bash", ["-c", `mkdir -p ${D} && git archive HEAD | tar x -C ${D}`]); deshaz(D);
  const r = corre("node", [".github/nube/huecos.mjs", process.cwd(), D, path.join(S, "huecos.json")]); e = r.status; fs.writeFileSync(path.join(S, "huecos.txt"), r.stdout + r.stderr);
  const m = corre("bash", ["-c", `echo MIN $(wc -c < ${T}/min.html) GZIP $(gzip -9 -c ${T}/min.html | wc -c)`]); fs.writeFileSync(path.join(S, "peso.txt"), m.stdout);
} else {
  const H = "e2e/gastos-subs-hueco.spec.mjs", R = "e2e/gastos-subs-tiron.spec.mjs";
  cambia(H, "  return antes;\n}", '  console.log("HUECO", test.info().title, JSON.stringify(antes));\n  return antes;\n}');
  cambia(H, "    expect(recorre).toBeGreaterThan(60);", '    console.log("CAMBIO", width, JSON.stringify({ recorre, salto, ms, atras, cuadros: mov, total: f.length }));\n    expect(recorre).toBeGreaterThan(60);');
  cambia(R, "  return va;", '  console.log("TIRON", test.info().title, JSON.stringify(va));\n  return va;');
  if (que === "rojo") deshaz(process.cwd());
  if (corre("node", ["scripts/build-app.mjs"]).status) throw Error("no compila");
  const r = corre("npx", ["playwright", "test", H, R, "--project=chromium", "--workers=1", "--retries=0", "--reporter=list", "--output=" + T + "/pw"]);
  fs.mkdirSync(S, { recursive: true }); fs.writeFileSync(path.join(S, "salida.txt"), r.stdout + r.stderr); console.log("PLAYWRIGHT " + que + " EXIT " + r.status);
  e = que === "rojo" ? (r.status === 1 ? 0 : 1) : r.status;
}
fs.copyFileSync(T + "/min.html", "public/index.html"); process.exit(e);
