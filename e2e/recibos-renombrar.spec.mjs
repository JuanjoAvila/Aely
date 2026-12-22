import { test, expect } from "@playwright/test";
import { seedLoggedInDashboard, dismissNews } from "./fixtures.mjs";

for(const legacy of [false,true])for(const name of ["IBI","Impuesto de vivienda"]){
  test((legacy?"legacy":"nuevo")+": recibo cobrado conserva vínculo al renombrar a "+name,async({page})=>{
    await page.clock.install({time:new Date("2026-10-18T12:00:00+02:00")});
    const bill={id:"recibo-sintetico",name:"Ibi",amount:123.45,freq:"mes",day:10,account:"sabadell"};
    const charge={id:"cargo-sintetico",extId:"ref-sintetica-1",obAcc:"cuenta-sintetica",date:"2026-10-10",merchant:"TRIBUTO MUNICIPAL SINTETICO",obName:"TRIBUTO MUNICIPAL SINTETICO",amount:123.45,ent:"sabadell",category:"otros",source:"ob",status:"BOOK"};
    await seedLoggedInDashboard(page,{__seedOnce:true,accounts:[{id:"cuenta-sintetica",ent:"sabadell",role:"fijos",value:800}],fixed:[bill],expenses:[charge],bankTx:[],debts:[],flows:[],oneoffs:[],settings:{autoPrices:false,theme:"green",lang:"es"}});
    await page.goto("/");await expect(page.locator(".botnav")).toBeVisible();await page.waitForFunction(()=>!document.getElementById("mc-load"));await dismissNews(page);
    const before=await page.evaluate(legacy=>{
      const s=mcLoadRaw(mcStateKey()),n=linkFixedPayment(s,"cargo-sintetico","recibo-sintetico",2026,10,18);
      if(legacy){const p=n.fixed[0].paymentProofs[24322];p.model=fixedPaymentModel(n.fixed[0],10);delete p.modelVersion;delete p.receiptId;delete p.receiptName;}
      // Solo al sembrar a mano. El pagehide de este documento aún puede
      // volcar el estado de React anterior a la preparación del recibo.
      mcSaveRaw(mcStateKey(),n);mcMarcarNoVolcar();
      const status=fixedPaymentState(n,n.fixed[0],2026,10,18);
      return {paid:status.paid,cents:Math.round(status.paidAmount*100),expenses:n.expenses,accounts:n.accounts,proof:n.fixed[0].paymentProofs[24322]};
    },legacy);
    expect(before.paid).toBe(true);expect(before.cents).toBe(12345);
    await page.reload();await dismissNews(page);
    expect(await page.evaluate(()=>mcSkipPersist())).toBe(false);
    await page.locator('.botnav-tab[data-tour="plan"]').click();
    await expect(page.locator('div[data-seg="recibos"] .v4-paid').filter({hasText:"Ibi"})).toHaveCount(1);
    const manage=await page.evaluate(()=>t("pr6_todos"));
    await page.locator('.v4-screen > [data-seg="recibos"]').getByRole("button",{name:manage,exact:true}).click();
    const hub=page.locator('[data-bills-manage]');
    await hub.locator('.v4-bills-row').filter({hasText:"Ibi"}).click();
    // Renombrar es la hoja por pasos (Plan › Recibos v6, tanda 4): resumen → Nombre → Guardar.
    const pasos=page.locator('.v4-sheet[data-sheet="recibo-pasos"]');
    await pasos.locator('[data-rp4-fila="0"]').click();
    await pasos.locator('[data-rp4-paso="0"] [data-rp4="name"]').fill(name);
    await pasos.locator(".rp4-cta").click();
    await expect(pasos).toHaveAttribute("data-paso","4");
    await pasos.locator(".rp4-cta").click();
    await expect(pasos).toHaveCount(0);
    await expect.poll(()=>page.evaluate(()=>mcLoadRaw(mcStateKey()).fixed[0].name)).toBe(name);
    await page.reload();await dismissNews(page);
    const after=await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey()),r=s.fixed[0],p=fixedPaymentState(s,r,2026,10,18);return {id:r.id,name:r.name,paid:p.paid,cents:Math.round(p.paidAmount*100),proof:r.paymentProofs[24322],expenses:s.expenses,accounts:s.accounts};});
    expect(after.id).toBe(bill.id);expect(after.name).toBe(name);
    expect(after.expenses).toEqual(before.expenses);expect(after.accounts).toEqual(before.accounts);
    expect(after.proof.identity).toBe(before.proof.identity);
    expect(after.paid).toBe(true);expect(after.cents).toBe(12345);
    await expect(page.locator('div[data-seg="recibos"] .v4-paid').filter({hasText:name})).toHaveCount(1);
  });
}

