import {test,expect} from "@playwright/test";
import { datosDeuda } from "./plan-ficha-helpers.mjs";
import {seedLoggedInDashboard,dismissNews,esperaNubeQuieta,ponCelda} from "./fixtures.mjs";

const YM=2026*12+9;
const copy={
  es:{tab:"Deudas",edit:"Editar deuda",cancel:"Cancelar",save:"Guardar cambios",prompt:"Sin día de cargo · Poner día"},
  en:{tab:"Debts",edit:"Edit debt",cancel:"Cancel",save:"Save changes",prompt:"No payment day · Set day"},
  ca:{tab:"Deutes",edit:"Edita el deute",cancel:"Cancel·la",save:"Desa els canvis",prompt:"Sense dia de càrrec · Posa dia"}
};
const debt=(id,extra={})=>({id,name:"Deuda sintética "+id,value:1234.56,original:2345.67,monthly:100.01,amort:80.03,asOf:YM,account:"sabadell",unknown:{keep:7},...extra});
const rows=()=>[debt("missing"),debt("null",{day:null}),debt("zero",{day:0}),debt("dated",{day:28}),
  debt("finished",{value:0,months:1,asOf:YM-2}),debt("settled",{value:0,settledAt:"2026-10-01T10:00:00Z"}),debt("inactive",{monthly:0})];
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem("micartera_v3")).debts);
const sheet=(page,lang="es")=>page.getByRole("dialog",{name:copy[lang].edit,exact:true});
// La hoja de edición es AddHoja: las cifras son celdas con teclado propio (se leen por su texto y «elegida» = aria-pressed).
const F="data-debt-field",dia=(d)=>d.locator('[data-debt-field="day"]'),valor=(c)=>c.locator(".rpa-cell-v"),cancela=(d)=>d.locator(".pr6-back").click();
const financial=page=>page.evaluate(()=>{
  const s=loadState();
  return {accounts:s.accounts,debts:s.debts,fixed:s.fixed,flows:s.flows,oneoffs:s.oneoffs,goals:s.goals,
    assets:s.assets,investments:s.investments,expenses:s.expenses,
    balances:s.debts.map(d=>Math.round(debtBalance(d)*100)),charges:planChargesMonth(s,10,2026,18)};
});
async function open(page,lang="es",entry="plan",overrides={}){
  test.info().annotations.push({type:"own-clock"});
  await page.clock.install({time:new Date("2026-10-18T12:00:00Z")});
  await page.route("**/*",route=>new URL(route.request().url()).hostname==="127.0.0.1"?route.continue():route.abort());
  await seedLoggedInDashboard(page,{__seedOnce:true,debts:rows(),expenses:[],fixed:[],flows:[],oneoffs:[],goals:[],
    accounts:[{id:"fixed-a",ent:"sabadell",role:"fijos",value:5000.37},{id:"fixed-b",ent:"sabadell",role:"fijos",value:7000.19}],
    settings:{lang,autoPrices:false,theme:"green",reservaRules:[],simpleMode:false},...overrides});
  await page.goto("/");await page.waitForFunction(()=>!document.getElementById("mc-load"));await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('.botnav-tab[data-tour="plan"]')).toHaveClass(/active/);
  await expect.poll(()=>page.locator('[data-testid="plan-due"]').evaluate(el=>Math.abs(el.closest(".page").getBoundingClientRect().left))).toBeLessThan(2);
  modo=entry;
  if(entry==="debts")await page.getByRole("tab",{name:copy[lang].tab,exact:true}).click();
}
/* Plan A: el aviso «Falta el día» está en la fila y el campo se pone desde la ficha (Poner día). */
const FALTA=/Sin día de cargo|No payment day|Sense dia de càrrec/;
let modo="plan";
const active=page=>modo==="debts"?page.locator('[data-debt-id]:visible').filter({hasText:FALTA}):page.locator('.v4-screen:visible [data-debt-day-id]:visible');
const prompt=(page,id)=>modo==="debts"?page.locator('[data-debt-id="'+id+'"]:visible').filter({hasText:FALTA}):page.locator('[data-debt-day-id="'+id+'"]:visible');
const ponDia=async(page,id)=>{
  if(modo!=="debts"){ await page.locator('[data-debt-day-id="'+id+'"]:visible').click(); return; }
  await page.locator('[data-debt-id="'+id+'"]:visible').click(); await page.locator('[data-act="ficha-poner-dia"]').click();
};

