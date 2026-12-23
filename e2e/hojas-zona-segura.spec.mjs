/* NINGUNA HOJA BAJO LA ISLA NI LA BARRA DE ESTADO (23/12/2026).
 *
 * El WebKit de iOS 26.3 y anteriores no multiplica `dvh` por el zoom de la letra, así que dividir por `--zoom`
 * dejaba la hoja un 8 % más alta con la letra Pequeña y su borde de arriba se metía en la zona segura. Desde
 * iPadOS 26.4 sí multiplica. Aquí no hay ninguno de los dos, así que se imitan como en tableta-ancho: a los dos
 * se les da por buena la condición de iOS, y al viejo cada `Ndvh` se le divide por el zoom de su caja.
 * Se miden TODAS las variantes de hoja con contenido de sobra, y dos abiertas de verdad. Datos inventados. */
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

test.use({
  viewport: { width: 402, height: 874 }, serviceWorkers: "block",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
});
const ISLA = 62;

const divide = (css) => css.replace(/(\d+)dvh/g, "calc($1dvh / var(--zoom,1))");
const mideSinZoom = () => {
  const p = CSSStyleDeclaration.prototype, d = Object.getOwnPropertyDescriptor(p, "cssText");
  Object.defineProperty(p, "cssText", { ...d, set(css) {
    d.set.call(this, String(css).replace(/zoom:2$/, "zoom:2;--zoom:2").replace(/(\d+)dvh/g, "calc($1dvh / var(--zoom,1))"));
  } });
};
const conIOS = (h) => h.replaceAll("@supports (-webkit-touch-callout:none)", "@supports (display:block)");

/* Los altos que van puestos a mano en el elemento, leídos del código: una hoja nueva entra sola. */
const fuentes = readdirSync("src/modules").filter((f) => f.endsWith(".js")).map((f) => readFileSync("src/modules/" + f, "utf8"));
const EN_LINEA = [...new Set(fuentes.flatMap((s) => [...s.matchAll(/maxHeight:"(calc\([^"]*dvh[^"]*)"/g)].map((m) => m[1])))];

/* [nombre, clase del velo, clase de la hoja, interior] */
const HOJAS = [
  ["hoja", "v4-sheet-back", "v4-sheet", ""],
  ["hoja con cuerpo", "v4-sheet-back", "v4-sheet", '<div class="v4-sheet-body"><div style="height:3000px"></div></div>'],
  ["recibo por pasos", "v4-sheet-back", "v4-sheet pr6-ficha rp4", ""],
  ["catálogo de categorías", "v4-sheet-back v4-ficha-cat-back", "v4-sheet v4-ficha-cat-sheet", ""],
  ["elegir banco", "v4-sheet-back", "v4-sheet bk-pick otro", ""],
  ["claves del bróker", "v4-sheet-back bx-sheet-back", "tabsheet bx-sheet", ""],
  ["editar plan", "v4-sheet-back", "v4-sheet plan-edit-sheet", ""],
  ["ayuda", "v4-sheet-back aely-help-back", "v4-sheet aely-help-sheet", ""],
  ["apuntar", "v4-sheet-back", "v4-sheet v4-exp-sheet", '<div class="v4-sheet-body v4-ficha-body" data-testid="ap"><div style="height:3000px"></div></div>'],
  ["apuntar con concepto en dos renglones", "v4-sheet-back", "v4-sheet v4-exp-sheet", '<div class="v4-sheet-body v4-ficha-body" data-testid="ap"><div class="v4-ficha-concept-area" data-renglones="2"></div><div style="height:3000px"></div></div>'],
  ["diálogo", "askback", "tabsheet", ""],
];

test("ningún alto en dvh se divide por el zoom sin mirar el motor", () => {
  const malos = [...fuentes, readFileSync("src/shell.html", "utf8")]
    .flatMap((s) => s.match(/dvh[^;{}"\n]*\/ var\(--zoom,1\)/g) || []);
  expect(malos).toEqual([]);
  expect(EN_LINEA.length).toBeGreaterThan(0);
});

for (const [motor, viejo] of [["iOS 26.3 o menos", true], ["iOS 26.4 o más", false]]) {
  for (const letra of ["small", "normal", "big", "huge"]) {
    test(motor + ", letra " + letra + ": todas las hojas quedan por debajo de la isla", async ({ page }) => {
      if (viejo) await page.addInitScript(mideSinZoom);
      await page.route((u) => u.pathname === "/", async (ruta) => {
        const r = await ruta.fetch();
        const antes = await r.text(), html = viejo ? conIOS(antes).replace(/<style\b[\s\S]*?<\/style>/g, divide) : conIOS(antes);
        expect(html).not.toBe(antes);
        await ruta.fulfill({ response: r, body: html });
      });
      await seedLoggedInDashboard(page, { __seedOnce: true, expenses: [], goals: [], debts: [],
        settings: { autoPrices: false, theme: "green", lang: "es", textSize: letra } });
      await page.goto("/");
      await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
      await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
      await dismissNews(page);
      await page.addStyleTag({ content: ":root:root:root{--safe-top:" + ISLA + "px!important;--safe-bottom:34px!important}" });
      // Que la imitación llega: la app tiene que reconocer el motor viejo, y solo a él.
      expect(await page.evaluate(() => document.documentElement.classList.contains("mc-dvh-fijo"))).toBe(viejo);

      const enLinea = EN_LINEA.map((v) => ["alto en línea " + v, "v4-sheet-back", "v4-sheet", "", viejo ? divide(v) : v]);
      const arriba = await page.evaluate((hojas) => hojas.map(([nombre, velo, clase, dentro, alto]) => {
        const v = document.createElement("div"), h = document.createElement("div");
        v.className = velo; v.style.animation = "none";
        h.className = clase; h.style.animation = "none"; h.style.transition = "none";
        h.innerHTML = dentro || '<div style="height:3000px;flex:none"></div>';
        if (alto) h.style.maxHeight = alto;
        v.appendChild(h); document.body.appendChild(v);
        const top = Math.round(h.getBoundingClientRect().top);
        v.remove();
        return [nombre, top];
      }), [...HOJAS, ...enLinea]);
      test.info().annotations.push({ type: "borde de arriba", description: JSON.stringify(arriba) });
      console.log(motor + " · " + letra + " · " + JSON.stringify(arriba));
      expect(arriba.filter(([, top]) => top < ISLA), "hojas bajo la isla").toEqual([]);

      for (const [abre, hoja] of [
        [() => page.evaluate(() => window.dispatchEvent(new CustomEvent("mc-open-help", { detail: {} }))), ".aely-help-sheet"],
        [() => page.locator(".botnav-fab").click(), ".v4-exp-sheet"],
      ]) {
        await abre();
        await expect(page.locator(hoja)).toBeVisible();
        await expect.poll(async () => Math.round((await page.locator(hoja).boundingBox()).y), hoja).toBeGreaterThanOrEqual(ISLA);
        await page.waitForTimeout(700);
        expect(Math.round((await page.locator(hoja).boundingBox()).y), hoja).toBeGreaterThanOrEqual(ISLA);
        await page.reload();
        await expect(page.locator(".botnav")).toBeVisible({ timeout: 30_000 });
        await page.waitForFunction(() => !document.getElementById("mc-load"), null, { timeout: 30_000 });
        await dismissNews(page);
        await page.addStyleTag({ content: ":root:root:root{--safe-top:" + ISLA + "px!important;--safe-bottom:34px!important}" });
      }
    });
  }
}
