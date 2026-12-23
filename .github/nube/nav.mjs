// uso: node nav.mjs <base> <modo> <vueltas> <freno> <paralelo>
import {createRequire} from 'node:module';
const {chromium}=createRequire(process.cwd()+'/package.json')('@playwright/test');
const [,,base,modo='rapido',N='20',freno='1',par='1']=process.argv;
const UNO='22222222-2222-4222-8222-222222222222';
const seed=()=>({fx:1,budget:500,monthStartNet:3000,accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:1000,role:'diario',spendFrom:true}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[],budgetCycle:false},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:Date.now()-600000,lastBackup:Date.now(),trAnchor:new Date().toISOString().slice(0,7),reservaLog:[],_historyOwner:UNO});
const browser=await chromium.launch();let malas=0,hechas=0;const largos={};
async function una(i){
 const ctx=await browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true,locale:'es-ES',timezoneId:'Europe/Madrid',serviceWorkers:'block'});
 const log=[];const t0=Date.now(),L=x=>log.push((Date.now()-t0)+' '+x);
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base)return r.continue();
  if(u.hostname.endsWith('.supabase.co')&&u.pathname.endsWith('/app_state')){if(r.request().method()==='GET')return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{data:seed(),updated_at:'2026-12-03T09:00:00.000Z'}])});return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{updated_at:r.request().postDataJSON().updated_at}])});}
  if(u.hostname.endsWith('.supabase.co'))return r.fulfill({status:200,contentType:'application/json',body:'[]'});return r.abort();});
 await ctx.addInitScript(({local,owner})=>{
  const di=(...a)=>console.log('NAV '+a.join(' | '));
  for(const k of ['pushState','replaceState','back','go','forward']){const o=History.prototype[k];History.prototype[k]=function(...a){di(k,JSON.stringify(a[0]),'len '+history.length,'st '+JSON.stringify(history.state),(new Error().stack||'').split('\n').slice(2,6).map(x=>x.trim().slice(0,60)).join(' < '));return o.apply(this,a);};}
  addEventListener('popstate',e=>di('popstate','len '+history.length,JSON.stringify(e.state)),true);
  addEventListener('pagehide',()=>di('PAGEHIDE','len '+history.length,JSON.stringify(history.state)));
  if(window.navigation)navigation.addEventListener('navigate',e=>di('navigate',e.navigationType,e.destination.url,'mismo '+e.destination.sameDocument));
  let lib;Object.defineProperty(window,'supabase',{configurable:true,get:()=>lib,set:v=>{if(!v?.createClient){lib=v;return;}lib={...v,createClient:(url,key,o)=>{const c=v.createClient(url,key,{global:o&&o.global,auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});const s={access_token:'x',expires_at:4102444800,user:{id:owner}};c.auth.getSession=async()=>({data:{session:s},error:null});c.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});return c;}};}});
  if(!localStorage.getItem('__s')){localStorage.setItem('micartera_v3',JSON.stringify(local));localStorage.setItem('__s','1');}
  localStorage.setItem('_seenVersion','dev');['dash','metas','gastos','fijos','inv'].forEach(k=>localStorage.setItem('_coach_'+k,'1'));
  if(location.protocol!=='about:')di('DOC',location.href,'len '+history.length);
 },{local:seed(),owner:UNO});
 const page=await ctx.newPage();
 page.on('console',m=>{if(m.text().startsWith('NAV '))L(m.text().slice(4));});page.on('framenavigated',f=>{if(f===page.mainFrame())L('FRAMENAVIGATED '+f.url());});page.on('crash',()=>L('CRASH'));
 let docs=0;page.on('domcontentloaded',()=>docs++);
 try{
  await page.goto(base+'/');await page.locator('.botnav').waitFor({timeout:40000});await page.waitForFunction(()=>!document.getElementById('mc-load'),null,{timeout:40000});
  if(freno!=='1'){const c=await ctx.newCDPSession(page);await c.send('Emulation.setCPUThrottlingRate',{rate:+freno});}
  if(modo==='quieto')await page.waitForTimeout(4000);
  for(let k=0;k<(modo==='mismo'?15:3);k++){
   L('--- abre '+k);
   if(modo==='crudo'){   // todo dentro de la pagina: abrir, sumar y guardar con pausas al azar
    await page.evaluate(async k=>{const e=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s);q('.v4-budget').click();
     for(let j=0;j<200&&!q('.v4-budget-sheet');j++)await new Promise(r=>setTimeout(r,0));
     await e([0,0,5,30][Math.random()*4|0]);q('.v4-budget-sheet [aria-label="+"]').click();await e([0,0,16][Math.random()*3|0]);q('.v4-budget-sheet .v4-cta').click();if(Math.random()<.3)q('.v4-budget-sheet .v4-cta')?.click();await new Promise(r=>requestAnimationFrame(()=>r()));},k);
   }else{
    await page.locator('.v4-budget').first().click();const h=page.locator('.v4-budget-sheet');await h.waitFor();await h.getByRole('button',{name:'+',exact:true}).click();
    await page.evaluate(async()=>{document.querySelector('.v4-budget-sheet .v4-cta').click();await new Promise(r=>requestAnimationFrame(()=>r()));});
   }
   L('guardado '+k);await page.locator('.v4-budget-sheet').waitFor({state:'detached',timeout:30000});await page.waitForTimeout([0,50,400][k%3]);
  }
  await page.waitForTimeout(500);
  if(docs!==1||page.url()!==base+'/')throw new Error('docs '+docs+' url '+page.url());
  const l=await page.evaluate(()=>history.length);largos[l]=(largos[l]||0)+1;
  if(i===0)console.log(log.join('\n'));
 }catch(e){malas++;console.log('MALA '+i+' '+String(e.message).split('\n')[0]+'\n   '+log.slice(-30).join('\n   '));}
 hechas++;await ctx.close();
}
let i=0;await Promise.all(Array.from({length:+par},async()=>{while(i<+N)await una(i++);}));
console.log('FIN',modo,'freno',freno,'par',par,'hechas',hechas,'malas',malas,'len',JSON.stringify(largos));await browser.close();
