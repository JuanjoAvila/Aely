import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Cartera, tarjeta «Patrimonio neto»: las deudas en su propia línea debajo de la barra, igual que
   Liquidez, Inversiones y Bienes (lo pidió el dueño, 25/12/2026). Antes iban en una frase pequeña bajo
   la leyenda. Se mira el DOM: que la línea sale con su importe, que no sale sin deuda ni con una parte
   apagada, que la frase vieja ya no está y que nada se corta a 360 y 412 px en es, en y ca.
   Datos inventados. */
const YM = 2026 * 12 + 11;
const deuda = { id: "d1", name: "Préstamo coche", value: 1200, original: 1200, monthly: 100, months: 12, day: 28, asOf: YM, account: "sabadell", ent: "familia" };
const base = (lang, debts) => ({
  __seedOnce: true, lastBackup: "2026-12-10", _dynBalAnchored: true,
  accounts: [{ id: "sab", ent: "sabadell", name: "Cuenta diaria", role: "diario", value: 3000 }],
  investments: [{ id: "i1", ent: "trade_republic", name: "Fondo global", ticker: "IWDA", shares: 10, value: 2000, cost: 1800, cur: "EUR" }],
  assets: [{ id: "b1", kind: "coche", name: "Coche", value: 5000 }],
  debts, fixed: [], flows: [], oneoffs: [], expenses: [], bankTx: [],
  settings: { autoPrices: false, theme: "green", lang, simpleMode: false },
});
const TXT = {
  es: { liq: "Liquidez", inv: "Inversiones", bienes: "Bienes", deuda: "Deudas, ya descontadas", vieja: /Deudas\s+[-−]?\s*[\d.,]+\s*€\s+ya descontadas/ },
  en: { liq: "Cash", inv: "Investments", bienes: "Property", deuda: "Debts, already subtracted", vieja: /Debts\s+[-−]?\s*[\d.,]+\s*[€$£]\s+already subtracted/ },
  ca: { liq: "Liquiditat", inv: "Inversions", bienes: "Béns", deuda: "Deutes, ja descomptats", vieja: /Deutes\s+[-−]?\s*[\d.,]+\s*€\s+ja descomptats/ },
};

async function abre(page, vp, lang, debts) {
  test.info().annotations.push({ type: "own-clock" });
  await page.setViewportSize(vp);
  await page.clock.install({ time: new Date("2026-12-10T12:00:00+01:00") });
  await page.route("**/*", (x) => new URL(x.request().url()).hostname === "127.0.0.1" ? x.continue() : x.abort());
  await seedLoggedInDashboard(page, base(lang, debts));
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
  await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(page.locator(".page-live .v4-card-hero .v4-stackbar")).toBeVisible();
}
const tarjeta = (page) => page.locator(".page-live .v4-screen > .v4-card-hero");
const lineaDeuda = (page) => tarjeta(page).getByTestId("cartera-deudas-linea");

/* Cada línea: dentro de la leyenda, a todo su ancho, nombre a la izquierda e importe pegado a la
   derecha y alineado con los demás; una debajo de otra en orden; nada recortado ni fuera. */
async function mideLineas(page) {
  return tarjeta(page).locator(".v4-legend").evaluate((leg) => {
    const lr = leg.getBoundingClientRect();
    const card = leg.closest(".v4-card-hero").getBoundingClientRect();
    const filas = Array.from(leg.children).map((f) => {
      const r = f.getBoundingClientRect();
      const nom = f.querySelector(".v4-legend-nom");
      const nr = nom && nom.getBoundingClientRect();
      // El importe es el texto suelto del final de la línea: se mide con un rango.
      const ultimo = f.lastChild, rg = document.createRange();
      if (ultimo && ultimo.nodeType === 3) rg.selectNodeContents(ultimo);
      const ir = ultimo && ultimo.nodeType === 3 ? rg.getBoundingClientRect() : null;
      const cortado = [f].concat(Array.from(f.querySelectorAll("*"))).some((e) => {
        if (!e.textContent.trim() || !e.getClientRects().length) return false;
        const cs = getComputedStyle(e), b = e.getBoundingClientRect();
        return (cs.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1) || b.right > card.right + 1 || b.left < card.left - 1;
      });
      return { tag: f.tagName, texto: f.textContent, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
        nomLeft: nr ? Math.round(nr.left) : null, impRight: ir ? Math.round(ir.right) : null, cortado,
        color: getComputedStyle(f).color, punto: f.querySelector("b") ? getComputedStyle(f.querySelector("b")).backgroundColor : null };
    });
    return { left: Math.round(lr.left), right: Math.round(lr.right), filas };
  });
}
const colorDe = (page, v) => page.evaluate((v) => { const p = document.createElement("i"); p.style.color = "var(" + v + ")"; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove(); return c; }, v);