test("vínculo ya roto se recupera sólo al confirmar el cargo desde Gastos",async({page})=>{
  await page.clock.install({time:new Date("2026-10-18T12:00:00+02:00")});
  await seedLoggedInDashboard(page,{__seedOnce:true,accounts:[{id:"cuenta",ent:"sabadell",role:"diario",spendFrom:true,value:800}],fixed:[{id:"recibo-roto",name:"Ibi",amount:123.45,freq:"mes",day:10,account:"sabadell"}],expenses:[{id:"cargo-roto",extId:"referencia-roto",obAcc:"cuenta",date:"2026-10-10",merchant:"TRIBUTO SINTETICO",obName:"TRIBUTO SINTETICO",amount:123.45,ent:"sabadell",category:"otros",source:"ob",status:"BOOK"}],bankTx:[],debts:[],flows:[],oneoffs:[],settings:{autoPrices:false,theme:"green",lang:"es"}});
  await page.goto("/");await expect(page.locator(".botnav")).toBeVisible();await page.waitForFunction(()=>!document.getElementById("mc-load"));await dismissNews(page);
  const before=await page.evaluate(()=>{
    const s=mcLoadRaw(mcStateKey()),n=linkFixedPayment(s,"cargo-roto","recibo-roto",2026,10,18),f=n.fixed[0],p=f.paymentProofs[24322];
    p.model=fixedPaymentModel(f,10);delete p.modelVersion;delete p.receiptId;delete p.receiptName;f.name="IBI";
    // La semilla sustituye el estado de arranque solo en el documento saliente.
    mcSaveRaw(mcStateKey(),n);mcMarcarNoVolcar();
    const i=insumosSaldoGasto(n);
    return {expenses:n.expenses,accounts:n.accounts,proof:p,saldo:+saldoCuentaMostrada(n.accounts[0],{injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest}).toFixed(2)};
  });
  await page.reload();await dismissNews(page);
  // Un recibo sin vínculo también saldría impagado. Exigir el vínculo roto
  // y el guardado activo antes de probar la reparación y su persistencia.
  const seeded=await page.evaluate(()=>{
    const s=mcLoadRaw(mcStateKey()),f=s.fixed[0];
    return {skip:mcSkipPersist(),name:f.name,proof:f.paymentProofs?.[24322],paid:fixedPaymentState(s,f,2026,10,18).paid};
  });
  expect(seeded).toEqual({skip:false,name:"IBI",proof:before.proof,paid:false});
  await page.locator('.botnav-tab[data-tour="gastos"]').click();
  await page.locator('.v4-gastos-list-body button.v4-mov').filter({hasText:"TRIBUTO SINTETICO"}).click();
  await page.getByTestId("exp-receipt").click();
  // La ficha conserva el vínculo durable roto para que se pueda deshacer primero.
  const quitar=page.getByTestId("exp-receipt-unlink");
  // El botón ya existe cuando solo asoma una parte. Si el panel sigue
  // creciendo, el botón puede desplazarse entre pulsar y soltar.
  await expect(page.getByTestId("exp-receipt")).toHaveAttribute("aria-expanded","true");
  await expect(quitar).toBeVisible();
  await expect.poll(()=>quitar.evaluate(el=>{
    const panel=el.closest(".v4-ficha-fold.open");
    return !!panel&&panel.getAnimations().length===0;
  }),"el panel de recibos terminó de abrirse").toBe(true);
  await quitar.scrollIntoViewIfNeeded();
  await expect(quitar).toBeInViewport({ratio:1});
  await quitar.click();
  await expect(quitar).toHaveCount(0);
  await page.getByTestId("exp-receipt-recibo-roto").click();
  await page.locator('.askback button.btn-primary').click();
  await expect(page.getByTestId("exp-receipt")).toContainText("IBI");
  await page.reload();await dismissNews(page);
  const after=await page.evaluate(()=>{const s=mcLoadRaw(mcStateKey()),p=fixedPaymentState(s,s.fixed[0],2026,10,18),i=insumosSaldoGasto(s);
    return {paid:p.paid,cents:Math.round(p.paidAmount*100),expenses:s.expenses,saldo:+saldoCuentaMostrada(s.accounts[0],{injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest}).toFixed(2)};});
  /* Confirmado, el cargo de su cuenta del día a día lleva la marca del recibo y deja de sumar en el gastado
     (fallo de la pareja, 02/12/2026); el saldo que se ve no se mueve. */
  expect(after.paid).toBe(true);expect(after.cents).toBe(12345);
  expect(after.expenses).toEqual(before.expenses.map(e=>e.id==="cargo-roto"?Object.assign({},e,{reciboId:"recibo-roto"}):e));
  expect(after.saldo).toBe(before.saldo);
  await page.locator('.botnav-tab[data-tour="plan"]').click();
  await expect(page.locator('div[data-seg="recibos"] .v4-paid').filter({hasText:"IBI"})).toHaveCount(1);
});
