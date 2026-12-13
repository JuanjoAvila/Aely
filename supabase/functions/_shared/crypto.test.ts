import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decryptSecret, encryptSecret } from "./crypto.ts";
import { recifrarPendientes } from "./recifrar.ts";
import { miConClaveVieja } from "./token_store.ts";

Deno.test("crypto: round-trip con clave de prueba", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32));
  let s = "";
  for (let i = 0; i < key.length; i++) s += String.fromCharCode(key[i]);
  Deno.env.set("TOKEN_ENCRYPTION_KEY", btoa(s));

  const plain = "refresh-token-demo-12345";
  const enc = await encryptSecret(plain);
  assertEquals(typeof enc, "string");
  assertEquals(enc!.startsWith("enc:v1:"), true);
  const dec = await decryptSecret(enc);
  assertEquals(dec, plain);
});

Deno.test("crypto: plaintext legacy sin prefijo", async () => {
  Deno.env.delete("TOKEN_ENCRYPTION_KEY");
  const legacy = "access-plaintext-legacy";
  assertEquals(await decryptSecret(legacy), legacy);
});

// P2-04: sin clave, por defecto se guarda en claro como antes, pero queda UNA línea ENC_MISSING
// en el log y sin el secreto; con TOKEN_ENCRYPTION_REQUIRED=1 no se guarda nada en claro.
Deno.test("crypto: sin clave avisa una vez, sin el secreto, y sigue guardando", async () => {
  Deno.env.delete("TOKEN_ENCRYPTION_KEY");
  Deno.env.delete("TOKEN_ENCRYPTION_REQUIRED");
  const logs: string[] = [];
  const original = console.error;
  console.error = (...a: unknown[]) => { logs.push(a.map(String).join(" ")); };
  try {
    assertEquals(await encryptSecret("secreto-sintetico-1"), "secreto-sintetico-1");
    assertEquals(await encryptSecret("secreto-sintetico-2"), "secreto-sintetico-2");
  } finally { console.error = original; }
  assertEquals(logs.length, 1);
  assertEquals(logs[0].startsWith("ENC_MISSING"), true);
  assertEquals(logs.some((l) => l.includes("secreto-sintetico")), false);
});

Deno.test("crypto: modo estricto sin clave no guarda en claro", async () => {
  Deno.env.delete("TOKEN_ENCRYPTION_KEY");
  Deno.env.set("TOKEN_ENCRYPTION_REQUIRED", "1");
  try {
    let error: unknown = null;
    try { await encryptSecret("secreto-sintetico"); } catch (e) { error = e; }
    assertEquals(String((error as Error)?.message || "").startsWith("ENC_MISSING"), true);
    assertEquals(String((error as Error)?.message || "").includes("secreto-sintetico"), false);
    // Leer lo viejo en claro sigue valiendo: es lo que deja recifrarlo.
    assertEquals(await decryptSecret("legacy-plano"), "legacy-plano");
    // Vacío y ya cifrado no necesitan clave.
    assertEquals(await encryptSecret(""), "");
    assertEquals(await encryptSecret("enc:v1:AAAA"), "enc:v1:AAAA");
  } finally { Deno.env.delete("TOKEN_ENCRYPTION_REQUIRED"); }
});

Deno.test("crypto: modo estricto con clave cifra normal", async () => {
  Deno.env.set("TOKEN_ENCRYPTION_KEY", btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))));
  Deno.env.set("TOKEN_ENCRYPTION_REQUIRED", "1");
  try {
    const enc = await encryptSecret("secreto-sintetico");
    assertEquals(enc!.startsWith("enc:v1:"), true);
    assertEquals(await decryptSecret(enc), "secreto-sintetico");
  } finally { Deno.env.delete("TOKEN_ENCRYPTION_REQUIRED"); Deno.env.delete("TOKEN_ENCRYPTION_KEY"); }
});

// ── Rotación de la clave (s25, 13/12) ──────────────────────────────────────────────────────
// Con TOKEN_ENCRYPTION_KEY_OLD puesta se lee lo cifrado con la clave anterior, pero nunca se
// escribe con ella. Todas las claves de aquí son aleatorias y de usar y tirar.
const claveNueva = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
async function conClaves<T>(key: string | null, old: string | null, fn: () => Promise<T>): Promise<T> {
  const pon = (n: string, v: string | null) => v == null ? Deno.env.delete(n) : Deno.env.set(n, v);
  pon("TOKEN_ENCRYPTION_KEY", key); pon("TOKEN_ENCRYPTION_KEY_OLD", old);
  try { return await fn(); } finally { pon("TOKEN_ENCRYPTION_KEY", null); pon("TOKEN_ENCRYPTION_KEY_OLD", null); }
}
async function fallo(fn: () => Promise<unknown>): Promise<string | null> {
  try { await fn(); return null; } catch (e) { return String(e); }
}

