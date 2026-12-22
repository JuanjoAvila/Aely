// Calibrar la comparación de e2e/ardilla-temporada.spec.mjs: mide en todas partes sin parar en la primera.
import { spawnSync } from "node:child_process";
const r = spawnSync("npx", ["playwright", "test", "e2e/ardilla-temporada.spec.mjs", "--project=chromium", "--workers=2", "--retries=0"], { encoding: "utf8", env: { ...process.env, MIDE: "1" }, maxBuffer: 1 << 28 });
console.log((r.stdout || "") + (r.stderr || ""));
process.exit(r.status);
