import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

/* Captura del dueño (30/11/2026): la gráfica 1M de Inicio plana todo el mes y, el último día, un
   salto vertical con «6.031 € más que el mes pasado». Se siembran las dos causas a la vez, con datos
   inventados: un fondo cuya última foto es del 20/10 (54.000 € y hoy 60.000 €) y un coche de
   6.031 € dado de alta hoy desde Bienes, que ya tenía. Antes salía «12.031 € más» y un escalón
   final; ahora la línea va recta desde la foto, el coche cuenta todo el mes y la «i» lo dice. */
test.use({ viewport: { width: 412, height: 915 } });

const days = (from, to) => { const out = []; for (let ms = Date.parse(from + "T12:00:00Z"); ms <= Date.parse(to + "T12:00:00Z"); ms += 864e5) out.push(new Date(ms).toISOString().slice(0, 10)); return out; };
const estadoGrafica1m = {
  __seedOnce: true,
  settings: { autoPrices: false, theme: "green", lang: "es" }, budget: 0,
  accounts: [{ id: "a", ent: "sabadell", name: "Cuenta inventada", value: 5000, role: "fijos", bankIban: "ES-SYNTHETIC-1M" }],
  expenses: [{ id: "cover", date: "2026-10-01T12:00:00Z", amount: 0, category: "super", ent: "sabadell", merchant: "Movimiento inventado" }],
  investments: [{ id: "f", ent: "myinvestor", name: "Fondo inventado", value: 60000, cur: "EUR" }],
  invHistory: days("2026-10-01", "2026-10-20").map((d) => ({ d, v: 54000 })),
  assets: [{ id: "car", name: "Coche inventado", value: 6031 }],
  assetValueHistory: { car: [{ day: "2026-11-30", value: 6031, born: true }] },
  accountBalanceHistory: {}, debts: [], fixed: [], goals: [], history: [],
};

async function abrirGrafica1m(page) {
  await page.clock.install({ time: new Date("2026-11-30T12:00:00Z") });
  await seedLoggedInDashboard(page, estadoGrafica1m);
  await page.goto("/"); await page.waitForFunction(() => !document.getElementById("mc-load")); await dismissNews(page);
  const hero = page.getByTestId("inicio-net-current");
  await expect(hero.locator(".v42-net-line")).toHaveCount(1);
  return hero;
}

test("1M sin salto el último día: foto atrasada en línea recta y coche dado de alta todo el mes", async ({ page }) => {
  const hero = await abrirGrafica1m(page);
  await expect(hero.locator(".v4-hero-amt")).toContainText("71.031");
  // 71.031 hoy frente al 30/10: 5.000 + 6.031 + (54.000 + 6.000 × 10/41) = 66.494,41.
  await expect(hero.getByTestId("inicio-net-delta")).toHaveText("4.537 € más que el mes pasado");
  // El último tramo de la línea no es un escalón: sube lo de un día, no lo de 41 (ni el coche).
  const tramo = await hero.locator(".v42-net-line").evaluate((el) => {
    const ys = (el.getAttribute("d") || "").match(/-?\d+(?:\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 1);
    return { last: Math.abs(ys.at(-1) - ys.at(-2)), total: Math.abs(ys.at(-1) - ys[0]) };
  });
  expect(tramo.last).toBeLessThan(tramo.total / 10);
  await hero.locator(".v42-net-info").click();
  const filas = await page.locator('[data-sheet="net-info"] .row').evaluateAll((els) => els.map((e) => [e.querySelector(".rname").textContent, e.querySelector(".rval").textContent]));
  expect(filas).toContainEqual(["Desde el 20 oct", "Inversiones: sin datos hasta hoy, la línea va recta"]);
});

// 405 plan B: misma comparación, con el anclaje que produce applyBankBalances en la 404.2.
// La base 5500 tras una lectura de 7000 conserva la nómina de 1500 en el modelo legado, no se duplica.
for(const acreditada of [true,false]) test(acreditada?"1M compara con la misma fase de dos nominas y explica la fecha":"1M sin banco de flujos no inventa la fase de nominas", async({page})=>{
  const t=new Date('2027-01-05T12:00:00Z');await page.clock.install({time:t});
  const rows=[['2026-11-02','Alfa',1500],['2026-11-10','Beta',800],['2026-12-02','Alfa',1500],['2026-12-04','Beta',800],['2027-01-02','Alfa',1500]].map(([day,name,v],i)=>({id:'pay-synth-'+i,date:day+'T12:00:00Z',ent:'sabadell',amount:-v,source:'ob',category:'ingreso',merchant:'Nomina '+name+' Laboratorio SL'}));
  await seedLoggedInDashboard(page,{__seedOnce:true,settings:{autoPrices:false,theme:'green',lang:'es',...(acreditada?{expenseBanks:['sabadell']}:{})},budget:0,accounts:[{id:'p405',ent:'sabadell',name:'Cuenta inventada',value:acreditada?5500:7000,role:acreditada?'diario':'fijos',...(acreditada?{spendFrom:true,bankIban:'ES-SYNTHETIC-405',balTipo:'CLBD',balTipos:['CLBD'],balSaldo:7000,anclaReglas:{r:240,v:5500,t:t.toISOString(),ap:+t}}:{})}],expenses:rows,flows:acreditada?[{id:'salary-fixture',kind:'income',name:'Nomina inventada',amount:1500,day:5,to:'sabadell',freq:'mes'}]:[],accountBalanceHistory:{'acc:p405':[{day:'2026-10-01',value:900},{day:'2026-10-31',value:900}]},investments:[],assets:[],debts:[],fixed:[],goals:[],history:[]});
  await page.goto('/');await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
  const hero=page.getByTestId('inicio-net-current');await expect(hero.locator('.v4-hero-amt')).toContainText(/7[.]?000/);await expect(hero.getByTestId('inicio-net-delta')).toContainText(acreditada?/2[.]?300/:/2[.]?865/);
  await hero.locator('.v42-net-info').click();await expect(page.locator('[data-sheet="net-info"]')).toContainText(acreditada?/3 dic/i:/mismo día del mes pasado/i);
  const unchanged=await page.evaluate(()=>mcLoadRaw('micartera_v3').expenses.filter(x=>x.id.startsWith('pay-synth-')).map(x=>[x.id,x.amount]).sort());expect(unchanged).toEqual(rows.map(x=>[x.id,x.amount]).sort());
});
