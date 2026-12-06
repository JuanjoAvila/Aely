#!/usr/bin/env node
/**
 * SEC-02 / v-freno-bank: las cinco rutas Open Banking llevan rateLimit tras autenticar
 * (o por IP + usuario en callback) y devuelven 429 antes de tocar al proveedor.
 */
import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../", import.meta.url);
const read = (fn) => fs.readFileSync(new URL("supabase/functions/" + fn + "/index.ts", root), "utf8");

let fallos = 0;
const t = (n, fn) => {
  try { fn(); console.log("  ✓ " + n); }
  catch (e) { fallos++; console.error("  ✗ " + n + "\n      " + (e && e.message)); }
};

console.log("bank-freno");

// Dos correos (#782): las rutas con cartera compartida cuentan el cupo por titular (datosUid),
// como pide supabase/functions/_shared/datos-funciones.test.ts; bank-aspsps no es de la cartera.
const JWT_FNS = [
  ["bank-connect", 10, '"bank-connect:" + datosUid', "rate_limit"],
  ["bank-sync", 30, '"bank-sync:" + datosUid', "rate_limit"],
  ["bank-disconnect", 10, '"bank-disconnect:" + datosUid', "demasiadas peticiones"],
  ["bank-aspsps", 60, '"bank-aspsps:" + user.id', "demasiadas peticiones"],
];

for (const [fn, limit, bucket, err] of JWT_FNS) {
  const src = read(fn);
  t(fn + ": importa y llama rateLimit", () => {
    assert.match(src, /import \{ rateLimit \} from "\.\.\/_shared\/ratelimit\.ts"/);
    assert.ok(src.includes("rateLimit(admin"), "falta rateLimit con service role");
    assert.ok(src.includes(bucket), "bucket esperado: " + bucket);
    assert.ok(new RegExp(`rateLimit\\([^\\n]+, ${limit}, 600\\)`).test(src),
      `esperado ${limit}/600`);
  });
  t(fn + ": 429 con código cerrado", () => {
    const iGate = src.indexOf("rateLimit(");
    assert.ok(iGate > 0);
    const after = src.slice(iGate, iGate + 400);
    assert.match(after, /429/);
    assert.match(after, new RegExp(err.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  });
  t(fn + ": freno tras sesión", () => {
    const iUser = src.indexOf("getUser");
    const iGate = src.indexOf("rateLimit(");
    assert.ok(iUser > 0 && iGate > iUser, "rateLimit debe ir después de getUser");
  });
}

const cb = read("bank-callback");
t("bank-callback: IP con bucketKey como ingest", () => {
  assert.match(cb, /import \{ bucketKey, callerIp, rateLimit \}/);
  assert.ok(cb.includes('bucketKey("bank-callback-ip"'));
  assert.ok(cb.includes("callerIp(req)"));
  assert.ok(/rateLimit\(admin, ipBucket, 60, 60\)/.test(cb));
});
t("bank-callback: cubo por usuario tras lookup", () => {
  assert.ok(cb.includes('"bank-callback:" + link.user_id'));
  assert.ok(/rateLimit\(admin, "bank-callback:" \+ link\.user_id, 10, 600\)/.test(cb));
  assert.ok(cb.includes("if (!userGate.ok) return callbackRateLimited"));
  const iLookup = cb.indexOf('.eq("state", state).maybeSingle()');
  const iUser = cb.indexOf('"bank-callback:" + link.user_id');
  const iConsume = cb.indexOf("update({ state: null })");
  assert.ok(iLookup > 0 && iUser > iLookup && iConsume > iUser, "orden lookup → usuario → consumo");
});
t("bank-callback: deniega sin JSON (retorno OAuth)", () => {
  assert.ok(cb.includes("if (!ipGate.ok) return callbackRateLimited"));
  assert.equal(/demasiadas peticiones/.test(cb), false, "callback conserva redirect cerrado");
});

if (fallos) {
  console.error(`bank-freno: ${fallos} fallo(s)`);
  process.exit(1);
}
console.log("bank-freno: OK");