for(const lang of Object.keys(copy))for(const entry of ["plan","debts"]){
  test(`${entry}/${lang}: ausencia, null y cero cancelan intactos y guardan día 1 explícito`,async({page})=>{
    await open(page,lang,entry);
    await expect(active(page)).toHaveCount(3);
    for(const id of ["dated","finished","settled","inactive"])await expect(prompt(page,id)).toHaveCount(0);
    for(const id of ["missing","null","zero"]){
      const before=await financial(page),beforeRows=await saved(page);
      await expect(prompt(page,id)).toBeVisible();
      if(entry==="debts")expect(await datosDeuda(page,page.locator('[data-debt-id="'+id+'"]'))).not.toMatch(/día 1\b|day 1\b|dia 1\b/i);
      if(lang==="es"&&id==="missing")await page.screenshot({path:test.info().outputPath(entry+"-sin-dia.png")});
      await ponDia(page,id);
      const dialog=sheet(page,lang),day=dia(dialog);
      await expect(day).toHaveAttribute("aria-pressed","true");await expect(valor(day)).toHaveText("—");
      await expect(day).toBeInViewport({ratio:1});
      if(lang==="es"&&id==="missing")await page.screenshot({path:test.info().outputPath(entry+"-editor-dia.png")});
      await expect(dialog.locator('[data-debt-field="name"]')).toHaveValue("Deuda sintética "+id);
      expect(await financial(page)).toEqual(before);
      await ponCelda(dialog,F,"day","31");await cancela(dialog);
      await expect(dialog).toHaveCount(0);expect(await financial(page)).toEqual(before);
      await ponDia(page,id);await expect(day).toHaveAttribute("aria-pressed","true");await ponCelda(dialog,F,"day","1");
      expect(await financial(page)).toEqual(before);
      await dialog.getByRole("button",{name:copy[lang].save,exact:true}).click();await expect(dialog).toHaveCount(0);
      const expected=beforeRows.map(d=>d.id===id?{...d,day:1}:d);
      await expect.poll(()=>saved(page)).toEqual(expected);await expect(prompt(page,id)).toHaveCount(0);
    }
    await page.reload();await page.waitForFunction(()=>!document.getElementById("mc-load"));
    expect((await saved(page)).slice(0,3).map(d=>d.day)).toEqual([1,1,1]);
  });
}
for(const entry of ["plan","debts"])for(const day of [2,31]){
  test(`${entry}: día ${day} usa el resultado financiero existente y mantiene las otras deudas`,async({page})=>{
    await open(page,"es",entry);const before=await saved(page);
    await ponDia(page,"missing");const dialog=sheet(page);
    await ponCelda(dialog,F,"day",String(day));
    const expected=await page.evaluate(day=>{const d=loadState().debts.find(d=>d.id==="missing");return debtEditResult(d,{...debtEditDraft(d),day:String(day)});},day);
    expect(expected.error).toBeUndefined();await dialog.getByRole("button",{name:copy.es.save,exact:true}).click();await expect(dialog).toHaveCount(0);
    expect(await saved(page)).toEqual(before.map(d=>d.id==="missing"?expected.item:d));
  });
}
test("día vacío, cero y 32 no guardan; la edición normal conserva su borrador legado",async({page})=>{
  await open(page,"es","debts");const before=await financial(page);await ponDia(page,"missing");
  const dialog=sheet(page),input=dia(dialog);
  for(const value of ["","0","32"]){await ponCelda(dialog,F,"day",value);await dialog.getByRole("button",{name:copy.es.save,exact:true}).click();await expect(dialog.getByRole("alert")).toBeVisible();expect(await financial(page)).toEqual(before);}
  await cancela(dialog);await expect(dialog).toHaveCount(0);
  await page.locator('[data-debt-id="missing"]').click();await page.locator('.rpt-sheet [data-act="ficha-editar"]').click();await expect(valor(input)).toHaveText("1");
  await dialog.getByRole("button",{name:copy.es.save,exact:true}).click();await expect(dialog).toHaveCount(0);
  expect(await financial(page)).toEqual(before);
});
test("Plan sencillo abre el mismo editor y cancelar conserva cifras y estado",async({page})=>{
  await open(page,"es","plan",{settings:{lang:"es",autoPrices:false,theme:"green",reservaRules:[],simpleMode:true}});
  const before=await financial(page);await ponDia(page,"missing");await expect(dia(sheet(page))).toHaveAttribute("aria-pressed","true");
  await cancela(sheet(page));await expect(sheet(page)).toHaveCount(0);expect(await financial(page)).toEqual(before);
});
for(const concurrent of [false,true])test(`día1 tras confirmar plazo revalida antes de normalizar, concurrencia=${concurrent}`,async({page})=>{
  const d=debt("term",{value:2000,original:2000,monthly:200,amort:200,months:10,asOf:YM-4});
  await open(page,"es","debts",{debts:[d]});await ponDia(page,"term");const dialog=sheet(page);
  await ponCelda(dialog,F,"day","1");await ponCelda(dialog,F,"balance","1300,25");
  const expected=await page.evaluate(()=>{const d=loadState().debts[0];return debtEditResult(d,{...debtEditDraft(d),day:"1",balance:"1300,25"});});
  expect(expected.error).toBeUndefined();
  await dialog.getByRole("button",{name:copy.es.save,exact:true}).click();await expect(page.locator(".askback")).toBeVisible();
  expect((await saved(page))[0]).toEqual(d);
  if(concurrent){
    await page.evaluate(()=>{const el=document.querySelector('[data-testid="debt-edit-form"]');let f=el[Object.keys(el).find(k=>k.startsWith("__reactFiber$"))];while(f&&!(f.memoizedProps?.state&&f.memoizedProps?.set))f=f.return;if(!f)throw Error("Falta editor real");f.memoizedProps.set(s=>({...s,debts:s.debts.map(d=>({...d,value:2050}))}));});
    await expect.poll(async()=>(await saved(page))[0].value).toBe(2050);
  }
  await page.locator(".askback").getByRole("button",{name:copy.es.save,exact:true}).click();
  if(concurrent){await expect(dialog.getByRole("alert")).toContainText("ha cambiado o se ha borrado");expect((await saved(page))[0]).toEqual({...d,value:2050});}
  else{await expect(dialog).toHaveCount(0);expect((await saved(page))[0]).toEqual({...expected.item,day:1});}
});

