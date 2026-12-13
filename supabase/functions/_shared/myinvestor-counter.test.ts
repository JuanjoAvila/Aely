import { accounts, fixture, hits, positionAccounts, refreshed, response, run, seedHits } from "./myinvestor-counter.fixture.ts";
const assert = { equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error("esperado " + JSON.stringify(expected) + ", recibido " + JSON.stringify(actual));
} };
function assertPositions(data: any) {
  assert.equal(data.ok, true);
  assert.equal(data.positions?.length, 1);
  assert.equal(data.positions[0].isin, "SYNTHETIC-FUND");
  assert.equal(data.positions[0].shares, 3);
  assert.equal(Math.round(data.positions[0].value * 100), 3702);
  assert.equal(Math.round(data.positions[0].cost * 100), 3000);
}

Deno.test("reconectar por login deja el contador a cero: antes 2, después 0", async () => {
  const f = fixture(); seedHits(f, 2);
  assert.equal(hits(f), 2);
  const r = await run("connect", f, { body: { customerId: "synthetic", password: "synthetic", deviceId: "device" } });
  assert.equal(r.data.connected, true);
  assert.equal(hits(f), 0);
});
Deno.test("reconectar con tokens del móvil deja el contador a cero: antes 2, después 0", async () => {
  const f = fixture(); seedHits(f, 2);
  const r = await run("connect", f, { body: { storeTokens: true, deviceId: "device", accessToken: "mobile-access", refreshToken: "mobile-refresh" } });
  assert.equal(r.data.connected, true);
  assert.equal(hits(f), 0);
});
Deno.test("lectura buena deja el contador a cero: antes 2, después 0", async () => {
  const f = fixture(); seedHits(f, 2);
  const r = await run("sync", f, { access: accounts });
  assert.equal(r.data.ok, true);
  assert.equal(hits(f), 0);
});
Deno.test("keepalive no suma: antes 2, después 2", async () => {
  const f = fixture(); seedHits(f, 2);
  await run("keepalive", f, { refresh: refreshed });
  assert.equal(hits(f), 2);
  assert.equal(f.rates.length, 0);
  assert.equal(f.syncRates.length, 0);
});
Deno.test("apertura automática y cliente antiguo sin body no suman: antes 2, después 2", async () => {
  for (const body of [undefined, { userInitiated: false }, { userInitiated: "true" }]) {
    const f = fixture(); seedHits(f, 2);
    const r = await run("sync", f, { body, access: () => response(401) });
    assert.equal(r.data.softFail, true);
    assert.equal(r.data.authExpired, undefined);
    assert.equal(hits(f), 2);
  }
});
Deno.test("fallo del usuario sí suma y el tercero ofrece reconectar", async () => {
  const f = fixture();
  for (let n = 1; n <= 3; n++) {
    const r = await run("sync", f, { body: { userInitiated: true }, access: () => response(401) });
    assert.equal(hits(f), n);
    assert.equal(r.data.authExpired === true, n === 3);
  }
});

Deno.test("M10: tercer 401 tras refresh propio rotatorio ofrece reconectar", async () => {
  const f = fixture();
  let refreshCalls = 0, accessCalls = 0;
  for (let n = 1; n <= 3; n++) {
    const r = await run("sync", f, {
      body: { userInitiated: true },
      access: () => { accessCalls++; return response(401); },
      // Un token distinto por pulsación evita que el snapshot viejo parezca actual
      // por casualidad al guardar siempre el mismo refresco sintético.
      refresh: () => {
        refreshCalls++;
        return response(201, { payload: { data: { accessToken: "access-" + n, refreshToken: "refresh-" + n } } });
      },
    });
    assert.equal(f.row.access_token, "access-" + n);
    assert.equal(f.row.refresh_token, "refresh-" + n);
    assert.equal(hits(f), n);
    assert.equal(r.data.code, n === 3 ? undefined : "access_401_after_refresh");
    assert.equal(r.data.authExpired === true, n === 3);
    assert.equal(f.row.status, n === 3 ? "expired" : "active");
    assert.equal(r.data.positions, undefined);
  }
  assert.equal(refreshCalls, 3);
  assert.equal(accessCalls, 6);
});