Deno.test("rotación: lo cifrado con la clave anterior se lee, y lo nuevo sale con la nueva", async () => {
  const vieja = claveNueva(), nueva = claveNueva();
  const antes = await conClaves(vieja, null, () => encryptSecret("sesion-sintetica"));
  assertEquals(await conClaves(nueva, vieja, () => decryptSecret(antes)), "sesion-sintetica");
  const despues = await conClaves(nueva, vieja, () => encryptSecret("sesion-sintetica"));
  assertEquals(despues!.startsWith("enc:v1:"), true);
  assertEquals(await conClaves(nueva, null, () => decryptSecret(despues)), "sesion-sintetica");
  assertEquals(await fallo(() => conClaves(vieja, null, () => decryptSecret(despues))) !== null, true);
  // Vuelta atrás: las dos claves intercambiadas leen las dos generaciones.
  assertEquals(await conClaves(vieja, nueva, () => decryptSecret(despues)), "sesion-sintetica");
  assertEquals(await conClaves(vieja, nueva, () => decryptSecret(antes)), "sesion-sintetica");
});

Deno.test("rotación: sin la clave anterior, o con otra, lo viejo sigue fallando", async () => {
  const vieja = claveNueva(), nueva = claveNueva();
  const antes = await conClaves(vieja, null, () => encryptSecret("sesion-sintetica"));
  assertEquals(await fallo(() => conClaves(nueva, null, () => decryptSecret(antes))) !== null, true);
  assertEquals(await fallo(() => conClaves(nueva, claveNueva(), () => decryptSecret(antes))) !== null, true);
});

Deno.test("rotación: un dato manipulado falla con las dos claves puestas", async () => {
  const vieja = claveNueva(), nueva = claveNueva();
  for (const k of [vieja, nueva]) {
    const enc = (await conClaves(k, null, () => encryptSecret("sesion-sintetica")))!;
    const bytes = Uint8Array.from(atob(enc.slice(7)), (c) => c.charCodeAt(0));
    bytes[bytes.length - 1] ^= 1;
    const roto = "enc:v1:" + btoa(String.fromCharCode(...bytes));
    assertEquals(await fallo(() => conClaves(nueva, vieja, () => decryptSecret(roto))) !== null, true);
  }
});

Deno.test("rotación: clave anterior mal formada da un error claro y sin su valor", async () => {
  const vieja = claveNueva(), nueva = claveNueva();
  const antes = await conClaves(vieja, null, () => encryptSecret("sesion-sintetica"));
  const actual = await conClaves(nueva, null, () => encryptSecret("otra-sintetica"));
  for (const mala of ["no es base64 %%", btoa("corta-sintetica")]) {
    const msg = await fallo(() => conClaves(nueva, mala, () => decryptSecret(antes)));
    assertEquals(msg!.includes("TOKEN_ENCRYPTION_KEY_OLD debe ser 32 bytes en base64"), true);
    assertEquals(msg!.includes(mala), false);
    // Lo que ya abre la clave actual no depende de la vieja: no se deja a nadie sin banco.
    assertEquals(await conClaves(nueva, mala, () => decryptSecret(actual)), "otra-sintetica");
  }
});

// ── Recifrado de lo guardado ───────────────────────────────────────────────────────────────
type Fila = Record<string, string | null>;
// BD mínima que filtra de verdad: una escritura condicionada que no casa no toca nada.
function bd(tablas: Record<string, Fila[]>, op: { caida?: string; antesDeEscribir?: (tabla: string) => void } = {}) {
  const escrituras: string[] = [];
  return { escrituras, from: (tabla: string) => ({
    select: () => {
      const q = { order: () => q, range: async (a: number, b: number) => tabla === op.caida
        ? { data: null, error: { code: "synthetic" } }
        : { data: tablas[tabla].slice(a, b + 1).map((f) => ({ ...f })), error: null } };
      return q;
    },
    update: (patch: Fila) => {
      const filtros: [string, string | null][] = [];
      const q = {
        eq: (c: string, v: string) => { filtros.push([c, v]); return q; },
        is: (c: string, v: null) => { filtros.push([c, v]); return q; },
        select: async () => {
          op.antesDeEscribir?.(tabla);
          const casan = tablas[tabla].filter((f) => filtros.every(([c, v]) => f[c] === v));
          casan.forEach((f) => { Object.assign(f, patch); escrituras.push(tabla); });
          return { data: casan, error: null };
        },
      };
      return q;
    },
  }) };
}
async function callado<T>(fn: () => Promise<T>): Promise<{ r: T; log: string }> {
  const original = console.log, lineas: string[] = [];
  console.log = (...a: unknown[]) => { lineas.push(a.map(String).join(" ")); };
  try { return { r: await fn(), log: lineas.join("\n") }; } finally { console.log = original; }
}
async function escenario() {
  const vieja = claveNueva(), nueva = claveNueva();
  const v = (s: string) => conClaves(vieja, null, () => encryptSecret(s));
  const n = (s: string) => conClaves(nueva, null, () => encryptSecret(s));
  const tablas: Record<string, Fila[]> = {
    bank_links: [{ id: "b1", session_id: await v("ses-1") }, { id: "b2", session_id: await n("ses-2") }, { id: "b3", session_id: null }, { id: "b4", session_id: "ses-legacy" }],
    myinvestor_links: [{ user_id: "u1", access_token: await n("acc"), refresh_token: await v("ref") }],
    broker_links: [{ user_id: "u1", broker: "kraken", cred_a: await v("ka"), cred_b: await v("kb") }, { user_id: "u2", broker: "ibkr", cred_a: null, cred_b: null }],
  };
  return { vieja, nueva, tablas };
}

