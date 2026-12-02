/* «PARA INVERSIONES», EL CUARTO USO EN LA FICHA DE CUENTA (petición suya, 2/12/2026): «¿podemos
 * añadir un tercer "para qué la usas" que sea para inversiones solamente? Porque MyInvestor solo la
 * utilizo para inversiones y Revolut también».
 *
 * Lo que ata este fichero, abriendo la ficha de verdad:
 *  · La opción sale, con su frase, y se queda marcada al volver a abrir.
 *  · Marcar MyInvestor NO le quita el día a día a TR (antes todo lo que no era «recibos» se trataba
 *    como diaria y degradaba a la que ya lo era).
 *  · Marcar Revolut, que contaba como banco extra de gasto diario, la saca de esa lista: si no, sus
 *    compras seguirían sumando al presupuesto con la ficha diciendo lo contrario.
 *  · El saldo de la fila no se mueve: sigue siendo dinero suyo.
 * La lógica fina (anclaje, recibos, reserva de Apuntar) la cubre tests/rol-cuenta-inversion.test.mjs.
 */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

// Pixel 5: el móvil de referencia de las capturas.
test.use({ viewport: { width: 393, height: 851 } });

const accounts = [
  { id: "tr", ent: "trade_republic", name: "Tarjeta", value: 900, role: "diario", spendFrom: true },
  { id: "mi", ent: "myinvestor", name: "Cuenta MyInvestor", value: 2500, role: "fijos" },
  { id: "rv", ent: "revolut", name: "Cuenta Revolut", value: 400, role: "fijos" },
];

async function abrirCartera(page) {
  await seedLoggedInDashboard(page, {
    accounts, hasBankLink: true,
    settings: { autoPrices: false, theme: "green", expenseBanks: ["revolut"] },
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(page.locator(".v4-card-list button.v4-mov").first()).toBeVisible();
}

const fila = (page, nombre) => page.locator(".v4-card-list button.v4-mov").filter({ hasText: nombre }).first();
const ficha = (page) => page.locator(".v4-sheet");
const OPCION = /Para inversiones|For investing|Per a inversions/i;
const guardado = (page) => page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("micartera_v3") || "{}");
  return { accounts: (s.accounts || []).map((a) => ({ id: a.id, role: a.role, spendFrom: !!a.spendFrom, value: a.value })),
    expenseBanks: (s.settings && s.settings.expenseBanks) || [] };
});
const cerrar = async (page) => {
  await page.locator(".v4-sheet-back").click({ position: { x: 10, y: 10 } });
  await expect(ficha(page)).toHaveCount(0);
};

test("la ficha ofrece «Para inversiones» y marcarla no toca a la diaria ni el saldo", async ({ page }) => {
  await abrirCartera(page);
  const saldoAntes = await fila(page, "MyInvestor").locator(".am").innerText();

  await fila(page, "MyInvestor").click();
  await expect(ficha(page)).toBeVisible();
  const ops = ficha(page).locator(".v4-ficha-op");
  await expect(ops).toHaveCount(4);
  const inv = ops.filter({ hasText: OPCION });
  await expect(inv.locator(".v4-ficha-od")).not.toBeEmpty();

  await inv.click();
  await expect(ficha(page).locator(".v4-ficha-op.on")).toHaveCount(1);
  await expect(ficha(page).locator(".v4-ficha-op.on")).toContainText(OPCION);
  await test.info().attach("ficha-uso-inversion", { body: await page.screenshot(), contentType: "image/png" });

  // El guardado va diferido: se espera a que llegue, no se lee a la primera.
  await expect.poll(async () => {
    const s = await guardado(page);
    const mi = s.accounts.find((a) => a.id === "mi"), tr = s.accounts.find((a) => a.id === "tr");
    return { mi: [mi.role, mi.spendFrom], tr: [tr.role, tr.spendFrom] };
  }).toEqual({ mi: ["inversion", false], tr: ["diario", true] });

  // Cerrar y volver a abrir: sigue marcada, y la fila lo dice debajo del banco sin mover el saldo.
  await cerrar(page);
  await expect(fila(page, "MyInvestor")).toContainText(/Inversiones|Investing|Inversions/);
  await expect(fila(page, "MyInvestor").locator(".am")).toHaveText(saldoAntes);
  await fila(page, "MyInvestor").click();
  await expect(ficha(page).locator(".v4-ficha-op.on")).toContainText(OPCION);
});

test("marcar Revolut para inversiones la saca de los bancos de gasto diario", async ({ page }) => {
  await abrirCartera(page);
  await expect.poll(async () => (await guardado(page)).expenseBanks).toContain("revolut");

  await fila(page, "Revolut").click();
  await expect(ficha(page)).toBeVisible();
  await ficha(page).locator(".v4-ficha-op").filter({ hasText: OPCION }).click();
  await expect(ficha(page).locator(".v4-ficha-op.on")).toContainText(OPCION);

  await expect.poll(async () => {
    const s = await guardado(page);
    return { cuenta: s.expenseBanks.includes("revolut"), rv: s.accounts.find((a) => a.id === "rv").role,
      tr: s.accounts.find((a) => a.id === "tr").spendFrom };
  }).toEqual({ cuenta: false, rv: "inversion", tr: true });

  // Y de vuelta a «Para el día a día» vuelve a contar como extra, sin rol de inversión colgando.
  await ficha(page).locator(".v4-ficha-op").filter({ hasText: /Para el día a día|For day to day|Per al dia a dia/i }).click();
  await expect(ficha(page).locator(".v4-ficha-op.on")).toContainText(/día a día|day to day|dia a dia/i);
  await expect.poll(async () => {
    const s = await guardado(page);
    return { cuenta: s.expenseBanks.includes("revolut"), rv: s.accounts.find((a) => a.id === "rv").role };
  }).toEqual({ cuenta: true, rv: "fijos" });
});
