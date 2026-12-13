import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decryptSecret, encryptSecret } from "./crypto.ts";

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
