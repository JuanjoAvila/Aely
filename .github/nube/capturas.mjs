// Lo que pesa la app, en bytes: el mismo test, con la cifra exacta en vez de en KB.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const f = "tests/presupuesto-rendimiento.test.mjs", s = fs.readFileSync(f, "utf8"), de = "${fmt(valor).padStart(9)} /";
if (s.split(de).length !== 2) throw new Error("el test ya no imprime así");
fs.writeFileSync("tests/presupuesto-bytes.test.mjs", s.replace(de, "${valor} bytes, ${fmt(valor).padStart(9)} /"));
const r = spawnSync("node", ["tests/presupuesto-bytes.test.mjs"], { encoding: "utf8" });
console.log((r.stdout || "") + (r.stderr || ""), "EXIT", r.status);
fs.writeFileSync(process.argv[2] + "/peso.txt", (r.stdout || "") + (r.stderr || ""));
process.exit(r.status);
