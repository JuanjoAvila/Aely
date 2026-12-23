/* EL ENLACE DE «RECUPERAR CONTRASEÑA» (23/12/2026). En un navegador limpio salía la bienvenida y nunca se pedía
 * la contraseña nueva: la librería avisa una sola vez y la app aún no escuchaba. Aquí se abre el enlace, simulado
 * y con la nube por red, en un navegador limpio, en uno con otra cuenta y con la app abierta en otra pestaña. */
import { test, expect } from "@playwright/test";
import { nubeFalsa } from "./helpers/nube-falsa.mjs";
test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 }, serviceWorkers: "block" });
test.describe.configure({ timeout: 120_000, mode: "parallel" });

const CLAVE = "una-clave-de-prueba-larga", NUEVA = "otra-clave-de-prueba-larga", UNO = "uno@example.invalid", DOS = "dos@example.invalid";
const ID2 = "00000000-0000-4000-8000-0000000000e2";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const enlace = (id) => "/#access_token=" + b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated" }) + ".x"
  + "&expires_in=3600&refresh_token=r-" + id + "&token_type=bearer&type=recovery";
const MAL = "error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";
const nueva = (page) => page.getByText("Nueva contraseña", { exact: true });
const roto = (page) => page.getByText("Este enlace no ha funcionado", { exact: true });
const guardar = (page) => page.getByRole("button", { name: "Guardar contraseña" });
const lista = (page) => page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
const local = (page) => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}"), g = JSON.parse(localStorage.getItem("micartera_v3_exp") || "[]");
  return { cuentas: (s.accounts || []).map((a) => a.ent + ":" + a.value), gastos: g.length }; });
const enNube = (nube, id) => { const f = (nube.tablas.app_state || []).find((r) => r.user_id === id); return f ? (f.data.accounts || []).map((a) => a.ent + ":" + a.value) : []; };

/** Nube con la cuenta 2 dada de alta. `ms`: lo que tarda en validar el enlace; `cambios`: quién pone qué contraseña. */
async function monta(context, ms = 0) {
  const nube = await nubeFalsa(context), cambios = [], pedidos = [];
  nube.usuarios.set(DOS, { id: ID2, email: DOS, clave: CLAVE });
  await context.route("**/auth/v1/user", async (r) => {
    const q = r.request();
    if (q.method() === "PUT") cambios.push([JSON.parse(Buffer.from(q.headers().authorization.split(".")[1], "base64url").toString()).sub, q.postDataJSON().password]);
    else if (q.method() === "GET" && ms) await new Promise((x) => setTimeout(x, ms));
    return r.fallback(); });
  await context.route("**/auth/v1/recover**", (r) => { if (r.request().method() === "POST") pedidos.push(r.request().postDataJSON().email); return r.fallback(); });
  return { nube, cambios, pedidos };
}
// Ni en la barra, ni en el historial, ni copiado en el disco fuera de la sesión de la librería.
async function sinToken(page) {
  expect(page.url()).not.toMatch(/token|error|code/);
  const cdp = await page.context().newCDPSession(page), { entries } = await cdp.send("Page.getNavigationHistory");
  expect(entries.filter((e) => /access_token|refresh_token|error_code|code=/.test(e.url)), "ni en el historial").toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => !/auth-token$/.test(k) && /access_token|refresh_token/.test(localStorage.getItem(k))))).toEqual([]);
}
async function pon(page, clave) { await page.locator('input[autocomplete="new-password"]').fill(clave); await guardar(page).click(); }
async function alta(page) { // la cuenta 1, con 80 € en efectivo
  await page.goto("/"); await lista(page);
  await page.locator(".v4-ob-link").nth(1).click();
  await page.locator('input[type="email"]').fill(UNO); await page.locator('input[type="password"]').fill(CLAVE);
  await page.getByTestId("auth-accept").locator("input").check();
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByTestId("auth-title")).toHaveCount(0);
  await page.locator(".v4-ob-skip").click();
  await page.locator(".tour-btns button").first().click({ timeout: 10_000 });
  await expect(page.locator(".tour-wrap")).toHaveCount(0);
  await page.getByRole("button", { name: "Entendido" }).first().click({ timeout: 1500 }).catch(() => {});
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  const raiz = page.locator(".page-scroll-host");
  await raiz.getByTestId("cartera-mas").click(); await raiz.getByRole("button", { name: "+ Efectivo" }).click();
  await page.locator(".tabsheet input").last().fill("80"); await page.locator(".tabsheet button").last().click();
}
async function conUno(page, x) {
  await alta(page); const id = x.nube.usuarios.get(UNO).id;
  await expect.poll(() => enNube(x.nube, id), { timeout: 15_000 }).toEqual(["efectivo:80"]);
  return id;
}
async function nadaMezclado(page, x, id1) {
  expect(await local(page), "la 2 no ve lo de la 1").toEqual({ cuentas: [], gastos: 0 });
  expect(enNube(x.nube, ID2), "ni le sube").toEqual([]);
  expect(enNube(x.nube, id1), "y la nube de la 1 sigue igual").toEqual(["efectivo:80"]);
}