Deno.test("lectura buena tras refrescar pone a cero y el siguiente fallo vuelve a uno", async () => {
  const f = fixture(); seedHits(f, 2);
  const r = await run("sync", f, { access: (n) => n === 0 ? response(401) : accounts() });
  assert.equal(r.data.ok, true);
  assert.equal(hits(f), 0);
  await run("sync", f, { body: { userInitiated: true }, access: () => response(401) });
  assert.equal(hits(f), 1);
});

function reconnect(f: ReturnType<typeof fixture>) {
  Object.assign(f.row, { access_counter_version: "22222222-2222-4222-8222-222222222222", connection_version: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", access_token: "reconnected-access", refresh_token: "reconnected-refresh", status: "active" });
  f.counters.set("mi-401-tras-refresco:synthetic:" + f.row.access_counter_version, 2);
}
Deno.test("reconexión durante lectura buena: el reset antiguo no borra los dos fallos nuevos", async () => {
  const f = fixture(); seedHits(f, 2); f.beforeWrite = () => reconnect(f);
  const r = await run("sync", f, { access: positionAccounts });
  assert.equal(r.data.ok, false);
  assert.equal(r.data.code, "refresh_raced");
  assert.equal(r.data.positions, undefined);
  assert.equal(hits(f), 2);
  assert.equal(f.row.access_token, "reconnected-access");
  assert.equal(f.row.last_sync, undefined);
});
Deno.test("reconexión durante refresco: ni tokens ni contador ni estado se pisan", async () => {
  const f = fixture(); f.beforeWrite = () => reconnect(f);
  const r = await run("sync", f, { body: { userInitiated: true }, access: () => response(401) });
  assert.equal(r.data.code, "refresh_raced");
  assert.equal(f.row.access_token, "reconnected-access");
  assert.equal(f.row.refresh_token, "reconnected-refresh");
  assert.equal(hits(f), 2);
  assert.equal(f.rates.length, 0);
});
Deno.test("reconexión antes de sumar: el fallo antiguo sólo afecta a su bucket antiguo", async () => {
  const f = fixture(); seedHits(f, 2); f.beforeRate = () => reconnect(f);
  const old = f.row.access_counter_version;
  const r = await run("sync", f, { body: { userInitiated: true }, access: () => response(401) });
  assert.equal(f.counters.get("mi-401-tras-refresco:synthetic:" + old), 3);
  assert.equal(hits(f), 2);
  assert.equal(r.data.authExpired, undefined);
  assert.equal(r.data.code, "refresh_raced");
  assert.equal(f.row.status, "active");
});
Deno.test("reconexión entre sumar y caducar: cero filas no es un acuse", async () => {
  const f = fixture(); seedHits(f, 2);
  f.beforeRate = () => { f.beforeWrite = () => reconnect(f); };
  const r = await run("sync", f, { body: { userInitiated: true }, access: () => response(401) });
  assert.equal(r.data.code, "refresh_raced");
  assert.equal(r.data.authExpired, undefined);
  assert.equal(f.row.status, "active");
  assert.equal(hits(f), 2);
});
Deno.test("sello que falla conserva las posiciones; reconexión que falla tampoco dice conectado", async () => {
  const f = fixture(); seedHits(f, 2); f.saveError = true;
  const r = await run("sync", f, { access: positionAccounts });
  assertPositions(r.data);
  assert.equal(r.data.code, "counter_not_saved");
  assert.equal(hits(f), 2);
  for (const body of [
    { customerId: "synthetic", password: "synthetic", deviceId: "device" },
    { storeTokens: true, deviceId: "device", accessToken: "synthetic" },
  ]) {
    const connect = await run("connect", f, { body });
    assert.equal(connect.status, 503);
    assert.equal(connect.data.connected, undefined);
    assert.equal(hits(f), 2);
  }
});
Deno.test("fallo pasajero no cuenta; limitador caído tampoco caduca", async () => {
  const f = fixture(); seedHits(f, 2);
  const r = await run("sync", f, { body: { userInitiated: true }, access: () => response(401), refresh: () => response(503) });
  assert.equal(r.data.softFail, true);
  assert.equal(hits(f), 2);
  assert.equal(f.rates.length, 0);
  f.rateError = true;
  let accessCalls = 0;
  const unavailable = await run("sync", f, { body: { userInitiated: true }, access: () => { accessCalls++; return response(401); } });
  // Caído, ninguno de los dos cubos frena: se lee el banco (y se reintenta) como siempre.
  assert.equal(unavailable.status, 200);
  assert.equal(unavailable.data.code, "access_401_after_refresh");
  assert.equal(accessCalls, 2);
  assert.equal(hits(f), 2);
  assert.equal(unavailable.data.authExpired, undefined);
  assert.equal(f.row.status, "active");
});
Deno.test("sin migración disponible se avisa sin llamar al banco ni sumar", async () => {
  const f = fixture(); delete f.row.access_counter_version;
  const r = await run("sync", f, { access: () => { throw new Error("no debe llamar"); } });
  assert.equal(r.data.code, "counter_not_available");
  assert.equal(f.rates.length, 0);
});
Deno.test("tope por titular: cada sincronización gasta una, también si hay refresco", async () => {
  const f = fixture();
  for (let n = 1; n <= 2; n++) {
    // La segunda pasa por 401 + refresco + relectura: tres peticiones al banco, una del cubo.
    const r = await run("sync", f, { access: (i) => n === 2 && i === 0 ? response(401) : accounts() });
    assert.equal(r.data.ok, true);
    assert.equal(f.syncRates.length, n);
    assert.equal(JSON.stringify(f.syncRates[n - 1]), JSON.stringify({ bucket: "mi-sync:synthetic", limit: 10, windowSecs: 600 }));
    assert.equal(f.counters.get("mi-sync:synthetic"), n);
  }
  assert.equal(f.rates.length, 0);
});
Deno.test("tope pasado: 429 sin llamar al banco, sin sumar 401 ni caducar; la décima aún entra", async () => {
  // Con dos 401 ya sumados, un tercero caducaría el enlace: es el caso que más daño haría.
  const f = fixture(); seedHits(f, 2); f.counters.set("mi-sync:synthetic", 9);
  let bankCalls = 0;
  const options = {
    body: { userInitiated: true },
    access: () => { bankCalls++; return response(503); },
    refresh: () => { bankCalls++; return refreshed(); },
  };
  const tenth = await run("sync", f, options);
  assert.equal(tenth.status, 200);
  assert.equal(bankCalls, 1);
  const before = JSON.stringify(f.row), writes = f.writes.length;
  options.access = () => { bankCalls++; return response(401); };
  const r = await run("sync", f, options);
  assert.equal(r.status, 429);
  assert.equal(r.data.ok, false);
  assert.equal(r.data.code, "rate");
  assert.equal(r.data.authExpired, undefined);
  assert.equal(bankCalls, 1);
  assert.equal(hits(f), 2);
  assert.equal(f.rates.length, 0);
  assert.equal(f.writes.length, writes);
  assert.equal(JSON.stringify(f.row), before);
  assert.equal(f.row.status, "active");
});

Deno.test("lectura buena concurrente: el fallo viejo tampoco caduca el contador recién reiniciado", async () => {
  const f = fixture(); seedHits(f, 2);
  f.beforeRate = () => {
    f.row.access_counter_version = "33333333-3333-4333-8333-333333333333";
    // Mismo enlace: sólo cambió el contador por una lectura buena más reciente.
    f.counters.set("mi-401-tras-refresco:synthetic:" + f.row.access_counter_version, 1);
  };
  const r = await run("sync", f, { body: { userInitiated: true }, access: () => response(401) });
  assert.equal(r.data.authExpired, undefined);
  assert.equal(hits(f), 1);
  assert.equal(f.row.status, "active");
});

Deno.test("reset viejo tras otro éxito: conserva posiciones y sello sin borrar los nuevos fallos del mismo enlace", async () => {
  const f = fixture(); seedHits(f, 2);
  f.beforeWrite = () => {
    f.row.access_counter_version = "33333333-3333-4333-8333-333333333333";
    f.counters.set("mi-401-tras-refresco:synthetic:" + f.row.access_counter_version, 1);
  };
  const r = await run("sync", f, { access: positionAccounts });
  assertPositions(r.data);
  assert.equal(r.data.code, undefined);
  assert.equal(hits(f), 1);
  assert.equal(f.row.access_counter_version, "33333333-3333-4333-8333-333333333333");
  assert.equal(typeof f.row.last_sync, "string");
  assert.equal(f.writes.length, 1);
  assert.equal(f.writes[0].access_counter_version, undefined);
});
Deno.test("reconexión entre reset perdido y sello: las posiciones antiguas no se aceptan", async () => {
  const f = fixture();
  f.beforeWrite = () => {
    f.row.access_counter_version = "33333333-3333-4333-8333-333333333333";
    f.beforeWrite = () => reconnect(f);
  };
  const r = await run("sync", f, { access: positionAccounts });
  assert.equal(r.data.ok, false);
  assert.equal(r.data.code, "refresh_raced");
  assert.equal(r.data.positions, undefined);
  assert.equal(f.row.last_sync, undefined);
  assert.equal(f.row.access_token, "reconnected-access");
  assert.equal(hits(f), 2);
});
Deno.test("sello tras carrera devuelve error: conserva posiciones y el contador ganador", async () => {
  const f = fixture();
  f.beforeWrite = () => {
    f.row.access_counter_version = "33333333-3333-4333-8333-333333333333";
    f.counters.set("mi-401-tras-refresco:synthetic:" + f.row.access_counter_version, 1);
    f.beforeWrite = () => { f.saveError = true; };
  };
  const r = await run("sync", f, { access: positionAccounts });
  assertPositions(r.data);
  assert.equal(r.data.code, "counter_not_saved");
  assert.equal(hits(f), 1);
  assert.equal(f.row.last_sync, undefined);
});
Deno.test("sello lanza por red: conserva igualmente todas las posiciones leídas", async () => {
  const f = fixture(); seedHits(f, 2); f.saveThrows = true;
  const r = await run("sync", f, { access: positionAccounts });
  assertPositions(r.data);
  assert.equal(r.data.code, "counter_not_saved");
  assert.equal(hits(f), 2);
  assert.equal(f.row.last_sync, undefined);
});
Deno.test("sello tras carrera lanza por red: conserva posiciones sin reset ficticio", async () => {
  const f = fixture();
  f.beforeWrite = () => {
    f.row.access_counter_version = "33333333-3333-4333-8333-333333333333";
    f.counters.set("mi-401-tras-refresco:synthetic:" + f.row.access_counter_version, 1);
    f.beforeWrite = () => { f.saveThrows = true; };
  };
  const r = await run("sync", f, { access: positionAccounts });
  assertPositions(r.data);
  assert.equal(r.data.code, "counter_not_saved");
  assert.equal(hits(f), 1);
  assert.equal(f.row.last_sync, undefined);
});
Deno.test("sello del mismo enlace no reactiva el estado que cambió tras otra lectura", async () => {
  const f = fixture();
  f.beforeWrite = () => {
    f.row.access_counter_version = "33333333-3333-4333-8333-333333333333";
    f.row.status = "expired";
    f.counters.set("mi-401-tras-refresco:synthetic:" + f.row.access_counter_version, 3);
  };
  const r = await run("sync", f, { access: positionAccounts });
  assertPositions(r.data);
  assert.equal(f.row.status, "expired");
  assert.equal(hits(f), 3);
  assert.equal(typeof f.row.last_sync, "string");
});
