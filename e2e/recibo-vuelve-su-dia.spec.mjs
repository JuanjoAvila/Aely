import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Un recibo movido «Solo octubre» vuelve al elegir otra vez su día de siempre. La hoja lo daba por
   «sin cambios», guardar no hacía nada y seguía movido (beta 4.26.337, 23/12/2026). */
const YM = 2026 * 12 + 10;
const settings = { autoPrices: false, theme: "green", lang: "es", simpleMode: false, expenseBanks: ["sabadell"] };
const recibo = (id, name, amount, day) => ({ id, name, amount, freq: "mes", day, account: "sabadell" });

async function abrePlan(page, fixed) {
  test.info().annotations.push({ type: "own-clock" });
  await page.clock.install({ time: new Date("2026-10-18T12:00:00+02:00") });
  await page.route("**/*", (r) => new URL(r.request().url()).hostname === "127.0.0.1" ? r.continue() : r.abort());
  await seedLoggedInDashboard(page, { __seedOnce: true, lastBackup: "2026-10-18", bankTx: [], debts: [], flows: [], oneoffs: [], expenses: [], settings,
    accounts: [{ id: "bank", ent: "sabadell", role: "fijos", value: 3000 }], fixed });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  return page.locator('.page-live .v4-screen > [data-seg="recibos"]');
}
const guardado = async (page) => { await page.waitForTimeout(400); return page.evaluate(() => mcLoadRaw(mcStateKey()).fixed); };
const hoja = (page) => page.locator('.v4-sheet[data-sheet="recibo-pasos"]');
const dia = (recibos, id) => recibos.getByTestId("plan-due").locator('[data-recibo="' + id + '"] .dt .d');

async function pasaAlDia(page, recibos, n, lista = "plan-due") {
  await recibos.getByTestId(lista).locator('[data-recibo="fixed_luz"]').click();
  await page.locator('.v4-sheet[data-sheet="recibo"] [data-act="editar"]').click();
  await expect(hoja(page)).toHaveAttribute("data-paso", "4");
  await hoja(page).locator('[data-rp4-paso="4"] [data-rp4-fila="2"]').click();
  await expect(hoja(page)).toHaveAttribute("data-paso", "2");
  await hoja(page).locator('[data-rp4-paso="2"] [data-rp4-dia="' + n + '"]').click();
  await hoja(page).locator(".rp4-cta").click();
  await expect(hoja(page)).toHaveAttribute("data-paso", "4");
}
async function soloOctubre(page) {
  await page.getByTestId("rp4-scope").getByRole("radio", { name: "Solo octubre" }).click();
  await hoja(page).locator(".rp4-cta").click();
  await expect(hoja(page)).toHaveCount(0);
}

test("mover un recibo «Solo octubre» y elegir otra vez su día lo deja como estaba", async ({ page }) => {
  const recibos = await abrePlan(page, [recibo("luz", "Luz", 50, 28), recibo("gas", "Gas", 30, 25)]);
  const antes = await guardado(page);
  await expect(dia(recibos, "fixed_luz")).toHaveText("28");

  await pasaAlDia(page, recibos, 22);
  await soloOctubre(page);
  await expect(dia(recibos, "fixed_luz")).toHaveText("22");
  expect((await guardado(page))[0].soloMes).toEqual({ [YM]: { day: 22 } });

  await pasaAlDia(page, recibos, 28);
  await expect(page.getByTestId("rp4-scope")).toBeVisible();
  await soloOctubre(page);
  await expect(dia(recibos, "fixed_luz")).toHaveText("28");
  await expect(dia(recibos, "fixed_gas")).toHaveText("25");
  expect(await guardado(page)).toEqual(antes);
});

// Repaso del 23/12/2026: marcado a mano no es un cobro del banco, y la hoja lo tomaba por pendiente.
test("marcado pagado a mano, elegir su día de siempre ni pregunta ni lo cambia", async ({ page }) => {
  const luz = Object.assign(recibo("luz", "Luz", 50, 28), { soloMes: { [YM]: { day: 15, amt: 60 } }, pagadoAMano: { [YM]: 15 } });
  const recibos = await abrePlan(page, [luz, recibo("gas", "Gas", 30, 25)]);
  const antes = await guardado(page);
  expect(antes[0]).toEqual(luz);
  await recibos.getByTestId("plan-paid").locator(".pr6-paid-h").click();
  await pasaAlDia(page, recibos, 28, "plan-paid");
  await expect(page.getByTestId("rp4-scope")).toHaveCount(0);
  await hoja(page).locator(".rp4-cta").click();
  await expect(hoja(page)).toHaveCount(0);
  expect(await guardado(page)).toEqual(antes);
});