// Con el código de antes salía solo cuando la nube tardaba más que la app en arrancar (el caso de 3 s): esa era la causa.
for (const ms of [3000, 0]) test("navegador limpio: pide la contraseña nueva, con la nube a " + ms + " ms", async ({ page, context }) => {
  await monta(context, ms); await page.goto(enlace(ID2)); await lista(page);
  await expect(nueva(page)).toBeVisible({ timeout: 15_000 });
});

test("la contraseña va delante; la bienvenida, después; y al ponerla no se vuelve a pedir", async ({ page, context }) => {
  const x = await monta(context); await page.goto(enlace(ID2)); await lista(page);
  await expect(nueva(page)).toBeVisible(); await expect(page.getByTestId("auth-nueva")).toContainText(DOS);
  await sinToken(page);
  expect(await page.locator(".v4-ob-skip").evaluate((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "la bienvenida queda tapada").toBe(false);
  await pon(page, NUEVA);
  await expect(page.locator(".toast")).toContainText("Contraseña actualizada"); await expect(nueva(page)).toHaveCount(0);
  expect(x.cambios).toEqual([[ID2, NUEVA]]);
  await expect(page.locator(".v4-ob-skip")).toBeVisible();
  await page.reload(); await lista(page); await page.waitForTimeout(3000);
  await expect(nueva(page)).toHaveCount(0);
});

test("cerrarla sin ponerla: fuera no la cierra, cancelar lo dice y al volver a abrir se pide otra vez", async ({ page, context }) => {
  const x = await monta(context); await page.goto(enlace(ID2)); await lista(page);
  await expect(nueva(page)).toBeVisible();
  await page.mouse.click(187, 20); await expect(nueva(page)).toBeVisible();
  await page.getByTestId("auth-nueva").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.locator(".toast")).toContainText("no ha cambiado"); await expect(nueva(page)).toHaveCount(0);
  await page.reload(); await lista(page);
  await expect(nueva(page)).toBeVisible(); expect(x.cambios).toEqual([]);
});

test("con la sesión de otra cuenta: manda la del enlace y nada se mezcla", async ({ page, context }) => {
  const x = await monta(context), id1 = await conUno(page, x);
  await page.goto("about:blank"); await page.goto(enlace(ID2)); await lista(page);
  await expect(page.getByTestId("auth-nueva")).toContainText(DOS); await sinToken(page);
  await pon(page, NUEVA); await expect(nueva(page)).toHaveCount(0);
  expect(x.cambios, "solo cambia la del enlace").toEqual([[ID2, NUEVA]]);
  await page.waitForTimeout(5000); await nadaMezclado(page, x, id1);
  await page.reload(); await lista(page); await page.waitForTimeout(4000); await nadaMezclado(page, x, id1);
});

test("con la app abierta en otra pestaña y otra cuenta: ponerla en una cierra la hoja en las dos, sin mezclar", async ({ page, context }) => {
  const x = await monta(context), id1 = await conUno(page, x), otra = await context.newPage();
  await otra.goto(enlace(ID2)); await lista(otra);
  await expect(otra.getByTestId("auth-nueva")).toContainText(DOS);
  await expect(page.getByTestId("auth-nueva"), "la de antes pasa a la misma cuenta").toContainText(DOS);
  await pon(otra, NUEVA);
  await expect(nueva(otra)).toHaveCount(0); await expect(nueva(page)).toHaveCount(0);
  expect(x.cambios).toEqual([[ID2, NUEVA]]);
  await page.waitForTimeout(6000); await nadaMezclado(page, x, id1); await nadaMezclado(otra, x, id1);
});

for (const [n, ruta] of [["caducado o ya usado", "/#" + MAL], ["caducado, con el error en la consulta", "/?" + MAL], ["en el otro formato, con código", "/?code=11111111-2222-4333-8444-555555555555"], ["con un token que la nube no reconoce", enlace("00000000-0000-4000-8000-00000000dead")]])
  test("enlace " + n + ": lo dice y deja pedir otro", async ({ page, context }) => {
    const x = await monta(context); await page.goto(ruta); await lista(page);
    await expect(roto(page)).toBeVisible(); await expect(nueva(page)).toHaveCount(0); await sinToken(page);
    await page.locator('input[type="email"]').fill(DOS); await page.getByRole("button", { name: "Enviar email de recuperación" }).click();
    await expect.poll(() => x.pedidos).toEqual([DOS]);
  });

test("enlace caducado con la sesión de otra cuenta: no se toca nada de ella", async ({ page, context }) => {
  const x = await monta(context), id1 = await conUno(page, x);
  await page.goto("about:blank"); await page.goto("/#" + MAL); await lista(page);
  await expect(roto(page)).toBeVisible(); await expect(nueva(page)).toHaveCount(0);
  await expect(page.locator('input[type="email"]')).toHaveValue("");
  await page.getByRole("button", { name: "Cancelar" }).click(); await expect(roto(page)).toHaveCount(0);
  expect(await local(page)).toEqual({ cuentas: ["efectivo:80"], gastos: 0 }); expect(enNube(x.nube, id1)).toEqual(["efectivo:80"]); expect(x.cambios).toEqual([]);
});

// Página nueva con los idiomas de la versión anterior guardados (una actualización cortada a medias): ninguna clave cruda.
for (const [l, titulo, frase, queda, repite, cancela, guarda] of [
  ["es", "Recuperar contraseña", "No ha salido bien. Prueba otra vez.", "Nueva contraseña · Pendiente", "Nueva contraseña · Posible repetido", "Cancelar", "Guardar contraseña"],
  ["en", "Reset password", "That didn't work. Try again.", "New password · Pending", "New password · Possible duplicate", "Cancel", "Save password"],
  ["ca", "Recupera la contrasenya", "No ha sortit bé. Torna-ho a provar.", "Nova contrasenya · Pendent", "Nova contrasenya · Possible repetit", "Cancel·la", "Desa la contrasenya"]])
  test.describe("idiomas de antes, " + l, () => { test.use({ locale: l }); test("enlace que no sirve, contraseña repetida y cancelar", async ({ page, context }) => {
    await monta(context); let viejos = 0;
    await context.route("**/i18n/*.json", async (r) => { const x = await r.fetch(), d = await x.json(); viejos++; for (const k of ["au_roto_title", "au_roto_sub", "au_newpass_later", "err_samepass"]) delete d[k]; return r.fulfill({ response: x, json: d }); });
    const crudas = async () => expect(await page.locator("body").innerText()).not.toMatch(/\b(au|err)_[a-z]/);
    await page.goto("/#" + MAL); await lista(page); await expect(page.getByText(frase, { exact: true })).toBeVisible(); await expect(page.getByText(titulo, { exact: true })).toBeVisible(); await crudas();
    await context.route("**/auth/v1/user", (r) => r.request().method() === "PUT" ? r.fulfill({ status: 422, headers: { "access-control-allow-origin": "*", "x-sb-error-code": "same_password" }, json: { code: 422, error_code: "same_password", msg: "New password should be different from the old password." } }) : r.fallback());
    await page.goto("about:blank"); await page.goto(enlace(ID2)); await lista(page); const hoja = page.getByTestId("auth-nueva"); await expect(hoja).toBeVisible();
    await page.locator('input[autocomplete="new-password"]').fill(CLAVE); await hoja.getByRole("button", { name: guarda }).click(); await expect(page.locator(".toast")).toContainText(repite); await crudas();
    await hoja.getByRole("button", { name: cancela }).click(); await expect(page.locator(".toast")).toContainText(queda); await expect(hoja).toHaveCount(0); await crudas();
    expect(viejos).toBeGreaterThan(0);
  }); });