test("con deuda: la línea de deudas sale la última, con su importe en negativo, y la frase vieja no está", async ({ page }) => {
  await abre(page, { width: 412, height: 915 }, "es", [deuda]);
  const l = lineaDeuda(page);
  await expect(l).toHaveCount(1);
  await expect(l).toHaveText(/^Deudas, ya descontadas [-−]1\.200\s€$/);
  expect(await l.evaluate((e) => e.tagName)).toBe("DIV");
  await expect(l.locator("button")).toHaveCount(0);
  await expect(tarjeta(page)).not.toContainText(TXT.es.vieja);
  // Liquidez, Inversiones y Bienes siguen siendo botones que se encienden, y se leen con un espacio.
  const bots = tarjeta(page).locator(".v4-legend > .v4-legend-btn");
  await expect(bots).toHaveCount(3);
  await expect(bots.nth(0)).toHaveText(/^Liquidez 3\.000\s€$/);
  for (let i = 0; i < 3; i++) await expect(bots.nth(i)).toHaveAttribute("aria-pressed", "true");
});

test("sin deuda: no sale la línea de deudas", async ({ page }) => {
  await abre(page, { width: 412, height: 915 }, "es", []);
  await expect(tarjeta(page).locator(".v4-legend > .v4-legend-btn")).toHaveCount(3);
  await expect(lineaDeuda(page)).toHaveCount(0);
  await expect(tarjeta(page)).not.toContainText(/Deudas/);
});

test("al apagar Bienes desaparece la línea de deudas, y vuelve al encenderlo", async ({ page }) => {
  await abre(page, { width: 412, height: 915 }, "es", [deuda]);
  await expect(lineaDeuda(page)).toHaveCount(1);
  const bienes = tarjeta(page).locator(".v4-legend-btn", { hasText: "Bienes" });
  await bienes.click();
  await expect(bienes).toHaveAttribute("aria-pressed", "false");
  await expect(lineaDeuda(page)).toHaveCount(0);
  await bienes.click();
  await expect(lineaDeuda(page)).toHaveCount(1);
});

// La zona táctil de Bienes baja 6,5 px y se metía en esta línea: tocar su borde de arriba lo apagaba.
test("tocar la línea de deudas, también en su borde de arriba, no apaga Bienes", async ({ page }) => {
  await abre(page, { width: 360, height: 740 }, "es", [deuda]);
  const bienes = tarjeta(page).locator(".v4-legend-btn", { hasText: "Bienes" });
  const r = await lineaDeuda(page).boundingBox();
  for (const y of [1, 3, 5, r.height / 2]) {
    await page.mouse.click(r.x + r.width / 2, r.y + y);
    await expect(bienes).toHaveAttribute("aria-pressed", "true");
    await expect(lineaDeuda(page)).toHaveCount(1);
  }
});

for (const vp of [{ width: 360, height: 740 }, { width: 412, height: 915 }]) {
  for (const lang of ["es", "en", "ca"]) {
    test("líneas a todo el ancho sin cortes a " + vp.width + " px en " + lang, async ({ page }) => {
      await abre(page, vp, lang, [deuda]);
      const t = TXT[lang];
      await expect(lineaDeuda(page)).toHaveCount(1);
      const m = await mideLineas(page);
      expect(m.filas.length, "cuatro líneas").toBe(4);
      expect(m.filas.map((f) => f.tag)).toEqual(["BUTTON", "BUTTON", "BUTTON", "DIV"]);
      expect(m.filas[0].texto).toMatch(new RegExp("^" + t.liq + " "));
      expect(m.filas[1].texto).toMatch(new RegExp("^" + t.inv + " "));
      expect(m.filas[2].texto).toMatch(new RegExp("^" + t.bienes + " "));
      expect(m.filas[3].texto.startsWith(t.deuda + " "), "deudas la última").toBe(true);
      for (const f of m.filas) {
        expect(f.left, "empieza en el borde de la leyenda").toBe(m.left);
        expect(f.right, "llega al borde de la leyenda").toBe(m.right);
        expect(f.cortado, "nada cortado: " + f.texto).toBe(false);
        expect(f.impRight, "importe a la derecha").toBe(f.right);
      }
      for (let i = 1; i < 4; i++) expect(m.filas[i].top, "una debajo de otra").toBeGreaterThanOrEqual(m.filas[i - 1].bottom);
      // Los nombres empiezan alineados (tras el punto) y los importes acaban alineados.
      expect(new Set(m.filas.map((f) => f.nomLeft)).size).toBe(1);
      expect(new Set(m.filas.map((f) => f.impRight)).size).toBe(1);
      // Puntos: menta, azul, crema y coral; el texto de las deudas, gris.
      const [mint, blue, cream, coral, muted] = await Promise.all(["--mint", "--blue", "--cream", "--coral", "--muted"].map((v) => colorDe(page, v)));
      expect(m.filas.map((f) => f.punto)).toEqual([mint, blue, cream, coral]);
      expect(m.filas[3].color).toBe(muted);
      await expect(tarjeta(page)).not.toContainText(t.vieja);
    });
  }
}
