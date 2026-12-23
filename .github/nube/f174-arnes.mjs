// Bundles reales (330/336/338) + nube en memoria. Datos inventados.
import {createRequire} from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const {chromium}=createRequire(process.cwd()+'/x.js')('playwright');
export const DIR={};
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'};
export const OWNER='22222222-2222-4222-8222-222222222222';
export const cp=x=>JSON.parse(JSON.stringify(x));
let srv={}; export const forzados=new Set();
export async function sirve(v){ if(srv[v]) return srv[v]; const s=http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/')p='/index.html';const f=path.join(DIR[v],p);fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);return r.end();} if(String(v).startsWith('F:')&&/\.(html|js)$/.test(f)){ const t=b.toString('utf8'),u=t.replace(/function reconcileObDupes\((\w+)\)\{/,'function reconcileObDupes($1){ return window.__fuerza(_rodOrig($1)); } function _rodOrig($1){'); if(u!==t){ forzados.add(v); b=Buffer.from(u); } }r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(b);});});
 await new Promise(k=>s.listen(0,'127.0.0.1',k)); return srv[v]={url:'http://127.0.0.1:'+s.address().port,s}; }
export let nav; export async function abreNav(){ nav=await chromium.launch(); return nav;}
export async function cierra(){ for(const k in srv){srv[k].s.closeAllConnections();srv[k].s.close();} await Promise.race([nav.close(),new Promise(r=>setTimeout(r,3000))]); }
export const uid=n=>`550e8400-e29b-41d4-a716-4466554${String(n).padStart(5,'0')}`;
export function nube(data,rows){ const n={row:data?{user_id:OWNER,data:cp(data),updated_at:'2026-12-23T09:00:00.000Z'}:null,exp:rows||[],backups:{},hist:[],tablas:new Set()};
 n.desp=()=>((n.row&&n.row.data.reservaLog)||[]).filter(x=>Number.isFinite(x.despensa));
 return n; }
const log=l=>l.map(x=>x.amount+(x.cerrada?'C':'')+(x.q?'q'+JSON.stringify(x.q):'')+'#'+x.n+'v'+(x.v||1)).join(' ')||'-';
export {log};
export async function aparato(n,v,nombre,{local,movil=true,ajuste}={}){
 const {url}=await sirve(v); const errs=[];
 const ctx=await nav.newContext({viewport:movil?{width:393,height:851}:{width:1366,height:768},isMobile:movil,hasTouch:movil,timezoneId:'Europe/Madrid',locale:'es-ES',serviceWorkers:'block'});
 await ctx.route('**/*',async route=>{ const rq=route.request(),u=new URL(rq.url()); if(u.origin===url) return route.continue();
  if(!u.hostname.endsWith('.supabase.co')) return route.abort();
  const b2=q=>{try{return q.postDataJSON()}catch(e){return null}}; const J=(d,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(d)});
  if(u.pathname.endsWith('/bank-sync')){ n.lecturas=(n.lecturas||[]).concat(nombre); return J(b2(rq)?.dateFrom?{ok:true,links:[]}:{ok:true,links:cp(n.links||[])}); }
  if(u.pathname.startsWith('/functions/v1/')) return J({});
  if(u.pathname.startsWith('/rest/v1/rpc/')) return J({code:'PGRST202',message:'no'},404);
  if(!u.pathname.startsWith('/rest/v1/')) return J({});
  const tb=u.pathname.split('/').at(-1),m=rq.method(),b=rq.postData()?rq.postDataJSON():null,sel=u.searchParams.get('select')||'*',proj=r=>sel==='*'?cp(r):Object.fromEntries(sel.split(',').map(k=>[k,cp(r[k]??null)]));
  n.tablas.add(tb+' '+m);
  if(tb==='app_state'){
   if(m==='GET') return J(n.row?[proj(n.row)]:[]);
   if(m==='POST'){ if(n.row) return J({code:'23505',message:'uniq'},409); n.row=cp(b); n.hist.push([nombre,'POST',log(n.desp())]); return J([{updated_at:b.updated_at}]); }
   if(m==='PATCH'){ if(n.row&&u.searchParams.get('updated_at')==='eq.'+n.row.updated_at){ const a=log(n.desp()); n.antes=cp(n.row.data); n.row=Object.assign({},n.row,cp(b)); n.hist.push([nombre+'/'+v,a,'=>',log(n.desp())]); return J([{updated_at:b.updated_at}]); } return J([]); }
  }
  if(tb==='bank_links') return J((n.links||[]).map((l,i)=>proj({id:'l'+i,user_id:OWNER,aspsp_name:l.aspsp,status:'active',iban:l.iban,accounts:[{uid:'u'+i,iban:l.iban}],last_sync:null,updated_at:'2026-12-23T09:00:00Z'})));
  if(tb==='state_backups'){ if(m==='POST'){ const x=Array.isArray(b)?b[0]:b; n.backups[x.day]=n.backups[x.day]||[]; n.backups[x.day].push([nombre,log((x.data.reservaLog||[]).filter(y=>Number.isFinite(y.despensa)))]); return J([]);} return J([]); }
  if(tb==='expenses'){ if(m==='GET'){ let r=n.exp.slice().sort((a,c)=>a.id<c.id?1:-1); for(const [k,v] of u.searchParams) if(v.startsWith('eq.')) r=r.filter(e=>String(e[k])===v.slice(3)); const lt=u.searchParams.get('id'); if(lt&&lt.startsWith('lt.')) r=r.filter(x=>x.id<lt.slice(3)); return J(sel==='*'?r:r.map(proj)); }
   if(m==='POST'){ const l=Array.isArray(b)?b:[b]; const nu=[]; for(const x of l){ if(n.exp.some(y=>y.id===x.id||y.fecha===x.fecha&&y.importe===x.importe&&y.comercio===x.comercio)) continue; const f=Object.assign({user_id:OWNER,id:crypto.randomUUID()},x); n.exp.push(f); nu.push(f);} return J(nu); }
   if(m==='PATCH'){ if(/recibo|deuda/.test(JSON.stringify(b))) console.log('PATCHEXP',nombre,v,u.search.slice(0,260),JSON.stringify(b).slice(0,200),JSON.stringify(n.exp.filter(x=>'eq.'+x.id===u.searchParams.get('id')).map(x=>x.comercio))); const h=n.exp.filter(x=>[...u.searchParams].every(([k,v])=>!v.startsWith('eq.')||String(x[k])===v.slice(3))); h.forEach(x=>Object.assign(x,b)); return J(h.map(proj));} return J([]); }
  return J([]); });
 await ctx.addInitScript(({local,OWNER,ajuste})=>{ let lib,session={access_token:'synthetic-only',expires_at:4102444800,user:{id:OWNER}};
  Object.defineProperty(window,'supabase',{configurable:true,get:()=>lib,set:value=>{if(!value?.createClient){lib=value;return;}lib={...value,createClient:(u,k)=>{const c=value.createClient(u,k,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});c.auth.getSession=async()=>({data:{session},error:null});c.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});return c;}};}});
  if(local&&!localStorage.getItem('__s')){localStorage.setItem('micartera_v3',JSON.stringify(local));}
  localStorage.setItem('__s','1'); localStorage.setItem('_seenVersion','dev'); ['dash','metas','gastos','fijos','inv'].forEach(k=>localStorage.setItem('_coach_'+k,'1'));
  const to=window.setTimeout.bind(window); window.setTimeout=(f,d,...a)=>to(f,d===45000?1500:d,...a);
  // Solo en los bundles «F:»: este aparato aparta la salida de la pareja, como hacen de serie la 330 y la 336.
  window.__fuerza=o=>{ const s=o&&o.state; if(!s||!s.expenses) return o; window.__nF=(window.__nF||0)+1; return Object.assign({},o,{state:Object.assign({},s,{expenses:s.expenses.map(e=>e.merchant==='Movimiento'&&e.category==='otros'?Object.assign({},e,{category:'inversion'}):e)})}); };
  let vis='visible';Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>vis});Object.defineProperty(document,'hidden',{configurable:true,get:()=>vis!=='visible'});window.__ponVis=v=>{vis=v;document.dispatchEvent(new Event('visibilitychange'));};
 },{local:local||null,OWNER,ajuste});
 const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
 await p.goto(url+'/'); 
 await p.waitForFunction(()=>!document.getElementById('mc-load')&&document.querySelector('.botnav'),null,{timeout:25000}).catch(async()=>{errs.push('sin botnav: '+(await p.evaluate(()=>document.body.innerText.slice(0,200))));});
 return {p,ctx,v,nombre,errs,
  mira:()=>p.evaluate(async()=>{ const s=mcLoadRaw(mcStateKey()); if(!window.mcDespensa) await trozoCarga('despensa.js','mcDespensa').catch(()=>{}); const r=planReparto(s,{}),o=despensaOferta(s,Date.now()); const L=(s.reservaLog||[]).filter(esDespensa);
   const card=document.querySelector('.page-live .v4-card.desp');
   return {log:L.map(x=>x.amount+(x.cerrada?'C':'')+'#'+x.n+'v'+(x.v||1)).join(' ')||'-',ini:new Date(r.periodo.startMs+36e5).toISOString().slice(0,10),ciclo:r.periodo.cycle,entra:r.entra/100,rec:r.rec/100,deu:r.deu/100,met:r.met/100,aho:r.aho/100,contra:r.contra/100,libre:r.libre==null?null:r.libre/100,lim:r.presupuestoRaw/100,desp:r.despensa/100,oferta:o?o.c/100:null,franja:!!document.querySelector('.page-live [data-testid=despensa-franja]'),linea:!!document.querySelector('.page-live [data-testid=inicio-despensa]'),card:card?card.innerText.replace(/\s+/g,' ').slice(0,110):null,nExp:s.expenses.length}; }),
  estado:()=>p.evaluate(()=>mcLoadRaw(mcStateKey())),
  vis:v=>p.evaluate(v=>window.__ponVis(v),v), cierra:()=>ctx.close(),
  conecta:async()=>{ await p.evaluate(u=>localStorage.setItem('mc_bk_pend',JSON.stringify({u,t:Date.now()})),OWNER); await p.goto(url+'/?bank=ok'); await p.waitForFunction(()=>!document.getElementById('mc-load')&&document.querySelector('.botnav'),null,{timeout:25000}); }};
}
export const espera=ms=>new Promise(r=>setTimeout(r,ms));
export function base(over={}){ const now=Date.now(); return Object.assign({fx:1,budget:1000,monthStartNet:3000,accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:2000,role:'ambos',spendFrom:true}],
 investments:[],assets:[],debts:[],fixed:[{id:'r1',name:'Alquiler sintetico',amount:600,bankAmount:600,day:6,freq:'mes',account:'sabadell'}],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],bankTx:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],deleted:[],reciboNo:[],
 settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[],expenseBanks:['sabadell'],budgetCycle:true},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:now-600000,lastBackup:now,trAnchor:'2026-12',reservaLog:[],_historyOwner:OWNER},over); }