for(const localDay of [28,null])test(`conflicto aviso sin día: conserva borrador local ${localDay===null?"sin día":"28"} al revisar`,async({page})=>{
  // La copia diaria diferida no forma parte del gesto de revisar/cancelar que se compara aquí.
  await open(page,"es","debts",{lastBackup:"2026-10-18"});
  const live=()=>page.evaluate(()=>{
    const el=document.querySelector('[data-debt-id="missing"]');let f=el[Object.keys(el).find(k=>k.startsWith("__reactFiber$"))];
    while(f?.return)f=f.return;
    // El nodo DOM puede apuntar al alternate anterior: la comparación debe leer el árbol comprometido.
    const stack=[f.stateNode.current];
    while(stack.length){const current=stack.pop();if(current.type===Debts&&!current.memoizedProps.editorOnly)return current.memoizedProps.state;
      if(current.sibling)stack.push(current.sibling);if(current.child)stack.push(current.child);}
    throw Error("Falta estado comprometido de Deudas");
  });
  await page.evaluate(localDay=>{
    const el=document.querySelector('[data-debt-id="missing"]');let f=el[Object.keys(el).find(k=>k.startsWith("__reactFiber$"))];
    while(f&&!(f.memoizedProps?.state&&f.memoizedProps?.set))f=f.return;
    if(!f)throw Error("Falta set real de Deudas");
    f.memoizedProps.set(s=>{const d=s.debts.find(d=>d.id==="missing");return {...s,_planSync:{...s._planSync,owner:s._historyOwner,
      conflicts:[{kind:"debts",id:d.id,fields:["day","name","note"],local:{...d,day:localDay,name:"Borrador local",note:"Nota local conservada"}}]}};});
  },localDay);
  await expect.poll(async()=>(await live())._planSync?.conflicts?.[0]?.local.name).toBe("Borrador local");
  await esperaNubeQuieta(page);
  const before=await live();
  const review=async()=>{
    await ponDia(page,"missing");
    await page.getByRole("dialog").getByRole("button",{name:"Revisar mi cambio",exact:true}).click();
    const day=dia(sheet(page));
    await expect(valor(day)).toHaveText(localDay===null?"—":"28");await expect(day).toHaveAttribute("aria-pressed","true");await expect(day).toBeInViewport({ratio:1});
    await expect(sheet(page).locator('[data-debt-field="name"]')).toHaveValue("Borrador local");
    await expect(sheet(page).locator('[data-debt-field="note"]')).toHaveValue("Nota local conservada");
    return day;
  };
  await review();expect(await live()).toEqual(before);
  await cancela(sheet(page));await expect(sheet(page)).toHaveCount(0);
  expect(await live()).toEqual(before);
  if(localDay===null){
    await review();await ponCelda(sheet(page),F,"day","1");expect(await live()).toEqual(before);
    await sheet(page).getByRole("button",{name:copy.es.save,exact:true}).click();await expect(sheet(page)).toHaveCount(0);
    const after=await live();expect(after.debts).toEqual(before.debts.map(d=>d.id==="missing"?{...d,day:1,name:"Borrador local",note:"Nota local conservada"}:d));
    expect(after._planSync.conflicts).toEqual([]);
  }
});