Deno.test("recifrado: pasa todo a la clave nueva, dice cuánto y la vieja ya sobra", async () => {
  const { vieja, nueva, tablas } = await escenario();
  const intacta = tablas.bank_links[1].session_id, db = bd(tablas);
  const { r, log } = await callado(() => conClaves(nueva, vieja, () => recifrarPendientes(db)));
  assertEquals(r, {
    bank_links: { filas: 4, recifradas: 1, pendientes: 0, ilegibles: 0, completo: true },
    myinvestor_links: { filas: 1, recifradas: 1, pendientes: 0, ilegibles: 0, completo: true },
    broker_links: { filas: 2, recifradas: 1, pendientes: 0, ilegibles: 0, completo: true },
  });
  assertEquals(tablas.bank_links[1].session_id, intacta);
  const leidos = await conClaves(nueva, null, async () => [
    await decryptSecret(tablas.bank_links[0].session_id), await decryptSecret(tablas.myinvestor_links[0].access_token),
    await decryptSecret(tablas.myinvestor_links[0].refresh_token), await decryptSecret(tablas.broker_links[0].cred_a), await decryptSecret(tablas.broker_links[0].cred_b)]);
  assertEquals(leidos, ["ses-1", "acc", "ref", "ka", "kb"]);
  // El log es para mirarlo en el panel: recuentos, sin ids, cifrados ni claves.
  assertEquals(log, "ENC_ROTACION " + JSON.stringify(r));
  const otra = bd(tablas);
  await callado(() => conClaves(nueva, vieja, () => recifrarPendientes(otra)));
  assertEquals(otra.escrituras, []);
});

Deno.test("recifrado: sin rotación no toca la BD, y sin clave nueva válida no guarda en claro", async () => {
  const { vieja, nueva, tablas } = await escenario();
  const db = bd(tablas), antes = JSON.stringify(tablas);
  assertEquals(await conClaves(nueva, null, () => recifrarPendientes({ from: () => { throw new Error("no debe leer"); } })), null);
  for (const mala of [null, btoa("corta")]) {
    const { r } = await callado(() => conClaves(mala, vieja, () => recifrarPendientes(db)));
    assertEquals(Object.values(r!).some((t) => t.completo), false);
  }
  assertEquals(JSON.stringify(tablas), antes);
});

Deno.test("recifrado: una reconexión a la vez gana, y una tabla caída no pasa por cero", async () => {
  const { vieja, nueva, tablas } = await escenario();
  const db = bd(tablas, { caida: "broker_links", antesDeEscribir: (t) => { if (t === "bank_links") tablas.bank_links[0].session_id = "reconectado"; } });
  const { r } = await callado(() => conClaves(nueva, vieja, () => recifrarPendientes(db)));
  assertEquals(tablas.bank_links[0].session_id, "reconectado");
  assertEquals(r!.bank_links.pendientes, 1);
  assertEquals(r!.broker_links.completo, false);
});

Deno.test("recifrado: más de una página y tope de escrituras por pasada", async () => {
  const vieja = claveNueva(), nueva = claveNueva();
  const s = await conClaves(vieja, null, () => encryptSecret("ses"));
  const tablas = { bank_links: Array.from({ length: 501 }, (_, i) => ({ id: "b" + i, session_id: s })), myinvestor_links: [], broker_links: [] };
  const pasada = async () => (await callado(() => conClaves(nueva, vieja, () => recifrarPendientes(bd(tablas))))).r!.bank_links;
  assertEquals(await pasada(), { filas: 501, recifradas: 200, pendientes: 301, ilegibles: 0, completo: true });
  await pasada();
  assertEquals(await pasada(), { filas: 501, recifradas: 101, pendientes: 0, ilegibles: 0, completo: true });
});

Deno.test("recifrado: ilegible se cuenta aparte, y la fila de MyInvestor avisa aunque solo falte el refresco", async () => {
  const { vieja, nueva, tablas } = await escenario();
  tablas.bank_links[0].session_id = await conClaves(claveNueva(), null, () => encryptSecret("perdida"));
  assertEquals(await conClaves(nueva, vieja, () => miConClaveVieja(tablas.myinvestor_links[0])), true);
  assertEquals(await conClaves(nueva, null, () => miConClaveVieja(tablas.myinvestor_links[0])), false);
  const { r } = await callado(() => conClaves(nueva, vieja, () => recifrarPendientes(bd(tablas))));
  assertEquals(r!.bank_links, { filas: 4, recifradas: 0, pendientes: 0, ilegibles: 1, completo: true });
  assertEquals(await conClaves(nueva, vieja, () => miConClaveVieja(tablas.myinvestor_links[0])), false);
});
