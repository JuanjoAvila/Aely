import assert from "node:assert/strict";
import { freshRun, pageMatches, waitPromotedDeploy } from "../scripts/wait-promote-deploy.mjs";

const sha = "e0742e56f25706f0b227dc938c7428ccbf18fd4c";
const url = "https://github.com/JuanjoAvila/Aely/actions/runs/36174101720";
const oldRun = { id: 4, event: "workflow_dispatch", head_sha: sha, head_branch: "main" };
const target = { id: 5, event: "workflow_dispatch", head_sha: sha, head_branch: "main", html_url: url };

assert.equal(freshRun([oldRun, target], sha, new Set([4])), target);
assert.equal(freshRun([{ ...target, head_sha: "otro" }], sha, new Set()), undefined);
assert.throws(() => freshRun([target, { ...target, id: 6 }], sha, new Set()), /varios deploys/);
assert.equal(pageMatches({ version: "4.26.47" },
  'const VERSION = "4.26.47-2026-09-25-e0742e56";', "4.26.47", sha), true);
assert.equal(pageMatches({ version: "4.26.47" },
  'const VERSION = "4.26.47-2026-09-25-otro";', "4.26.47", sha), false);

// Reproduce el 25/9: a los diez minutos la suite sigue viva; el deploy verde llega después.
let elapsed = 0, dispatched = false, pagesReads = 0;
const dependencies = {
  sha, version: "4.26.47", now: () => elapsed, pause: async ms => { elapsed += ms; },
  listRuns: async () => dispatched ? [oldRun, target] : [oldRun],
  dispatch: async () => { dispatched = true; },
  getRun: async () => elapsed < 11 * 60000
    ? { ...target, status: "in_progress", conclusion: null }
    : { ...target, status: "completed", conclusion: "success" },
  getPage: async () => {
    pagesReads++;
    return { manifest: { version: "4.26.47" },
      sw: pagesReads === 1 ? 'const VERSION = "4.26.47-2026-09-25-viejo";'
        : 'const VERSION = "4.26.47-2026-09-25-e0742e56";' };
  },
  log: () => {},
};
assert.equal((await waitPromotedDeploy(dependencies)).id, target.id);
assert.ok(elapsed > 10 * 60000);
assert.equal(pagesReads, 2);

elapsed = 0; dispatched = false;
await assert.rejects(waitPromotedDeploy({ ...dependencies,
  getRun: async () => ({ ...target, status: "completed", conclusion: "failure" }),
  getPage: async () => { throw new Error("No debe consultar Pages tras un deploy rojo"); },
}), /terminó con failure/);

// 4.26.274 (run 46767112392): `gh api` devolvió una vez «unexpected end of JSON input» y el promote
// murió con el deploy a medias. Un fallo suelto de la API al LEER se reintenta; el dispatch no
// (dos dispatches serían dos deploys y freshRun ya no sabría cuál es el suyo).
elapsed = 0; dispatched = false; pagesReads = 1;
let listFails = 1, runFails = 2, dispatches = 0;
const vacio = () => new SyntaxError("Unexpected end of JSON input");
assert.equal((await waitPromotedDeploy({ ...dependencies,
  dispatch: async () => { dispatches++; dispatched = true; },
  listRuns: async () => { if (dispatched && listFails-- > 0) throw vacio(); return dispatched ? [oldRun, target] : [oldRun]; },
  getRun: async () => { if (runFails-- > 0) throw vacio(); return { ...target, status: "completed", conclusion: "success" }; },
})).id, target.id);
assert.equal(dispatches, 1, "el dispatch no se repite");

// Pero un fallo que no se va acaba fallando, no se queda esperando para siempre.
elapsed = 0; dispatched = false;
await assert.rejects(waitPromotedDeploy({ ...dependencies,
  getRun: async () => { throw vacio(); },
}), /Unexpected end of JSON input/);

console.log("✅ wait-promote-deploy: suite lenta, deploy fallido y sello de Pages");
