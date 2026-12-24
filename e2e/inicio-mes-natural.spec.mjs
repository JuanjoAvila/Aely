import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

const idiomas=[
  {lang:"es",money:"Dinero",cycle:"Ciclo de cobro",pace:x=>x+" € al día durante 3 días"},
  {lang:"en",money:"Money",cycle:"Pay cycle",pace:x=>x+" € a day for 3 days"},
  {lang:"ca",money:"Diners",cycle:"Cicle de cobrament",pace:x=>x+" € al dia durant 3 dies"},
];
// El anillo enseña lo que QUEDA, igual que la cifra «Te quedan» de su derecha (Inicio v4.2):
// agotado o pasado es 0 %, sin tocar es 100 %. Y el reparto diario sale siempre que quede
// dinero y días, también en el mes natural: el 28/9 faltan 3 días para el 1/10.
// Desde el 26/10/2026 el mes natural resta los ingresos SALVO la nómina: el ingreso de 2.000 lleva
// «Nómina» para seguir probando que la nómina no vacía el uso del límite (sin nombre contaría).

async function ciclo(page,caso){
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent("mc-open-settings")));
  const settings=page.locator(".settings-push.open");
  await expect(settings).toBeVisible();
  // La entrada de Ajustes y el despliegue del grupo mueven la fila.
  // La clase open ya está puesta al inicio de cada transición.
  const enReposo=el=>el.getAnimations().every(a=>a.playState==="finished");
  await expect.poll(()=>settings.evaluate(enReposo),"Ajustes ha terminado de entrar").toBe(true);
  // Ajustes recuerda el grupo abierto en esta sesión. Volver a pulsarlo cierra
  // la sección debajo del dedo, aunque el interruptor siga montado durante la salida.
  const grupo=settings.locator("button.set-row").filter({hasText:caso.money}).first();
  const flecha=grupo.locator(".sr-chev");
  await expect(flecha).toBeVisible();
  if(!await grupo.locator(".sr-chev.open").count()) await grupo.click();
  await expect(flecha).toHaveClass(/\bopen\b/);
  const control=page.locator("button.set-row").filter({hasText:caso.cycle});
  const panel=settings.locator(".collapsible.open").filter({has:control});
  const fila=panel.locator(control);
  const interruptor=fila.locator(".swx");
  await expect(interruptor).toBeVisible();
  await expect.poll(()=>panel.evaluate(enReposo),"el grupo de dinero terminó de abrirse").toBe(true);
  await fila.scrollIntoViewIfNeeded();
  await expect(fila).toBeInViewport({ratio:1});
  const activo=await fila.locator(".swx.on").count();
  await fila.click();
  await expect(interruptor).toHaveClass(activo?"swx":"swx on");
  await settings.locator(".settings-push-h .back").click();
  await expect(settings).toHaveCount(0);
}

