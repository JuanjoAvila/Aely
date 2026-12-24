import { test, expect, devices } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews, ponCelda } from "./fixtures.mjs";

const textos={
  es:{metas:"Metas",title:"Ahorro mensual",add:"Añadir ahorro",save:"Guardar regla"},
  en:{metas:"Goals",title:"Monthly saving",add:"Add saving",save:"Save rule"},
  ca:{metas:"Metes",title:"Estalvi mensual",add:"Afegeix estalvi",save:"Desar regla"}
};
const octubre="2026-10-31T12:00:00Z", noviembre="2026-11-02T12:00:00Z";
const goal={id:"g1",name:"Ahorro sintetico",emoji:"🎯",target:5000,saved:0};
const salary={id:"salary",date:"2026-10-25T12:00:00Z",amount:-2000,merchant:"NOMINA SINTETICA",category:"ingreso",ent:"sabadell",source:"ob:sabadell",status:"BOOK"};
// El alta y el cambio de mes desbloquean logros; sus avisos comparten el único toast de App
// con los errores de nube. Esta suite prueba el transporte mensual, no los avisos de logros.
const badges=["first_goal","first_underbudget","first_reto","streak_3","save_100","save_500","save_1000","save_5000"];

async function boot(page,reload=false){
  if(reload) await page.reload(); else await page.goto("/");
  await expect(page.locator(".botnav")).toBeVisible({timeout:30_000});
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await dismissNews(page);
}
async function nav(page,id){
  // Metas queda al fondo: volver arriba evita confundir la barra oculta con un fallo del presupuesto.
  await page.locator(".page").evaluateAll(pages=>pages.forEach(el=>{el.scrollTop=0;}));
  await page.locator('.botnav-tab[data-tour="'+id+'"]').click();
}
async function metas(page,t){
  await nav(page,"plan");
  await page.getByRole("tab",{name:t.metas,exact:true}).click();
}
async function disk(page){ return page.evaluate(()=>{
  const s=JSON.parse(localStorage.getItem("micartera_v3"));
  return {...s,expenses:JSON.parse(localStorage.getItem("micartera_v3_exp")||"[]")};
}); }
async function saved(page,amount){
  // Se comprueba la cifra del progreso, no un porcentaje o el nombre de la regla.
  await page.locator("[data-goal-id]").filter({hasText:goal.name}).click();
  const ficha=page.getByTestId("plan-meta-ficha");
  await expect(ficha.getByTestId("goal-saved")).toHaveText(new RegExp("^"+amount+"\\s"));
  await ficha.locator(".rpt-sx").click();
  await expect(ficha).toHaveCount(0);
}
async function presupuesto(page,amount){
  await nav(page,"gastos");
  // Gastos v5: sin gastos, el margen de la cabecera es el presupuesto que deja la reserva.
  await expect(page.locator('.page-scroll-host [data-testid="gastos-estado"]')).toContainText(new RegExp(amount+" € (por debajo|under|per sota)"));
  await nav(page,"inicio");
  await expect(page.locator(".v42-cycle-of")).toContainText(String(amount));
}
async function alta(page,lang,cycle=false){
  await page.clock.install({time:new Date(octubre)});
  await seedLoggedInDashboard(page,{__seedOnce:true,budget:1000,goals:[goal],expenses:[salary],badges,gmLevel:0,
    accounts:[{id:"bank",ent:"sabadell",name:"Diaria",value:3000,role:"diario",spendFrom:true}],
    settings:{autoPrices:false,theme:"green",lang,gTotalMode:"split",budgetCycle:cycle,expenseBanks:["sabadell"],reservaRules:[]}});
  await boot(page);
  const t=textos[lang];
  await metas(page,t);
  // La regla mensual nace del interruptor «Restar del presupuesto» en la hoja de la meta (la tarjeta «Ahorro mensual» ya no existe).
  await page.locator("[data-goal-id]").filter({hasText:goal.name}).click();
  await page.getByTestId("plan-meta-ficha").locator('[data-act="ficha-editar"]').click();
  const form=page.getByTestId("goal-add-form");
  await ponCelda(form,"data-goal-field","monthly","100");
  await form.locator('[data-act="hoja-restar"]').click();
  await form.locator('[data-act="hoja-guardar"]').click();
  await expect(form).toHaveCount(0);
  if(await page.getByTestId("plan-meta-ficha").count()) await page.locator(".rpt-sx").click();
  await saved(page,100);
  await expect.poll(async()=> (await disk(page)).reservaLog?.length).toBe(1);
  await presupuesto(page,900);
  return disk(page);
}
async function interceptar(page){
  // El pull del arranque va en un hueco (hasta 2,5 s). Si sustituimos pullState antes, esa
  // lectura cuenta como la del mes y el segundo retorno parece un reintento.
  await expect.poll(()=>page.evaluate(()=>window.__mcBootReady===true)).toBe(true);
  // Si aun así quedara un aviso de logro, que se retire antes de provocar el error:
  // los dos comparten el único `.toast`.
  await expect(page.locator(".toast")).toHaveCount(0);
  await page.evaluate(()=>{
    window.__mensualPulls=0; window.__mensualBank=0; window.__mensualPushes=[];
    cloud.bankSync=async function(){ window.__mensualBank++; return {}; };
    // El doble compartido no guarda app_state: un UPDATE con sello devuelve [] y fabrica un
    // conflicto tras la nube inválida. Guardar aquí la copia enviada conserva el rescate real
    // sin introducir un segundo pull ajeno al caso ni ocultar un asiento mensual en el payload.
    cloud.pushState=async function(uid,data,lastKnownUpdatedAt){
      window.__mensualPushes.push({uid,data:JSON.parse(JSON.stringify(data)),lastKnownUpdatedAt});
      const rev=new Date().toISOString(); window.__mensualRev=rev;
      return {updated_at:rev};
    };
    // El sondeo pregunta la revisión de la fila. Si siguiera leyendo la del doble compartido (que no
    // guarda app_state), vería la de antes del ACK y relanzaría un pull que en real no existe: tras
    // subir, la fila lleva justo la revisión del ACK (04/12/2026, sondeo-pisa-aporte).
    const peek=cloud.peekStateRevision;
    cloud.peekStateRevision=async function(){
      return window.__mensualRev!==undefined?window.__mensualRev:peek.apply(this,arguments);
    };
    cloud.pullState=function(){
      window.__mensualPulls++;
      return new Promise(function(resolve,reject){ window.__mensualResolve=resolve; window.__mensualReject=reject; });
    };
    // El cambio de reloj no debe abrir el informe del mes encima de la pantalla bajo prueba.
    localStorage.setItem("_mr2026-11","1");
  });
}
async function volver(page){ await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange"))); }
async function nube(page,state){
  await page.evaluate(({state,noviembre})=>{
    state._savedAt=Date.parse(noviembre);
    window.__mensualRev=noviembre;
    window.__mensualResolve({data:state,updated_at:noviembre});
  },{state,noviembre});
}

for(const lang of Object.keys(textos)){
  test(`retorno nativo sin visibilitychange también espera nube y aporta el mes (${lang})`,async({page})=>{
    await page.addInitScript(()=>{
      window.__mensualNative=[];
      window.Capacitor={isNativePlatform:()=>false,Plugins:{App:{addListener:function(name,cb){
        if(name==="appStateChange") window.__mensualNative.push(cb);
        return Promise.resolve({remove:function(){ const i=window.__mensualNative.indexOf(cb); if(i>=0) window.__mensualNative.splice(i,1); }});
      }}}};
    });
    const original=await alta(page,lang);
    await metas(page,textos[lang]); await interceptar(page);
    await page.clock.setSystemTime(new Date(noviembre));
    // En algunos Android solo llega este evento: añadir visibilitychange escondería la omisión.
    await page.evaluate(()=>{ for(const cb of window.__mensualNative) cb({isActive:true}); });
    await expect.poll(()=>page.evaluate(()=>window.__mensualPulls)).toBe(1);
    await saved(page,100);
    await nube(page,original); await saved(page,200);
    await expect.poll(async()=> (await disk(page)).reservaLog?.length).toBe(2);
    await presupuesto(page,900);
    expect(await page.evaluate(()=>window.__mensualBank)).toBe(0);
  });

  test(`alta 100 sobre 1000 y otro mes dentro del mismo ciclo aportan 200 (${lang})`,async({page})=>{
    const original=await alta(page,lang,true);
    await metas(page,textos[lang]);
    await interceptar(page);
    await page.clock.setSystemTime(new Date(noviembre));
    await volver(page);
    await expect.poll(()=>page.evaluate(()=>window.__mensualPulls)).toBe(1);
    // Antes de recibir la nube no se acredita noviembre con una copia local que puede estar atrasada.
    await saved(page,100);
    expect((await disk(page)).reservaLog.map(x=>x.mensual)).toEqual(["2026-10"]);
    await nube(page,original);
    await saved(page,200);
    await expect.poll(async()=> (await disk(page)).reservaLog?.length).toBe(2);
    expect((await disk(page)).reservaLog.map(x=>[x.mensual,x.amount])).toEqual([["2026-10",100],["2026-11",100]]);
    // El cobro del 25/10 sigue siendo el ancla del ciclo: cuentan ambos descuentos, no solo el último.
    await presupuesto(page,800);
    await volver(page); await volver(page);
    expect(await page.evaluate(()=>[window.__mensualPulls,window.__mensualBank])).toEqual([1,0]);
    expect((await disk(page)).expenses.map(x=>x.id)).toEqual(["salary"]);
    await boot(page,true);
    await metas(page,textos[lang]); await saved(page,200);
    expect((await disk(page)).reservaLog).toHaveLength(2);
  });

  test(`pull fallido al volver no aporta y el siguiente retorno sí lo reintenta (${lang})`,async({page})=>{
    const original=await alta(page,lang);
    await metas(page,textos[lang]); await interceptar(page);
    await page.clock.setSystemTime(new Date(noviembre)); await volver(page);
    await expect.poll(()=>page.evaluate(()=>window.__mensualPulls)).toBe(1);
    await page.evaluate(()=>window.__mensualReject(new Error("fallo sintetico")));
    // Dejar terminar la promesa evita que un segundo evento mida el bloqueo del vuelo anterior.
    await expect(page.locator(".toast")).toContainText(/No se han podido traer|Couldn't fetch|No s'han pogut portar/);
    await saved(page,100);
    expect((await disk(page)).reservaLog).toHaveLength(1);
    await volver(page);
    await expect.poll(()=>page.evaluate(()=>window.__mensualPulls)).toBe(2);
    await nube(page,original); await saved(page,200);
    await expect.poll(async()=> (await disk(page)).reservaLog?.length).toBe(2);
    await presupuesto(page,900);
    expect(await page.evaluate(()=>window.__mensualBank)).toBe(0);
  });

  test(`estado de nube inválido no acredita un mes con la copia local (${lang})`,async({page})=>{
    await alta(page,lang);
    await metas(page,textos[lang]); await interceptar(page);
    await page.clock.setSystemTime(new Date(noviembre)); await volver(page);
    await expect.poll(()=>page.evaluate(()=>window.__mensualPulls)).toBe(1);
    await nube(page,{incomplete:true});
    await expect(page.locator(".toast")).toContainText(/no se pueden leer|can't be read|no es poden llegir/);
    // Recuperar la copia local no acredita que el estado remoto carezca ya de un asiento del mes.
    await saved(page,100);
    expect((await disk(page)).reservaLog).toHaveLength(1);
    const rescue=await page.evaluate(()=>window.__mensualPushes.find(x=>x.lastKnownUpdatedAt==="2026-11-02T12:00:00Z"));
    expect(rescue.uid).toBe("e2e-user");
    expect(rescue.data.goals.find(x=>x.id==="g1").saved).toBe(100);
    expect(rescue.data.reservaLog.map(x=>[x.mensual,x.amount])).toEqual([["2026-10",100]]);
    expect(await page.evaluate(()=>window.__mensualBank)).toBe(0);
  });

  test(`otro cliente adopta el asiento mensual de la nube sin duplicarlo (${lang})`,async({page,browser})=>{
    const original=await alta(page,lang);
    const first=original.reservaLog[0];
    const remote={...original,_savedAt:Date.parse(noviembre),goals:[{...goal,saved:200}],reservaLog:[first,
      {...first,id:first.id.replace("2026-10","2026-11"),incomeKey:first.incomeKey.replace("2026-10","2026-11"),mensual:"2026-11",date:noviembre}]};
    delete remote.expenses;
    const secondContext=await browser.newContext({...devices["Pixel 5"],baseURL:new URL(page.url()).origin});
    try{
      const second=await secondContext.newPage();
      await second.clock.install({time:new Date(noviembre)});
      await seedLoggedInDashboard(second,{__seedOnce:true,...original,
        __cloudRows:{app_state:[{data:remote,updated_at:noviembre}]}});
      await boot(second); await metas(second,textos[lang]); await saved(second,200);
      await expect.poll(async()=> (await disk(second)).reservaLog?.length).toBe(2);
      await presupuesto(second,900);
      await interceptar(second); await volver(second); await volver(second);
      expect(await second.evaluate(()=>[window.__mensualPulls,window.__mensualBank])).toEqual([0,0]);
      await boot(second,true); await metas(second,textos[lang]); await saved(second,200);
      expect((await disk(second)).reservaLog).toHaveLength(2);
    }finally{ await secondContext.close(); }
  });
}
