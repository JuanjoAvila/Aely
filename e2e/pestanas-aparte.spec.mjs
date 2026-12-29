/* LA PESTAÑA QUE NO SE VE SE PONE AL DÍA APARTE (23/12/2026).
   Un gasto nuevo de la nube repintaba las cuatro pestañas en una sola tarea y, al volver a la app, la pantalla se
   quedaba parada. La que se ve se pinta en el acto; las otras, justo después y a trozos. */
import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

const lista = async (page) => {
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !document.getElementById("mc-load"));
};

test("lo que se ve cambia en el mismo pintado y lo escondido después, a trozos", async ({ page }) => {
  await seedLoggedInDashboard(page);
  await lista(page);
  const r = await page.evaluate(async () => {
    const h = React.createElement, caja = document.body.appendChild(document.createElement("div")), raiz = ReactDOM.createRoot(caja);
    // Veinte trozos de 15 ms: 300 ms de trabajo si se hace seguido.
    const Trozo = ({ n }) => { const z = performance.now() + 15; while (performance.now() < z); return h("i", null, n); };
    const Pagina = ({ v }) => h("p", null, h("b", null, v), Array.from({ length: 20 }, (_, i) => h(Trozo, { key: i, n: v })));
    const pinta = (v, viva, de = "una") => ReactDOM.flushSync(() => raiz.render(h(PaginaAparte, { el: h(Pagina, { v }), viva, de })));
    const pone = () => caja.querySelector("b").textContent;
    const out = {};
    pinta("1", false); out.alMontar = pone();
    pinta("2", true); out.viva = pone();
    let vueltas = 0, sigue = true;
    const canal = new MessageChannel(); canal.port1.onmessage = () => { if (!sigue) return; vueltas++; canal.port2.postMessage(0); };
    pinta("3", false); out.escondida = pone();
    canal.port2.postMessage(0);
    const fin = performance.now() + 8000;
    while (pone() !== "3" && performance.now() < fin) await new Promise((f) => setTimeout(f, 4));
    sigue = false; out.luego = pone(); out.vueltas = vueltas;
    // Entrar en ella antes de que termine: lo suyo de ahora, sin esperar.
    pinta("4", false); out.aMedias = pone(); pinta("4", true); out.alEntrar = pone();
    // Otra persona: ni un pintado con lo de la anterior, aunque esté escondida; y lo suyo siguiente vuelve a ir aparte.
    pinta("5", false, "otra"); out.otraPersona = pone(); pinta("6", false, "otra"); out.despues = pone();
    raiz.unmount(); caja.remove();
    return out;
  });
  expect(r).toMatchObject({ alMontar: "1", viva: "2", escondida: "2", luego: "3", aMedias: "3", alEntrar: "4", otraPersona: "5", despues: "5" });
  // El hilo queda libre entre trozo y trozo: seguido, el otro mensaje no entraría ni una vez por el medio.
  expect(r.vueltas).toBeGreaterThan(10);
});

test("el gasto recién apuntado llega a Inicio sin entrar en él", async ({ page }) => {
  await seedLoggedInDashboard(page, {
    expenses: [],
    accounts: [{ id: "rv", ent: "revolut", name: "Del día", value: 200, role: "diario", spendFrom: true }],
    settings: { autoPrices: false, theme: "green", expenseBanks: ["revolut"] },
  });
  await lista(page);
  await dismissNews(page);
  const inicio = page.locator('.page[data-pag="dash"]');
  await expect(inicio).not.toContainText("73,00");
  await page.locator(".botnav-fab").click();
  const hoja = page.locator(".v4-exp-sheet");
  await expect(hoja.locator(".v4-keys button")).toHaveCount(12);
  for (const d of ["7", "3"]) await hoja.locator(".v4-keys").getByRole("button", { name: d, exact: true }).click();
  await hoja.locator(".v4-cta").click();
  await expect(hoja).toHaveCount(0, { timeout: 5_000 });
  // Al guardar, la app lleva a Gastos: Inicio queda escondido y aun así tiene que contarlo.
  await expect(page.locator('.page[data-pag="gastos"]')).toHaveClass(/page-scroll-host/);
  await expect(inicio).toContainText("73,00", { timeout: 10_000 });
});
