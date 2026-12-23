import {spawnSync} from "node:child_process"; import fs from "node:fs";
const x=fs.readFileSync("scripts/run-tests.mjs","utf8").match(/\["presupuesto-rendimiento",\s*\["node",\s*([^\]]+)\]/); const r=spawnSync("node",x?JSON.parse("["+x[1].replace(/,\s*$/,"")+"]"):["tests/presupuesto-rendimiento.test.mjs"],{encoding:"utf8"}); console.log(r.stdout+r.stderr); process.exit(r.status);
