// i65: los unitarios de la suite (sin beta-sources), con public/ como lo deja el CI y no minificado.
import fs from "node:fs"; import { spawnSync } from "node:child_process";
const SAL = process.argv[2]; fs.mkdirSync(SAL, { recursive: true });
const r = spawnSync("bash", ["-c", `set -o pipefail; cp -r public /tmp/publicmin; git checkout -- public; node scripts/run-tests.mjs --part=unit 2>&1 | tee ${SAL}/salida.txt; e=$?; cp /tmp/publicmin/index.html public/index.html; exit $e`], { stdio: "inherit" });
process.exit(r.status);
