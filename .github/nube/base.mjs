/* La 342 dentro de la máquina: un clon al que se le deshace el cambio de la 343 y se construye. Comprueba que public/ sale byte a byte como en el commit de la 342. */
import fs from "node:fs"; import { execSync } from "node:child_process"; import cambio, { esperado } from "./cambio.mjs";
export function base342(T) { const d = T + "/p342", o = { shell: "/bin/bash", maxBuffer: 1 << 28 };
  execSync(`git clone -q --shared . ${d} && cd ${d} && git checkout -q -B beta`, o); fs.writeFileSync(T + "/c.patch", cambio);
  execSync(`cd ${d} && git apply -R ${T}/c.patch && ln -s ${process.cwd()}/node_modules node_modules && GITHUB_SHA= node scripts/build-app.mjs`, o);
  for (const [f, h] of Object.entries(esperado)) { const v = execSync(`cd ${d} && git hash-object ${f}`, o).toString().trim(); if (v !== h) throw Error("la base NO es la beta publicada: " + f); }
  return d; }
