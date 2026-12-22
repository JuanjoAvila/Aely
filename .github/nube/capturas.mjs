// npm test entero en la nube: el PC está cedido a otra medida.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const r = spawnSync("npm", ["test"], { encoding: "utf8", maxBuffer: 1 << 28 });
fs.writeFileSync(process.argv[2] + "/npm-test.txt", (r.stdout || "") + (r.stderr || "") + "\nEXIT " + r.status + "\n");
process.exit(r.status ?? 1);
