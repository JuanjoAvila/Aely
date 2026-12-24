/* Las fotos del chat de la ardilla con lo de las suscripciones que han subido. Datos inventados. */
import { spawnSync } from "node:child_process";
const r = spawnSync("node", [".github/nube/fotos.mjs", process.argv[2]], { stdio: "inherit" }); process.exit(r.status === null ? 9 : r.status);
