import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, gastosRoot, gastosCifra, gastosEstado, gastosPeriodo, gastosBajaAlMes, gastosSeccion } from "./fixtures.mjs";

/* Gastos v5 (20/10/2026): el periodo se elige en Filtros (Meses · Mi ciclo · Rango · Todo) y el
   desglose sigue al periodo elegido, igual que antes. «Mes pasado» ya no es un periodo: es bajar al
   mes anterior en la lista, donde la cifra es su total y «cerrado», sin límite. «Últimos 3 meses»
   sale por diseño (SPEC §7). Lo que se protege sigue siendo lo mismo: lista, cifra y categorías
   cuentan lo mismo para el periodo, y fuera del mes/ciclo en curso no hay margen contra el límite. */

// Mes y ciclo se solapan sin ser iguales; el rango contiene categorías que no existen en ambos.
const now = new Date("2026-10-02T12:00:00Z");
const accounts = [{ id:"daily", ent:"sabadell", name:"Diaria", role:"diario", value:1500, spendFrom:true }];
const expense = (id, date, amount, category) => ({ id, date:date+"T12:00:00Z", amount, category, merchant:id, ent:"sabadell", source:"manual" });
const expenses = [
  expense("Agosto fuera", "2026-08-01", 9, "ocio"),
  expense("Agosto salud", "2026-08-10", 23, "salud"),
  expense("Agosto transporte", "2026-08-20", 11, "transporte"),
  expense("Septiembre compras", "2026-09-05", 70, "compras"),
  expense("Nómina", "2026-09-26", -2000, "ingreso"),
  expense("Septiembre café", "2026-09-27", 40, "bares"),
  expense("Octubre compra", "2026-10-01", 25, "super"),
  expense("Octubre devolución", "2026-10-01", -5, "ingreso"),
];
const words = {
  es:{cycle:"Mi ciclo por categoría",cats1:"octubre por categoría",cerrado:"septiembre · cerrado"},
  en:{cycle:"My cycle by category",cats1:"October by category",cerrado:"September · closed"},
  ca:{cycle:"El meu cicle per categoria",cats1:"octubre per categoria",cerrado:"setembre · tancat"},
};
const SIN_MARGEN=/por debajo|por encima|under|over|per sota|per sobre/;
const rows = page => gastosRoot(page).locator(".v4-gastos-list-body button.v4-mov");
const cats = page => gastosRoot(page).locator(".v4-gastos-cat");
// Gastos v5 (tanda 2): el desglose se mira en su sección y se vuelve a Movimientos.
// En inglés las cifras van en formato inglés («1,000.50 €»): la misma cifra, con los separadores cambiados.
const cifra=(lang,txt)=>lang==="en"?txt.replace(/[.,]/g,(c)=>c==="."?",":"."):txt;
// `spent` es lo gastado de arriba: menos la devolución de octubre (5), que no tiene categoría de la que restarse (regla única, 21/12/2026).
async function check(page, expected, spent, lang){
  await gastosSeccion(page,"cats");
  await expect(cats(page)).toHaveCount(Object.keys(expected).length);
  // Con céntimos, el mismo formato que la cifra de arriba (diseño 235, DIS-17: «113 €» frente a «112,50 €»).
  for(const [id,amount] of Object.entries(expected)) await expect(gastosRoot(page).locator('.v4-gastos-cat[data-cat="'+id+'"] .v4-gastos-cat-amt')).toHaveText(cifra(lang,amount+",00 €"));
  await expect(gastosCifra(page)).toHaveText(cifra(lang,spent+",00 €"));
  await gastosSeccion(page,"movs");
  await expect(gastosCifra(page)).toHaveText(cifra(lang,spent+",00 €"));
}
// El Rango se elige en Filtros → Periodo (tanda 2: las fechas viven con el periodo).
async function rangoEnFiltros(page, desde, hasta){
  await gastosRoot(page).getByTestId("gastos-filtros").click();
  const hoja=page.locator(".v4-gastos-filter-sheet");
  for(const [i,dia] of [[0,desde],[1,hasta]]){
    await hoja.locator(".range button").nth(i).click();
    await page.locator(".mc-cal-nav button").first().click(); await page.locator(".mc-cal-nav button").first().click();
    await page.locator(".mc-cal-day").getByText(dia,{exact:true}).click();
  }
  await page.locator(".v4-sheet-back").click({ position: { x: 5, y: 5 } });
  await page.locator(".v4-sheet-back").waitFor({ state: "detached" });
}
async function checkBudgetAbsent(page){
  await expect(gastosEstado(page)).not.toContainText(SIN_MARGEN);
}
for(const lang of ["es","en","ca"]){
  test("Gastos periodo único: ciclo, meses, mes cerrado, rango y todo en "+lang, async ({page})=>{
    const w=words[lang];
    await page.clock.install({time:now});
    await seedLoggedInDashboard(page,{accounts,expenses,budget:1000,categoryBudgets:{super:200},
      settings:{autoPrices:false,lang,theme:"green",expenseBanks:["sabadell"],budgetCycle:true,gTotalMode:"split"}});
    await page.goto("/"); await dismissNews(page);
    await page.locator('.botnav-tab[data-tour="gastos"]').click();
    await expect(gastosRoot(page)).toHaveAttribute("data-periodo","cycle");
    await check(page,{bares:40,super:25},60,lang);
    await expect(gastosEstado(page)).toContainText(/940 €/);

    await gastosPeriodo(page,"months");
    await check(page,{super:25},20,lang);
    await gastosSeccion(page,"cats");
    await expect(gastosEstado(page)).toContainText(w.cats1);
    await expect(gastosRoot(page).locator('.v4-gastos-cat[data-cat="super"] [role="progressbar"]')).toHaveAttribute("aria-valuenow","25");
    await gastosSeccion(page,"movs");
    // Oráculo cambiado el 26/10/2026: en el mes natural la devolución de 5 devuelve margen (la
    // nómina no): 25 − 5 = 20 usados, quedan 980 (antes 975, el bruto).
    await expect(gastosEstado(page)).toContainText(/980 €/);
    // El mes anterior, bajando: su total (compras 70 + café 40) y «cerrado», sin margen.
    await expect(gastosRoot(page).locator('.gx-dia[data-gx-ym="2026-09"] button.v4-mov')).toHaveCount(3);
    await gastosBajaAlMes(page,"2026-09");
    await expect(gastosCifra(page)).toHaveText(cifra(lang,"110,00 €"));
    await expect(gastosEstado(page)).toHaveText(w.cerrado);
    await page.evaluate(()=>document.querySelector(".page-scroll-host").scrollTo(0,0));

    await gastosPeriodo(page,"custom");
    await rangoEnFiltros(page,"10","20");
    await check(page,{salud:23,transporte:11},34,lang);
    await expect(rows(page)).toHaveCount(2);
    await checkBudgetAbsent(page);
    await expect(cats(page).locator('[role="progressbar"]')).toHaveCount(0);
    await expect(gastosRoot(page).locator(".gx-cats-barra")).toHaveCount(0);

    await gastosPeriodo(page,"all");
    await check(page,{compras:70,bares:40,super:25,salud:23,transporte:11,ocio:9},173,lang);
    await checkBudgetAbsent(page);
    await gastosPeriodo(page,"cycle");
    await check(page,{bares:40,super:25},60,lang);
    // Tras explorar todo el histórico, el ciclo debe recuperar su margen contra el límite.
    await expect(gastosEstado(page)).toContainText(/940 €/);
    await gastosSeccion(page,"cats");
    await expect(gastosEstado(page)).toContainText(w.cycle);
    await gastosSeccion(page,"movs");
    await gastosRoot(page).locator('input.searchbar-in[type="search"]').first().fill("Octubre compra");
    await expect(rows(page)).toHaveCount(1);
    await expect(gastosCifra(page)).toHaveText(cifra(lang,"60,00 €"));
  });
}

