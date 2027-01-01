import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";
import fs from "node:fs";
import { seedLoggedInDashboard, dismissNews, installFixtureClock, gastosRoot, gastosSeccion, gastosCifra } from "./fixtures.mjs";

async function monta(page, subs=false){
  await seedLoggedInDashboard(page,{settings:{lang:"es",autoPrices:false}});
  if(process.env.MC_CIFRA_BASE) await page.route(/http:\/\/127\.0\.0\.1:\d+\/$/, r=>r.fulfill({contentType:"text/html",body:fs.readFileSync(process.env.MC_CIFRA_BASE)}));
  await page.goto("/"); await expect(page.locator(".botnav")).toBeVisible(); await dismissNews(page);
  await page.waitForFunction(()=>!document.getElementById("mc-load"));
  await page.evaluate(subs=>{
    const host=document.createElement("div"); host.id="cifra-fixture";
    host.style.cssText="position:fixed;top:80px;left:8px;z-index:2147483647;width:370px;background:white;color:black";
    if(subs) host.dataset.secc="subs";
    document.body.appendChild(host);
    const root=ReactDOM.createRoot(host);
    window.pintaCifra=n=>ReactDOM.flushSync(()=>root.render(React.createElement(GxCifra,{n})));
    window.fotoCifra=()=>[...host.querySelectorAll('.gx-num-ent .gx-dig')].map(e=>{
      const r=e.getBoundingClientRect(), y=(r.top+r.bottom)/2;
      const g=[...e.querySelectorAll('.gx-dig-tira>span')].find(x=>{const b=x.getBoundingClientRect();return b.top<=y&&b.bottom>y;});
      return {d:g?+g.textContent:null,op:+getComputedStyle(e).opacity};
    });
    window.trazaCifra=async(ms)=>{const a=[],t=performance.now();while(performance.now()-t<ms){await new Promise(requestAnimationFrame);a.push(window.fotoCifra());}return a;};
  },subs);
}
function camino(a,b){ const d=((b-a+15)%10)-5; return Array.from({length:Math.abs(d)+1},(_,i)=>(a+Math.sign(d)*i+10)%10); }
function limpio(arr){return arr.filter((x,i)=>!i||x!==arr[i-1]);}
for(const subs of [false,true]) test(`rodillo visible: diez saltos de borde, ${subs?'suscripciones':'gastos'}`,async({page})=>{
  await monta(page,subs);
  for(const [a,b] of [[0,9],[9,0],[1,8],[8,1],[9,2],[2,9],[0,4],[4,0],[6,9],[9,6]]){
    const r=await page.evaluate(async({a,b,subs})=>{pintaCifra(a);await trazaCifra(subs?780:260);pintaCifra(b);const dur=[...document.querySelectorAll("#cifra-fixture .gx-num-ent .gx-dig-tira")].flatMap(e=>e.getAnimations()).map(a=>a.effect.getTiming().duration);return {dur,frames:await trazaCifra(subs?800:270)};},{a,b,subs});
    expect(r.dur).toContain(subs?620:200); const vis=limpio([a,...r.frames.map(x=>x[0]?.d)]); expect(vis.at(-1),`${a}→${b}`).toBe(b);
    expect(vis.every(x=>camino(a,b).includes(x)),`${a}→${b}: ${vis}`).toBe(true);
    expect(vis.map(x=>camino(a,b).indexOf(x))).toEqual(vis.map(x=>camino(a,b).indexOf(x)).sort((x,y)=>x-y));
  }
});
test('la cifra que sobra se desvanece y los destinos mantienen sus dígitos',async({page})=>{
  await monta(page);for(const [a,b] of [[12305,9874],[9874,12305],[1000,999],[100,99],[99999,100000]]){
    const r=await page.evaluate(async({a,b})=>{pintaCifra(a);await trazaCifra(270);const inicio=fotoCifra();pintaCifra(b);const inmed=fotoCifra();const traza=await trazaCifra(280);return {inicio,inmed,traza,fin:fotoCifra(),label:document.querySelector('#cifra-fixture [data-testid="gastos-cifra"]').textContent};},{a,b});
    const old=String(a).split('').map(Number), goal=String(b).split('').map(Number);
    expect(r.inicio.map(x=>x.d)).toEqual(old);expect(r.fin.map(x=>x.d)).toEqual(goal);
    expect(r.label.replace(/\D/g,'')).toBe(String(b)+'00');
    if(old.length>goal.length){expect(r.inmed.length).toBe(old.length);expect(r.traza.some(t=>t.length===old.length&&t[0].op>0&&t[0].op<1)).toBe(true);}
    for(const frame of r.traza){for(let j=1;j<=Math.min(old.length,goal.length);j++){const v=frame.at(-j)?.d;expect(camino(old.at(-j),goal.at(-j))).toContain(v);}}
  }
});
test('interrupción y reducir movimiento',async({page})=>{
  await monta(page);const r=await page.evaluate(async()=>{pintaCifra(0);await trazaCifra(260);pintaCifra(4);await trazaCifra(65);const antes=fotoCifra()[0].d;pintaCifra(9);const traza=await trazaCifra(280);return {antes,ahora:traza.map(x=>x[0].d),fin:fotoCifra()[0].d};});
  expect(r.fin).toBe(9); const vis=limpio([r.antes,...r.ahora]);expect(vis.length).toBeLessThanOrEqual(7);expect(vis.slice(1).every((x,i)=>[1,9].includes((x-vis[i]+10)%10))).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>pintaCifra(0));expect((await page.evaluate(()=>fotoCifra()))[0].d).toBe(0);
  expect(await page.locator('#cifra-fixture .gx-dig-tira').evaluateAll(a=>a.reduce((n,e)=>n+e.getAnimations().filter(x=>x.playState==='running').length,0))).toBe(0);
});
// Marcas de color sin alterar geometría: la captura CDP lee el fotograma compuesto, no el transform de JS.
test('óptica real: un 0→9 y 9→0 no enseñan otros dígitos',async({page,context})=>{
  await monta(page);const colors=[[225,22,22],[22,200,40],[30,35,220],[220,180,25],[200,25,200],[25,195,210],[230,100,30],[100,230,30],[30,100,230],[180,80,170]];
  await page.addStyleTag({content:colors.map((c,i)=>`#cifra-fixture .gx-num-ent .gx-dig-tira span:nth-child(10n+${i+1}){background:rgb(${c.join(',')})}`).join('')});
  const cdp=await context.newCDPSession(page);let frames=[],active=false;
  cdp.on('Page.screencastFrame',async e=>{if(active)frames.push(e.data);await cdp.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});});
  await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
  try{for(const [a,b] of [[0,9],[9,0]]){
    await page.evaluate(a=>pintaCifra(a),a);await page.waitForTimeout(300);
    const dims=await page.locator('#cifra-fixture .gx-num-ent .gx-dig').first().evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.left+3,y:(r.top+r.bottom)/2,w:innerWidth,h:innerHeight};});
    frames=[];active=true;await page.evaluate(b=>pintaCifra(b),b);await page.waitForTimeout(300);active=false;
    const seen=[];for(const f of frames){const p=PNG.sync.read(Buffer.from(f,'base64')),x=Math.round(dims.x*p.width/dims.w),y=Math.round(dims.y*p.height/dims.h),idx=(y*p.width+x)*4;
      const rgb=[p.data[idx],p.data[idx+1],p.data[idx+2]],dist=colors.map(c=>c.reduce((d,v,k)=>d+(rgb[k]-v)**2,0));const best=Math.min(...dist);if(best<600)seen.push(dist.indexOf(best));}
    console.log('OPTICA',a,b,'frames',frames.length,'colores',limpio(seen));expect(seen.length).toBeGreaterThanOrEqual(3);expect(seen.at(-1)).toBe(b);expect(seen.every(x=>x===a||x===b)).toBe(true);
  }}finally{active=false;await cdp.send('Page.stopScreencast');await cdp.detach();}
});
// La flecha real: al quitar las casillas ya fundidas también se deslizan las restantes.
test('Suscripciones: al perder varias cifras el FLIP no pega un salto tardío',async({page})=>{
  await installFixtureClock(page);
  const day=(id,date,amount,merchant)=>({id,date:date+'T12:00:00Z',amount,merchant,category:'suscripciones',source:'ob',ent:'trade_republic'});
  await seedLoggedInDashboard(page,{settings:{lang:'es',autoPrices:false,expenseBanks:['trade_republic']},accounts:[{id:'tr',ent:'trade_republic',value:4000,role:'ambos',spendFrom:true}],fixed:[{id:'big',name:'Cuota anual sintética',amount:1234.56,freq:'mes',day:28,account:'trade_republic',category:'suscripciones'},{id:'small',name:'Spotify',amount:13.57,freq:'mes',day:12,account:'trade_republic',category:'suscripciones'}],expenses:[day('a1','2026-08-12',13.57,'Spotify'),day('a2','2026-09-12',13.57,'Spotify')]});
  if(process.env.MC_CIFRA_BASE) await page.route(/http:\/\/127\.0\.0\.1:\d+\/$/, r=>r.fulfill({contentType:'text/html',body:fs.readFileSync(process.env.MC_CIFRA_BASE)}));
  await page.goto('/');await expect(page.locator('.botnav')).toBeVisible();await page.waitForFunction(()=>!document.getElementById('mc-load'));await dismissNews(page);
  await page.locator('.botnav-tab[data-tour="gastos"]').click();await gastosSeccion(page,'subs');
  const cal=gastosRoot(page).getByTestId('sub-cal');await expect(cal.locator('[data-cal][data-listo="1"]').or(cal)).toBeVisible();
  await page.waitForTimeout(800);
  const button=cal.getByRole('button',{name:'Mes anterior'});
  const r=await button.evaluate(async btn=>{
    const num=btn.closest('.gx-root').querySelector('.gx-num');
    const last=()=>[...num.querySelectorAll('.gx-num-ent .gx-dig')].at(-1);
    const x=()=>({x:last()?.getBoundingClientRect().left,n:num.querySelectorAll('.gx-num-ent .gx-dig').length,txt:num.querySelector('[data-testid="gastos-cifra"]').textContent});
    const target=last(), before=x(), orig=Element.prototype.animate;
    const frames=[],flips=[];
    // Congelar cada FLIP real al crearla, incluida la retirada diferida de las casillas.
    // La carga de CI no decide cuantos fotogramas conseguimos leer.
    Element.prototype.animate=function(keyframes,opts){
      const a=orig.call(this,keyframes,opts);
      if(this===target && Array.isArray(keyframes) && String(keyframes[0]?.transform).startsWith('translateX(')){
        a.pause(); const tramo=[];
        for(const t of [0,25,50,75,100,125,150,175,200]){a.currentTime=t;tramo.push(x());}
        flips.push(tramo);frames.push(...tramo);a.finish();
      }
      return a;
    };
    try{btn.click();await new Promise(resolve=>setTimeout(resolve,850));}
    finally{Element.prototype.animate=orig;}
    return {before,frames,after:x(),flips:flips.length,sameTarget:target===last()};
  });
  console.log('FLIP fijo',r.before,r.after,r.frames.map(x=>Math.round(x.x)));
  expect(r.before.n).toBeGreaterThan(r.after.n);const delta=r.before.x-r.after.x;expect(delta).toBeGreaterThan(20);
  expect(r.flips).toBeGreaterThanOrEqual(2);expect(r.sameTarget).toBe(true);
  const pos=[r.before.x,...r.frames.map(f=>f.x),r.after.x];
  expect(Math.abs(pos[1]-r.before.x)).toBeLessThan(3);
  expect(Math.abs(pos.at(-2)-r.after.x)).toBeLessThan(3);
  expect(pos.filter(x=>x<r.before.x-3&&x>r.after.x+3).length).toBeGreaterThan(2);
  expect(pos.every((x,i)=>i===0||x<=pos[i-1]+1)).toBe(true);
  expect(Math.max(...pos.slice(1).map((x,i)=>Math.abs(x-pos[i])))).toBeLessThan(delta*.8);
});
