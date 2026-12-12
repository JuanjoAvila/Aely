#!/usr/bin/env node
/**
 * El plazo de cada paso de run-tests (cuelgue-npmtest, 12/12/2026): un paso colgado se mata, se
 * nombra y no deja el node de debajo vivo; un paso normal sigue igual; RUN_TESTS_PLAZO_MIN manda.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { correPaso, plazoPasoMs, PLAZO_PASO_MIN } from "../scripts/paso-con-plazo.mjs";

console.log("paso-con-plazo");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "paso-plazo-"));
const t = (name, fn) => { fn(); console.log("  ✓ " + name); };

try {
  t("sin variable el plazo es el de serie; 0 lo apaga; basura no lo apaga", () => {
    assert.equal(plazoPasoMs({}), PLAZO_PASO_MIN * 60000);
    assert.equal(plazoPasoMs({ RUN_TESTS_PLAZO_MIN: "2" }), 120000);
    assert.equal(plazoPasoMs({ RUN_TESTS_PLAZO_MIN: "0" }), 0);
    assert.equal(plazoPasoMs({ RUN_TESTS_PLAZO_MIN: "nada" }), PLAZO_PASO_MIN * 60000);
    assert.equal(plazoPasoMs({ RUN_TESTS_PLAZO_MIN: "-3" }), PLAZO_PASO_MIN * 60000);
  });

  t("un paso que acaba devuelve su código y no cuenta como colgado", () => {
    const ok = path.join(dir, "ok.mjs");
    fs.writeFileSync(ok, "process.exit(3);\n");
    const r = correPaso("ok", ["node", ok], { cwd: dir, plazoMs: 30000, stdio: "ignore" });
    assert.deepEqual(r, { status: 3, colgado: false });
  });

  t("un paso que no acaba se mata al vencer el plazo y su node no queda vivo", () => {
    const pidf = path.join(dir, "pid.txt");
    const cuelga = path.join(dir, "cuelga.mjs");
    // Como el cuelgue real: un handle vivo (un timer) que no deja salir al proceso.
    fs.writeFileSync(cuelga, `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(pidf)}, String(process.pid)); setInterval(() => {}, 1000);\n`);
    const t0 = Date.now();
    const r = correPaso("cuelga", ["node", cuelga], { cwd: dir, plazoMs: 1500, stdio: "ignore" });
    assert.equal(r.colgado, true);
    assert.notEqual(r.status, 0, "un colgado no puede pasar por verde");
    assert.ok(Date.now() - t0 < 20000, "el plazo no se respetó");
    const pid = Number(fs.readFileSync(pidf, "utf8"));
    let vivo = true;
    try { process.kill(pid, 0); } catch (_) { vivo = false; }
    assert.equal(vivo, false, "el node colgado sigue vivo tras el plazo");
  });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("paso-con-plazo OK");
