#!/usr/bin/env node
/**
 * La alerta de caída no puede depender de la red ni de un secreto de verdad:
 * fetch y gh se simulan. Cubre el caso sano, dos fallos seguidos, la vuelta y
 * que la clave no salga en lo que se imprime ni en el issue.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  APP_URL, FUNCION, VERSION_URL, REST_RUTA, comprobar, configPublica, envConPublica, decidir, ejecutar, redactar, urlSupabase,
} from "../scripts/uptime.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLAVE = "anon-de-prueba-9f3c1a";
const BASE = "https://proyecto.supabase.co";
const VERSION_JSON = JSON.stringify({ version: "4.26.285", url: "https://x/bundle.zip" });

function envBase(extra) {
  return { SUPABASE_URL: BASE, SUPABASE_ANON_KEY: CLAVE, ...extra };
}

function respuesta(status, body) {
  return new Response(body == null ? "" : body, { status });
}

function fetchSano() {
  const vistas = [];
  const fetchImpl = async (url, init = {}) => {
    vistas.push({ url: String(url), method: init.method, headers: init.headers || {}, redirect: init.redirect });
    if (String(url) === VERSION_URL) return respuesta(200, VERSION_JSON);
    if (String(url) === APP_URL) return respuesta(200, "<!doctype html><title>Aely</title><p>hola</p>");
    if (String(url) === BASE + REST_RUTA) return respuesta(200, "[]");
    if (String(url) === BASE + "/functions/v1/" + FUNCION) return respuesta(200, "ok");
    throw new Error("url inesperada " + url);
  };
  return { fetchImpl, vistas };
}

function ghQue(mapa) {
  const llamadas = [];
  const gh = async (args) => {
    llamadas.push(args.slice());
    const clave = args[0] + " " + args[1];
    if (mapa[clave]) return mapa[clave](args);
    if (args[0] === "label" && args[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
    if (args[0] === "label" && args[1] === "create") return { status: 0, stdout: "", stderr: "" };
    if (args[0] === "issue" && args[1] === "list") return { status: 0, stdout: "[]", stderr: "" };
    if (args[0] === "run" && args[1] === "list") {
      return { status: 0, stdout: JSON.stringify([{ databaseId: 9, status: "completed", conclusion: "success" }]), stderr: "" };
    }
    return { status: 0, stdout: "", stderr: "" };
  };
  return { gh, llamadas };
}

function sinClave(texto) {
  assert.equal(String(texto).includes(CLAVE), false, "la clave anon ha salido en la salida");
  assert.equal(String(texto).includes("Bearer " + CLAVE), false);
}

const logsDe = () => {
  const lineas = [];
  return { lineas, log: (l) => lineas.push(l) };
};

console.log("uptime");
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log("  ✓ " + name); };

await t("sano: 200 con título, REST 2xx y OPTIONS de la función sin 5xx", async () => {
  const { fetchImpl, vistas } = fetchSano();
  const r = await comprobar({ env: envBase(), fetch: fetchImpl, reintentos: 0, timeoutMs: 50 });
  assert.equal(r.ok, true);
  assert.equal(r.configurado, true);
  assert.deepEqual(r.fallos, []);
  assert.equal(vistas.length, 4);
  const pagina = vistas[0];
  const version = vistas[1];
  assert.equal(version.url, VERSION_URL);
  assert.equal(version.headers.apikey, undefined, "version.json no recibe la clave");
  vistas.splice(1, 1);
  assert.equal(pagina.url, APP_URL);
  assert.equal(pagina.method, "GET");
  assert.equal(pagina.headers.apikey, undefined, "la página no recibe la clave");
  assert.equal(pagina.headers.Authorization, undefined);
  const rest = vistas[1];
  assert.equal(rest.url, BASE + REST_RUTA);
  assert.equal(rest.redirect, "manual");
  assert.equal(rest.headers.apikey, CLAVE);
  const fn = vistas[2];
  assert.equal(fn.method, "OPTIONS");
  assert.equal(fn.url, BASE + "/functions/v1/" + FUNCION);
  assert.equal(fn.headers.Authorization, "Bearer " + CLAVE);
  const { lineas, log } = logsDe();
  const out = await ejecutar({ env: envBase(), fetch: fetchImpl, log, reintentos: 0, timeoutMs: 50 });
  assert.equal(out.codigo, 0);
  assert.equal(out.accion, "nada");
  sinClave(lineas.join("\n"));
});

await t("un 401 de la función no es caída; un 5xx sí", async () => {
  const fetchImpl = async (url) => {
    if (String(url) === VERSION_URL) return respuesta(200, VERSION_JSON);
    // Con el nombre nuevo (Fuvy, 12/12/2026): el resto de casos siguen con Aely, así quedan los dos.
    if (String(url) === APP_URL) return respuesta(200, "<title>Fuvy</title>");
    if (String(url).includes("/rest/v1/")) return respuesta(200, "{}");
    return respuesta(401, "unauthorized");
  };
  const bien = await comprobar({ env: envBase(), fetch: fetchImpl, reintentos: 0, timeoutMs: 50 });
  assert.equal(bien.ok, true);
  const caida = await comprobar({
    env: envBase(), reintentos: 0, timeoutMs: 50,
    fetch: async (url) => String(url).includes("/functions/") ? respuesta(503, "down") : fetchImpl(url),
  });
  assert.equal(caida.ok, false);
  assert.deepEqual(caida.fallos.map((f) => f.id), ["funcion"]);
  assert.equal(caida.fallos[0].detalle, "HTTP 503");
});

await t("dos intentos mal y el tercero bien siguen siendo sano", async () => {
  let pagina = 0;
  const fetchImpl = async (url) => {
    if (String(url) === VERSION_URL) return respuesta(200, VERSION_JSON);
    if (String(url) === APP_URL) {
      pagina++;
      if (pagina < 3) throw new Error("blip " + CLAVE);
      return respuesta(200, "<title> Aely </title>");
    }
    if (String(url).includes("/rest/v1/")) return respuesta(200, "{}");
    return respuesta(200, "ok");
  };
  const r = await comprobar({ env: envBase(), fetch: fetchImpl, reintentos: 2, timeoutMs: 50, pausa: async () => {} });
  assert.equal(r.ok, true);
  assert.equal(pagina, 3);
});

await t("caída: la segunda vez abre «Caída: …»; la primera no", async () => {
  const fetchMal = async (url) => {
    if (String(url) === APP_URL) return respuesta(500, "rota " + CLAVE);
    if (String(url).includes("/rest/v1/")) return respuesta(503, CLAVE);
    return respuesta(502, CLAVE);
  };
  const primera = ghQue({});
  const { lineas, log } = logsDe();
  const uno = await ejecutar({
    env: envBase(), fetch: fetchMal, gh: primera.gh, forzarGh: true, log, reintentos: 0, timeoutMs: 50,
  });
  assert.equal(uno.codigo, 1);
  assert.equal(uno.accion, "nada");
  assert.equal(primera.llamadas.some((a) => a[1] === "create"), false);
  sinClave(lineas.join("\n"));

  const segunda = ghQue({
    "run list": () => ({ status: 0, stdout: JSON.stringify([{ databaseId: 4, status: "completed", conclusion: "failure" }]), stderr: "" }),
  });
  const logs2 = logsDe();
  const dos = await ejecutar({
    env: envBase(), fetch: fetchMal, gh: segunda.gh, forzarGh: true, log: logs2.log, reintentos: 0, timeoutMs: 50,
  });
  assert.equal(dos.codigo, 1);
  assert.equal(dos.accion, "abrir");
  assert.equal(dos.titulo, "Caída: página, versión publicada, base de datos, función de ayuda");
  assert.match(dos.cuerpo, /dos veces seguidas/);
  assert.match(dos.cuerpo, /No hay datos de cuentas/);
  const crear = segunda.llamadas.find((a) => a[0] === "issue" && a[1] === "create");
  assert.ok(crear);
  assert.equal(crear[crear.indexOf("--title") + 1], dos.titulo);
  assert.equal(crear[crear.indexOf("--label") + 1], "uptime");
  sinClave(logs2.lineas.join("\n") + "\n" + dos.cuerpo + "\n" + crear.join("\n"));
  const soloBase = decidir({
    configurado: true, ok: false, anteriorFallo: true, issues: [],
    fallos: [{ id: "rest", que: "base de datos", detalle: "HTTP 503" }],
  });
  assert.equal(soloBase.titulo, "Caída: base de datos");
});

await t("si ya hay un issue con la etiqueta, comenta y no abre otro", async () => {
  const { gh, llamadas } = ghQue({
    "issue list": () => ({ status: 0, stdout: JSON.stringify([{ number: 12, title: "Caída: página" }]), stderr: "" }),
    "run list": () => ({ status: 0, stdout: JSON.stringify([{ databaseId: 4, status: "completed", conclusion: "failure" }]), stderr: "" }),
  });
  const out = await ejecutar({
    env: envBase(), forzarGh: true, gh, reintentos: 0, timeoutMs: 50, log: () => {},
    fetch: async (url) => String(url) === VERSION_URL ? respuesta(200, VERSION_JSON) : String(url) === APP_URL ? respuesta(200, "<title>Aely</title>") : respuesta(500, "x"),
  });
  assert.equal(out.accion, "comentar");
  assert.equal(out.titulo, "Caída: base de datos, función de ayuda");
  assert.ok(llamadas.some((a) => a[0] === "issue" && a[1] === "comment" && a[2] === "12"));
  assert.equal(llamadas.some((a) => a[1] === "create"), false);
  sinClave(out.cuerpo);
});

await t("recuperación: al volver cierra el issue abierto", async () => {
  const { fetchImpl } = fetchSano();
  const { gh, llamadas } = ghQue({
    "issue list": () => ({ status: 0, stdout: JSON.stringify([{ number: 8, title: "Caída: página" }]), stderr: "" }),
  });
  const { lineas, log } = logsDe();
  const out = await ejecutar({
    env: envBase(), fetch: fetchImpl, gh, forzarGh: true, log, reintentos: 0, timeoutMs: 50,
  });
  assert.equal(out.codigo, 0);
  assert.equal(out.accion, "cerrar");
  assert.match(out.cuerpo, /Ha vuelto/);
  const cerrar = llamadas.find((a) => a[0] === "issue" && a[1] === "close");
  assert.deepEqual(cerrar.slice(0, 3), ["issue", "close", "8"]);
  assert.equal(cerrar[cerrar.indexOf("--comment") + 1], out.cuerpo);
  sinClave(lineas.join("\n") + out.cuerpo);
});

await t("sin secretos en la salida aunque el error y gh los repitan", async () => {
  const fetchImpl = async () => { throw Object.assign(new Error("red " + CLAVE), { name: "Error" }); };
  const { gh } = ghQue({
    "run list": () => ({ status: 0, stdout: JSON.stringify([{ databaseId: 3, status: "completed", conclusion: "failure" }]), stderr: "" }),
    "issue create": () => ({ status: 1, stdout: "", stderr: "rechazado " + CLAVE }),
  });
  const { lineas, log } = logsDe();
  await assert.rejects(() => ejecutar({
    env: envBase({ GH_TOKEN: "token-de-prueba-gh-88" }), fetch: fetchImpl, gh, forzarGh: true, log, reintentos: 0, timeoutMs: 50,
  }), (e) => {
    sinClave(e.message);
    assert.equal(String(e.message).includes("token-de-prueba-gh-88"), false);
    return true;
  });
  sinClave(lineas.join("\n"));
  assert.equal(redactar("apikey " + CLAVE, [CLAVE]).includes(CLAVE), false);
});

await t("sin URL válida o sin clave no llama a la red ni abre issue", async () => {
  let llamadas = 0;
  const fetchImpl = async () => { llamadas++; return respuesta(200, "<title>Aely</title>"); };
  const r = await ejecutar({
    env: { SUPABASE_URL: "https://evil.example/roba", SUPABASE_ANON_KEY: CLAVE, SUPABASE_PROJECT_REF: "abc123def4567890" },
    fetch: fetchImpl, reintentos: 0, log: () => {},
  });
  assert.equal(r.codigo, 2);
  assert.equal(llamadas, 0);
  assert.equal(urlSupabase({ SUPABASE_URL: "", SUPABASE_PROJECT_REF: "abc123def4567890" }), "https://abc123def4567890.supabase.co");
  assert.equal(urlSupabase({ SUPABASE_PROJECT_REF: "../ingest" }), "");
  const porRef = fetchSano();
  const ok = await comprobar({
    env: { SUPABASE_PROJECT_REF: "abc123def4567890", SUPABASE_ANON_KEY: CLAVE },
    fetch: async (url, init) => {
      if (String(url).startsWith("https://abc123def4567890.supabase.co")) {
        return String(url).includes("/functions/") ? respuesta(200, "ok") : respuesta(200, "{}");
      }
      return porRef.fetchImpl(url, init);
    },
    reintentos: 0, timeoutMs: 50,
  });
  assert.equal(ok.ok, true);
});

await t("el tiempo de una comprobación tiene tope", async () => {
  const fetchImpl = (url, init) => new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(respuesta(200, "<title>Aely</title>")), 5000);
    const abort = () => { clearTimeout(t); const e = new Error("tarde"); e.name = "TimeoutError"; reject(e); };
    if (init.signal) init.signal.addEventListener("abort", abort, { once: true });
  });
  const empezado = Date.now();
  const r = await comprobar({ env: envBase(), fetch: fetchImpl, reintentos: 0, timeoutMs: 40 });
  assert.ok(Date.now() - empezado < 2000, "el tope de 40 ms no se ha respetado");
  assert.equal(r.ok, false);
  assert.ok(r.fallos.every((f) => f.detalle === "tiempo agotado"));
});

await t("el fichero nuevo no copia la clave anon que ya va en el cliente", async () => {
  const core = fs.readFileSync(path.join(root, "src/modules/00-core.js"), "utf8");
  const m = core.match(/SUPABASE_ANON_KEY:\s*"([^"]+)"/);
  assert.ok(m && m[1].length > 20);
  const script = fs.readFileSync(path.join(root, "scripts/uptime.mjs"), "utf8");
  const test = fs.readFileSync(path.join(root, "tests/uptime.test.mjs"), "utf8");
  assert.equal(script.includes(m[1]), false);
  assert.equal(test.includes(m[1]), false);
  assert.equal(script.includes("SUPABASE_ACCESS_TOKEN"), true);
  assert.match(script, /help-assistant/);
});

await t("el workflow vigila con cron, dispatch y los nombres de supabase.yml", async () => {
  const yml = fs.readFileSync(path.join(root, ".github/workflows/uptime.yml"), "utf8");
  assert.match(yml, /cron:\s*"7,22,37,52 \* \* \* \*"/);
  assert.match(yml, /workflow_dispatch:/);
  assert.match(yml, /vars\.SUPABASE_URL/);
  assert.match(yml, /vars\.SUPABASE_PROJECT_REF/);
  assert.doesNotMatch(yml, /secrets\.SUPABASE_ANON_KEY/, "sin secretos nuevos: la clave anon sale del cliente");
  assert.match(yml, /github\.token/);
  assert.doesNotMatch(yml, /secrets\.SUPABASE_ACCESS_TOKEN/);
  assert.doesNotMatch(yml, /secrets\.SUPABASE_DB_PASSWORD/);
  assert.doesNotMatch(yml, /eyJ[A-Za-z0-9_-]{10,}/);
  assert.match(yml, /node scripts\/uptime\.mjs/);
  assert.match(yml, /issues:\s*write/);
  assert.match(yml, /actions\/checkout@[0-9a-f]{40}/);
  assert.match(yml, /actions\/setup-node@[0-9a-f]{40}/);
  const pasos = fs.readFileSync(path.join(root, "scripts/run-tests.mjs"), "utf8");
  assert.match(pasos, /\["uptime", \["node", "tests\/uptime\.test\.mjs"\]\]/);
});

await t("version.json: 404 o sin versión es caída; con versión, sano", async () => {
  const base = async (url) => {
    if (String(url) === APP_URL) return respuesta(200, "<title>Aely</title>");
    if (String(url).includes("/rest/v1/")) return respuesta(200, "{}");
    return respuesta(200, "ok");
  };
  for (const [st, body, ok] of [[404, "no", false], [200, "{\"url\":\"x\"}", false], [200, "<html>", false], [200, VERSION_JSON, true]]) {
    const r = await comprobar({
      env: envBase(), reintentos: 0, timeoutMs: 50,
      fetch: async (url) => String(url) === VERSION_URL ? respuesta(st, body) : base(url),
    });
    assert.equal(r.ok, ok, st + " " + body);
    if (!ok) assert.deepEqual(r.fallos.map((f) => f.id), ["version"]);
  }
});

await t("sin secreto: URL y clave anon salen de 00-core.js, el secreto manda si está", async () => {
  const core = fs.readFileSync(path.join(root, "src/modules/00-core.js"), "utf8");
  const pub = configPublica(core);
  assert.match(pub.SUPABASE_URL, /^https:\/\/[a-z0-9]+\.supabase\.co$/);
  assert.ok(pub.SUPABASE_ANON_KEY.length > 20);
  const env = envConPublica({}, core);
  assert.equal(env.SUPABASE_URL, pub.SUPABASE_URL);
  assert.equal(env.SUPABASE_ANON_KEY, pub.SUPABASE_ANON_KEY);
  const conSecreto = envConPublica({ SUPABASE_ANON_KEY: CLAVE, SUPABASE_URL: BASE }, core);
  assert.equal(conSecreto.SUPABASE_ANON_KEY, CLAVE);
  assert.equal(conSecreto.SUPABASE_URL, BASE);
  assert.deepEqual(configPublica(""), { SUPABASE_URL: "", SUPABASE_ANON_KEY: "" });
});

await t("workflow y script sin secretos nuevos ni correo personal", async () => {
  const yml = fs.readFileSync(path.join(root, ".github/workflows/uptime.yml"), "utf8");
  const script = fs.readFileSync(path.join(root, "scripts/uptime.mjs"), "utf8");
  for (const txt of [yml, script]) {
    assert.doesNotMatch(txt, /@(gmail|hotmail|outlook|yahoo|icloud)\./i);
    assert.doesNotMatch(txt, /eyJ[A-Za-z0-9_-]{10,}/);
  }
  const secretos = [...yml.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]);
  assert.deepEqual(secretos, []);
});

await t("REST: 42501 de Postgres es base viva; 401 de clave mala o 5xx, caída", async () => {
  const resto = async (url) => {
    if (String(url) === VERSION_URL) return respuesta(200, VERSION_JSON);
    if (String(url) === APP_URL) return respuesta(200, "<title>Aely</title>");
    return respuesta(200, "ok");
  };
  const casos = [
    [401, JSON.stringify({ code: "42501", message: "permission denied" }), true],
    [401, JSON.stringify({ message: "Invalid API key" }), false],
    [404, JSON.stringify({ code: "PGRST205" }), false],
    [503, "down", false],
  ];
  for (const [st, body, ok] of casos) {
    const r = await comprobar({
      env: envBase(), reintentos: 0, timeoutMs: 50,
      fetch: async (url) => String(url).includes("/rest/v1/") ? respuesta(st, body) : resto(url),
    });
    assert.equal(r.ok, ok, st + " " + body);
  }
});

console.log(n + " ✓");
