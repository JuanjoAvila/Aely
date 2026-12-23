/* La misma prueba de «entrar en Deudas y Metas», con dos navegadores a la vez como en la suite, 60 veces. No toca el tope; apunta los ms y qué tarea es. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2]), T = process.env.RUNNER_TEMP, SPEC = "e2e/rendimiento-tabs.spec.mjs"; fs.mkdirSync(SAL, { recursive: true });
const texto = fs.readFileSync(SPEC, "utf8"), ANC = "  expect(bloqueo, `entrar en Deudas"; if (texto.split(ANC).length !== 2) process.exit(4);
fs.writeFileSync(SPEC, texto.replace(ANC, "  console.log('MS '+bloqueo+' '+lt.join(','));\n" + ANC));
const r = spawnSync("npx", ["playwright", "test", SPEC, "-g", "entrar por primera vez", "--project=chromium", "--workers=2", "--repeat-each=60", "--retries=0"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, MC_E2E_OUTPUT_DIR: T + "/o" } });
const l = [...r.stdout.matchAll(/MS (\d+)/g)].map(m => +m[1]).sort((a, b) => a - b); fs.writeFileSync(SPEC, texto);
const s = `n=${l.length} mediana ${l[l.length >> 1]} >=50: ${l.filter(x => x >= 50).length} >=80: ${l.filter(x => x >= 80).length} max ${l[l.length - 1]}: ${l.filter(x => x > 0).join(" ")} · ${(r.stdout.match(/^\s+\d+ (passed|failed).*$/gm) || []).join(" ")}`;
console.log(s); fs.writeFileSync(SAL + "/salida.txt", s + "\n"); if (!l.length) console.log(r.stdout.slice(-3000)); process.exit(l.length ? 0 : 1);