test("abierta en octubre y guardada en noviembre: «Solo octubre» sigue siendo octubre", async ({ page }) => {
  const luz = Object.assign(recibo("luz", "Luz", 50, 28), { soloMes: { [YM]: { day: 22 }, [YM + 1]: { day: 20 } } });
  const recibos = await abrePlan(page, [luz, recibo("gas", "Gas", 30, 25)]);
  await pasaAlDia(page, recibos, 28);
  await page.getByTestId("rp4-scope").getByRole("radio", { name: "Solo octubre" }).click();
  await page.clock.setSystemTime(new Date("2026-11-01T09:00:00+01:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // El Plan de detrás ya va por noviembre; la hoja sigue preguntando por el mes en que se abrió.
  await expect(dia(recibos, "fixed_luz")).toHaveText("20");
  await soloOctubre(page);
  expect((await guardado(page))[0].soloMes).toEqual({ [YM + 1]: { day: 20 } });
});

/* Repaso del 23/12/2026 (2.ª vuelta): con «Solo octubre» elegido, si octubre se cobraba antes de guardar, el cambio pasaba a
   todos los meses. El cobro llega como desde otro móvil: por el mismo `set` de la app, con la hoja abierta. */
const cobraLuz = (page, ym, d) => page.evaluate(([ym, d]) => MC_ASIST.set((s) => Object.assign({}, s, {
  fixed: s.fixed.map((e) => e.id === "luz" ? Object.assign({}, e, { paidYm: ym, paidDay: d }) : e) })), [ym, d]);
const alcance = (page, name) => page.getByTestId("rp4-scope").getByRole("radio", { name });

test("«Solo octubre», se cobra y ya es noviembre: no se guarda y pregunta por noviembre", async ({ page }) => {
  const luz = Object.assign(recibo("luz", "Luz", 50, 28), { soloMes: { [YM]: { day: 24 }, [YM + 1]: { day: 20 } } });
  const recibos = await abrePlan(page, [luz, recibo("gas", "Gas", 30, 25)]);
  await pasaAlDia(page, recibos, 22);
  await alcance(page, "Solo octubre").click();
  await cobraLuz(page, YM, 18);
  await page.clock.setSystemTime(new Date("2026-11-01T09:00:00+01:00"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(alcance(page, "Solo noviembre")).toHaveAttribute("aria-checked", "false");
  await expect(alcance(page, "Desde ahora")).toHaveAttribute("aria-checked", "false");
  const cobrado = await guardado(page);
  expect(cobrado[0]).toMatchObject({ day: 28, amount: 50, soloMes: luz.soloMes, paidYm: YM });
  await hoja(page).locator(".rp4-cta").click({ force: true });
  expect(await guardado(page)).toEqual(cobrado);
  await expect(hoja(page)).toHaveCount(1);
  await alcance(page, "Solo noviembre").click();
  await hoja(page).locator(".rp4-cta").click();
  await expect(hoja(page)).toHaveCount(0);
  expect((await guardado(page))[0]).toMatchObject({ day: 28, amount: 50, soloMes: { [YM]: { day: 24 }, [YM + 1]: { day: 22 } } });
});

test("«Solo octubre» y se cobra justo al guardar: no pasa a todos los meses, lo dice y se elige otra vez", async ({ page }) => {
  const recibos = await abrePlan(page, [recibo("luz", "Luz", 50, 28), recibo("gas", "Gas", 30, 25)]);
  await pasaAlDia(page, recibos, 22);
  await alcance(page, "Solo octubre").click();
  // El cobro y el toque en la misma vuelta: la hoja aún no se ha repintado con él.
  await page.evaluate(([ym]) => {
    MC_ASIST.set((s) => Object.assign({}, s, { fixed: s.fixed.map((e) => e.id === "luz" ? Object.assign({}, e, { paidYm: ym, paidDay: 18 }) : e) }));
    document.querySelector('.v4-sheet[data-sheet="recibo-pasos"] .rp4-cta').click();
  }, [YM]);
  await expect(page.getByTestId("rp4-scope-pagado")).toHaveText("Octubre ya está pagado");
  // Se cerraba como guardada sin haber guardado: la hoja sigue en su sitio y no dice que guardó.
  await page.waitForTimeout(800);
  await expect(hoja(page)).toHaveCount(1);
  await expect(page.getByTestId("bills-saved")).toHaveCount(0);
  await expect(alcance(page, "Solo octubre")).toBeDisabled();
  await expect(alcance(page, "Desde ahora")).toHaveAttribute("aria-checked", "false");
  const luz = (await guardado(page))[0];
  expect(luz).toMatchObject({ day: 28, amount: 50, paidYm: YM });
  expect(luz.soloMes).toBeUndefined();
  await alcance(page, "Desde ahora").click();
  await hoja(page).locator(".rp4-cta").click();
  await expect(hoja(page)).toHaveCount(0);
  expect((await guardado(page))[0]).toMatchObject({ day: 22, soloMes: { [YM]: { day: 28 } }, paidYm: YM });
});