export const gasto=(n,dia,amount,merchant,category,x={})=>Object.assign({id:uid(n),date:'2026-'+(x.mes||'12')+'-'+String(dia).padStart(2,'0')+'T10:00:00.000Z',amount,merchant,category,ent:'sabadell',source:'manual'},x);
// Fila de la tabla `expenses` tal como la sube la app.
export const fila=e=>({user_id:OWNER,id:e.id,fecha:e.date,importe:e.amount,comercio:e.merchant,cat:e.category,source:e.source==='ob'?'ob:'+e.ent:'manual:'+e.ent,no_card:!!e.noCard,nota:e.note||null,nota_edit:false});

export const tx=(id,f,amount,merchant,x={})=>Object.assign({date:f,bookingDate:f,amount:Math.abs(amount),currency:'EUR',dir:amount<0?'in':'out',desc:merchant,name:merchant,merchant,ref:id,id,status:'BOOK'},x);
export const banco=(aspsp,iban,saldo,txs)=>({aspsp,iban,ok:true,accountPhases:1,balanceAt:new Date().toISOString(),syncFrom:'2026-09-25',ack:'a-'+aspsp,balances:[{type:'ITAV',amount:saldo,currency:'EUR'}],count:txs.length,transactions:txs,accounts:[{uid:'u-'+aspsp,iban,ok:true,balanceOk:true,balanceAt:new Date().toISOString(),balances:[{type:'ITAV',amount:saldo,currency:'EUR'}],count:txs.length,transactions:txs}]});