for(const caso of idiomas) for(const limite of [
  {name:"agotado",spent:1000,pct:"100%",over:false},
  {name:"excedido",spent:1200,pct:"120%",over:true},
  {name:"reservado entero",spent:100,reserved:1000,pct:">100%",over:true},
  {name:"sin actividad",spent:0,pct:"0%",over:false,daily:333},
  {name:"sin presupuesto",spent:100,budget:0},
]) test(`Inicio distingue ${limite.name} (${caso.lang})`,async({page})=>{
  await page.clock.install({time:new Date("2026-09-28T12:00:00Z")});
  await seedLoggedInDashboard(page,{budget:limite.budget==null?1000:limite.budget,
    settings:{autoPrices:false,theme:"green",lang:caso.lang,gTotalMode:"net",budgetCycle:false},
    expenses:limite.spent?[{id:"g",date:"2026-09-27T12:00:00Z",amount:limite.spent,category:"super"},
      {id:"i",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso"}]:[],
    reservaLog:limite.reserved?[{date:"2026-09-27T12:00:00Z",amount:limite.reserved}]:[],
  });
  await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
  const dash=page.locator(".v4-budget");
  if(limite.budget===0){
    await expect(dash).toHaveCount(0);
    await expect(page.locator(".v4-empty").filter({hasText:/Pon un presupuesto al mes|Set a monthly budget|Posa un pressupost al mes/})).toBeVisible();
  }else{
    await expect(dash.locator(".v4-ring .num")).toHaveText(limite.pct);
    // Pasado del límite se enseña el exceso en positivo y el anillo cuenta lo usado (26/10/2026).
    const rem=1000-(limite.reserved||0)-limite.spent;
    await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText(new Intl.NumberFormat(caso.lang==="en"?"en-GB":"es-ES",{useGrouping:"always"}).format(Math.abs(rem))+" €");
    await expect(dash).toHaveAttribute("data-state",limite.over?"over":limite.spent===0?"comfort":"good");
    if(limite.daily) await expect(dash.getByTestId("inicio-cycle-pace")).toHaveText(caso.pace(limite.daily));
    else await expect(dash.getByTestId("inicio-cycle-pace")).toHaveCount(0);
  }
});

for(const caso of idiomas) for(const perfil of ["split","net"]){
  test(`salir del ciclo muestra gasto mensual coherente (${caso.lang}, ${perfil})`,async({page})=>{
    await page.clock.install({time:new Date("2026-09-28T12:00:00Z")});
    await seedLoggedInDashboard(page,{
      __seedOnce:true,budget:1000,settings:{autoPrices:false,theme:"green",lang:caso.lang,gTotalMode:perfil,budgetCycle:true,expenseBanks:["sabadell"]},
      accounts:[{id:"sb",ent:"sabadell",name:"Diaria",value:1000,role:"diario",spendFrom:true},
        {id:"rv",ent:"revolut",name:"Reserva",value:500,role:"ahorro",spendFrom:false}],
      expenses:[
        {id:"antes",date:"2026-09-20T12:00:00Z",amount:500,merchant:"Compra anterior",category:"super",ent:"sabadell"},
        {id:"nomina",date:"2026-09-26T12:00:00Z",amount:-2000,merchant:"Nómina",category:"ingreso",ent:"sabadell"},
        {id:"compra",date:"2026-09-27T12:00:00Z",amount:100,merchant:"Compra reciente",category:"super",ent:"sabadell"},
        {id:"bizum",date:"2026-09-27T14:00:00Z",amount:-80,merchant:"Bizum recibido",category:"ingreso",ent:"sabadell"},
        {id:"otro",date:"2026-09-27T15:00:00Z",amount:900,merchant:"Banco excluido",category:"super",ent:"revolut"},
        {id:"neutro",date:"2026-09-27T16:00:00Z",amount:300,merchant:"Traspaso",category:"traspaso",ent:"sabadell"},
        {id:"dup",date:"2026-09-27T17:00:00Z",amount:250,merchant:"Posible repetido",category:"super",ent:"sabadell",possibleDup:true},
      ],reservaLog:[{date:"2026-09-21T12:00:00Z",amount:100}],
    });
    await page.goto("/");
    await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
    await page.waitForFunction(()=>!document.getElementById("mc-load"));
    await dismissNews(page);
    const dash=page.locator(".v4-budget"), ring=dash.locator(".v4-ring .num");
    // En el ciclo quedan 980 de 1000; al salir, el mes natural deja 380 de 900: 600 de compras
    // menos el Bizum de 80 (la nómina no resta; decisión del dueño, 26/10/2026; antes 300 = bruto).
    await expect(ring).toHaveText("2%");
    await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText("980 €");
    await ciclo(page,caso);
    await expect(ring).toHaveText("58%");
    await expect(dash.locator(".v42-cycle-amount>.serif")).toHaveText("380 €");
    await expect(dash.locator(".v42-cycle-of")).toContainText("900");
    // 380 € entre 3 días son 126,67: el reparto diario redondea hacia abajo para no pasarse.
    await expect(dash.getByTestId("inicio-cycle-pace")).toHaveText(caso.pace(126));
    await page.locator('.botnav-tab[data-tour="gastos"]').click();
    // El balance mensual positivo es legítimo; no se transforma en gasto para arreglar Inicio.
    // Gastos v5: la cifra de la cabecera fija sustituye a la de la tarjeta resumen.
    await expect(page.locator('.page-scroll-host [data-testid="gastos-cifra"]')).toContainText(perfil==="net"?(caso.lang==="en"?"1,480":"1.480"):"600");
    await page.locator('.botnav-tab[data-tour="inicio"]').click();
    await ciclo(page,caso);
    await expect(ring).toHaveText("2%");
    await ciclo(page,caso);
    await page.reload();
    await expect(page.locator(".botnav")).toBeVisible();
    await page.waitForFunction(()=>!document.getElementById("mc-load"));
    await dismissNews(page);
    await expect(ring).toHaveText("58%");
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("micartera_v3")).settings.gTotalMode)).toBe(perfil);
  });
}