test("Mi ciclo: un apunte futuro queda fuera de lista y categorías",async({page})=>{
  await page.clock.install({time:now});
  await seedLoggedInDashboard(page,{accounts,expenses:expenses.concat(expense("Compra futura","2026-10-03",900,"ocio")),budget:1000,
    settings:{autoPrices:false,lang:"es",theme:"green",expenseBanks:["sabadell"],budgetCycle:true,gTotalMode:"split"}});
  await page.goto("/"); await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await check(page,{bares:40,super:25},60);
  await expect(rows(page).filter({hasText:"Compra futura"})).toHaveCount(0);
  await expect(cats(page).filter({hasText:"900"})).toHaveCount(0);
});


/* Tanda 6 (su «cuando tocas un filtro el número de arriba no cambia», 25/10): con un filtro de
   categoría o de banco la cifra de MOVIMIENTOS es la de lo filtrado; Categorías y su cifra siguen
   siendo las del presupuesto, y la búsqueda sola explora sin cambiar nada. */
async function checkFiltrado(page, expected, spent, movs){
  await gastosSeccion(page,"cats");
  await expect(cats(page)).toHaveCount(Object.keys(expected).length);
  for(const [id,amount] of Object.entries(expected)) await expect(gastosRoot(page).locator('.v4-gastos-cat[data-cat="'+id+'"] .v4-gastos-cat-amt')).toHaveText(amount+",00 €");
  await expect(gastosCifra(page)).toHaveText(spent+",00 €");
  await gastosSeccion(page,"movs");
  await expect(gastosCifra(page)).toHaveText(movs);
}
test("categoría y banco cambian la cifra de Movimientos (no la de Categorías); la búsqueda sola no",async({page})=>{
  await page.clock.install({time:now});
  const other=Object.assign(expense("Septiembre otro banco","2026-09-10",90,"salud"),{ent:"revolut"});
  await seedLoggedInDashboard(page,{accounts:accounts.concat({id:"other",ent:"revolut",name:"Otra",role:"fijos",value:100}),expenses:expenses.concat(other),budget:1000,
    settings:{autoPrices:false,lang:"es",theme:"green",expenseBanks:["sabadell"],budgetCycle:true,gTotalMode:"split"}});
  await page.goto("/"); await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click(); await gastosPeriodo(page,"months");
  await check(page,{super:25},20);
  await gastosRoot(page).locator('.filters button[title="Filtros"]').click();
  await page.locator('.v4-filter-cats-toggle').click(); await page.getByTestId('gastos-filter-cat-compras').click();
  await page.locator('.v4-gastos-filter-sheet .btn-primary').click();
  // Compras en octubre: nada (la única es de septiembre, y sale en su mes de la lista).
  await expect(rows(page)).toHaveCount(1); await checkFiltrado(page,{super:25},20,"0,00 €");
  await expect(gastosEstado(page)).toHaveText("0 movimientos · igual que en septiembre a estas alturas");
  await gastosRoot(page).locator('.filters button[title="Filtros"]').click();
  await page.locator('.v4-gastos-filter-sheet .gx-fil-reset').click();
  // «Restablecer» también vuelve al periodo de entrada (Mi ciclo): se elige otra vez Meses.
  await page.locator('.v4-gastos-filter-sheet [data-periodo="months"]').click();
  await page.locator('.v4-gastos-filter-sheet').getByRole('button',{name:'Sabadell',exact:true}).click();
  await page.locator('.v4-gastos-filter-sheet').getByRole('button',{name:'Revolut',exact:true}).click();
  await page.locator('.v4-gastos-filter-sheet .btn-primary').click();
  // Solo Revolut: su único cargo es de un banco que no es de gasto diario («no cuenta»), así que no suma.
  await expect(rows(page)).toHaveCount(1); await expect(rows(page)).toContainText('Septiembre otro banco');
  await checkFiltrado(page,{super:25},20,"0,00 €");
  await gastosRoot(page).locator('input.searchbar-in[type="search"]').first().fill('no existe');
  await expect(rows(page)).toHaveCount(0); await checkFiltrado(page,{super:25},20,"0,00 €");
  // Sin filtros (Limpiar vuelve también al periodo de entrada, Mi ciclo), la búsqueda sola no cambia la cifra.
  await gastosRoot(page).getByRole("button",{name:"Limpiar"}).click();
  await expect(rows(page)).toHaveCount(0); await check(page,{bares:40,super:25},60);
});
