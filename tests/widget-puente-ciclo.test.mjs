#!/usr/bin/env node
/* EL WIDGET SE QUEDÓ EN «ABRE LA APP PARA ACTUALIZAR» CON MI CICLO (rechazo de la beta 115 + APK 53,
   feedback 2026-10-11). Todos los tests anteriores llamaban a `saveApp` con un `long` ya hecho;
   ninguno pasaba el TEXTO JSON que llega del puente por `MiCarteraPlugin.updateWidget`, y ahí
   estaba el fallo: un timestamp en milisegundos llega como `Long` y `PluginCall.getDouble` de
   Capacitor solo admite Double, Float o Integer. Devolvía null y el nativo guardaba el día 1 del
   mes en vez del inicio real del ciclo.

   Aquí viaja el contrato entero, con el Java de producción de TRES APK a la vez:
     payload que construye la web (código real de 11-app-main.js) → texto JSON → lectura con los
     getters REALES de Capacitor (node_modules) → `updateWidget` → `MiCarteraWidget` → lo pintado.
   APK 52 = 87494f8d · APK 53 = 04ac10e2 · APK 54 = el árbol de trabajo.
   Solo preferencias, RemoteViews y org.json son dobles. El doble de org.json tipa los números con
   la regla de `JSONTokener.readLiteral` de Android: entero que cabe en int → Integer, entero mayor
   → Long, con punto → Double. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {transformSync} from 'esbuild';
import {loadPureLogicFromFile} from '../scripts/load-pure-logic.mjs';
const root=path.resolve(import.meta.dirname,'..');
const nativeDir='android/app/src/main/java/com/micartera/app/';
// La 73 es la de la 4.26.314: la última que perdía la cifra al pagar (#1106).
const REFS={52:'87494f8d',53:'04ac10e2',54:null,73:'f874a48fc'};
const show=(ref,file)=>{
  if(!ref) return fs.readFileSync(path.join(root,file),'utf8');
  const r=spawnSync('git',['show',ref+':'+file],{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024});
  assert.equal(r.status,0,'git show '+ref+':'+file+' → '+r.stderr); return r.stdout;
};

// ── WEB: el constructor real del payload, el de hoy y el de la web 115 que él rechazó ──────────
const photoOf=src=>{
  const a=src.indexOf('    const data={'), end='if(widgetAfford!=null) data.afford=widgetAfford;';
  const b=src.indexOf(end,a); assert.ok(a>0&&b>a,'no encuentro el constructor del payload del widget');
  return new Function('budW','state','wC','wV2','CURLANG','wScope','widgetCoveredEvents','Date','wRead',
    'widgetCash','trAccW','entOf','widgetBudgetLeft','widgetSafeLiq',src.slice(a,b+end.length)+'\nreturn data;');
};
const mainNow=show(null,'src/modules/11-app-main.js');
const WEB={w111:photoOf(show("4935a3051d54a726670aa0ec4eea00d5486fd1bb","src/modules/11-app-main.js")),nueva:photoOf(mainNow),w115:photoOf(show(REFS[53],'src/modules/11-app-main.js'))};
const cli=loadPureLogicFromFile(), nowMs=Date.now(), RealDate=cli.Date;
cli.Date=class extends RealDate {static now(){return nowMs;}};
const iso=ms=>new Date(ms).toISOString();
const PAGOS=[{n:1,importe:5},{n:2,importe:7},{n:3,importe:3}];
// El cobro no puede caer en día 1: con el ciclo empezando el día 1 el fallo no se ve.
const mes=cli.inicioDeMesMs(nowMs);
const estado=(dias,hasta,cycle)=>({budget:500,accounts:[{ent:'trade_republic',role:'diario'}],reservaLog:[],deleted:[],
  settings:{expenseBanks:['trade_republic'],budgetCycle:cycle,gTotalMode:'net'},expenses:[
    {date:iso(nowMs-(dias+3)*86400000),amount:300,category:'super',source:'macrodroid'},
    {date:iso(nowMs-dias*86400000),amount:-1800,category:'ingreso',source:'ob:trade_republic',merchant:'NOMINA EMPRESA'},
    {date:iso(nowMs-2*86400000),amount:120,category:'bares',source:'macrodroid'}]
    .concat(PAGOS.slice(0,hasta).map(p=>({date:iso(nowMs-1000*(10-p.n)),amount:p.importe,category:'super',source:'macrodroid'})))});
const dias=[5,6,7,8].find(d=>cli.budgetPaydayOf(estado(d,0,true),nowMs).start.getTime()!==mes);
const ciclo=cli.budgetPaydayOf(estado(dias,0,true),nowMs).start.getTime();
assert.ok(Number.isInteger(ciclo)&&ciclo!==mes&&ciclo<nowMs,'el ciclo de la prueba no empieza el día 1');
const filas=hasta=>PAGOS.slice(0,hasta).map(p=>({id:'fila-'+p.n,fecha:iso(nowMs-1000*(10-p.n)),ingest_event_id:'evento-'+p.n,source:'macrodroid'}));
const MARCA={current:{readGeneration:'@GEN@',nativeCut:'@CUT@'}};
// `wV2` es lo que deja la negociación: la web 115 solo sabía «sí»; la nueva guarda qué APK es.
const foto=(web,wV2,hasta,marca,cycle=true)=>{
  const st=estado(dias,hasta,cycle), bud=cli.dashboardBudgetStats(st);
  const ancla=cycle?cli.keyOfExpense(cli.budgetPaydayOf(st,nowMs).inc):'';
  const pagado=PAGOS.slice(0,hasta).reduce((a,p)=>a+p.importe,0);
  const data=WEB[web](bud,st,{current:filas(hasta)},wV2,'es',cli.widgetScopeOf(st,bud,ancla,'trade_republic'),
    cli.widgetCoveredEvents,cli.Date,marca?MARCA:{current:null},800-pagado,{ent:'trade_republic'},()=>({label:'Cuenta'}),
    Math.round(Math.max(0,bud.remaining)*100)/100,800-pagado);
  return {data,bud};
};
const base=foto('nueva',54,0,false);
const alcance=base.data.scope, neto=h=>foto('nueva',54,h,false).data.spent;
assert.equal(base.bud.periodStart,ciclo); assert.equal(base.data.periodKind,'ciclo'); assert.equal(neto(0),120);
assert.equal(JSON.parse(alcance)[1],ciclo,'el alcance lleva el inicio real del ciclo');

// Lo que deja `wV2` la negociación real con cada APK (efecto extraído de 11-app-main.js).
const negA=mainNow.indexOf('    if(!nat || !nat.widgetContract){ setWV2(false); return; }');
const negB=mainNow.indexOf('    return function(){ vivo=false; clearTimeout(tm); };',negA);
assert.ok(negA>0&&negB>negA,'no encuentro la negociación del contrato del widget');
const negociar=new Function('nat','setWV2','setTimeout','clearTimeout',mainNow.slice(negA,negB));
const negociado=async nat=>{ let v; negociar(nat,x=>{v=x;},()=>0,()=>{}); await new Promise(r=>setImmediate(r)); await new Promise(r=>setImmediate(r)); return v; };
const apk=(code,v=2)=>({widgetContract:async()=>({v}),widgetWaiting:async()=>{},appInfo:async()=>({versionName:'x',versionCode:code})});
const W={};
for(const code of [52,53,54]) W[code]=await negociado(apk(code));

// ── SERVIDOR: lo que devuelve `ingest` por un pago con la app cerrada ─────────────────────────
// `legacy` es el activo (mes natural, sin `widget`); `v2` el que ya calcula la ventana de Inicio.
const respuesta=(p,v2)=>{
  const month={periodStart:mes,readAt:nowMs,eventKey:'evento-'+p.n,expenseKey:'clave-'+p.n,spent:420+p.importe,budget:500,
    budgetLeft:80-p.importe,shownDelta:p.importe,againstDelta:p.importe,counts:1,cashCounts:1};
  const r={ok:true,tipo:'gasto',importe:p.importe,fecha:iso(nowMs-1000*(10-p.n)),cat:'super',comercio:'Compra sintética',ack:'fila-'+p.n,month};
  if(v2) r.widget=Object.assign({},month,{contract:2,periodKind:'ciclo',scope:alcance,periodStart:ciclo,spent:neto(p.n),budgetLeft:500-neto(p.n)});
  return JSON.stringify(r);
};
const datos={ciclo,mes,alcance,neto:[0,1,2,3].map(neto),fotos:{},pagos:{}};
// Así sale del WebView: `JSON.stringify` del mensaje entero, con el payload en `options`.
const puente=data=>JSON.stringify({type:'message',callbackId:'1',pluginId:'MiCartera',methodName:'updateWidget',options:data});
for(const [web,codes] of [['w111',{52:true,53:true,54:true}],['w115',{52:true,53:true,54:true}],['nueva',W]]) for(const code of [52,53,54]) for(const h of [0,1,2,3])
  for(const marca of [false,true]) datos.fotos[[web,code,h,marca?'marca':'sin'].join('/')]=puente(foto(web,codes[code],h,marca).data);
datos.fotos['nueva/54/mes']=puente(foto('nueva',W[54],0,true,false).data);
/* SU MES DEL 26/10 CON LA APK 62 (beta 4.26.185): Inicio decía «63,53 € de 1.500 €» y el widget
   seguía en «1.922 € · 422 € de más» aunque abriera la app desde el icono. La foto de la regla
   nueva llevaba un alcance de 9 elementos (las listas de nómina al final) y la APK 62 exige 8 en
   una lectura nueva: la descartaba en mudo. Sólo entraba por el camino sin marca de lectura.
   Aquí viaja su mes tal cual: gastos 1.922,19, ingresos 485,72 sin nómina, límite 1.500. */
const suMes={budget:1500,accounts:[{ent:'trade_republic',role:'diario'}],reservaLog:[],deleted:[],
  settings:{expenseBanks:['trade_republic'],budgetCycle:false,gTotalMode:'split'},expenses:[
    {date:iso(mes+1000),amount:1922.19,category:'super',source:'macrodroid'},
    {date:iso(mes+2000),amount:-285.72,category:'ingreso',source:'ob:trade_republic',merchant:'DEVOLUCION SEGURO'},
    {date:iso(mes+3000),amount:-200,category:'bizum',source:'ob:trade_republic',merchant:'Bizum cena'}]};
{
  const bud=cli.dashboardBudgetStats(suMes);
  assert.equal(bud.cycle,false); assert.equal(bud.against,1436.47,'su mes compara 1.436,47 con el límite');
  const scope=cli.widgetScopeOf(suMes,bud,'','trade_republic');
  assert.equal(JSON.parse(scope).length,8,'el alcance que viaja a la APK 62 tiene los 8 elementos que ella exige');
  const data=WEB.nueva(bud,suMes,{current:[]},W[54],'es',scope,cli.widgetCoveredEvents,cli.Date,MARCA,5932,{ent:'trade_republic'},
    ()=>({label:'Trade Republic'}),Math.round(Math.max(0,bud.remaining)*100)/100,5932);
  assert.equal(data.spent,1436.47); assert.equal(data.budgetLeft,63.53);
  datos.fotos['suMes/nueva']=puente(data);
  // La foto que tenía el widget: la de la regla vieja (bruto 1.922,19), con el alcance de la 183.
  const vieja=Object.assign({},data,{spent:1922.19,budgetLeft:0,afford:0,
    scope:JSON.stringify([2,bud.periodStart,'mes','gasto','',1500,['trade_republic'],'trade_republic'])});
  delete vieja.readGeneration; delete vieja.nativeCut;
  datos.fotos['suMes/vieja']=puente(vieja);
  // La foto que mandaba la 4.26.185: la misma cifra, con las listas de noveno elemento.
  const p=JSON.parse(scope);
  datos.fotos['suMes/185']=puente(Object.assign({},data,{scope:JSON.stringify([...p.slice(0,4),'',...p.slice(5),p[4]])}));
  // Un café de 2 € con la app cerrada: ingest devuelve el mismo alcance y la cifra de Inicio.
  const cafe={periodStart:bud.periodStart,readAt:nowMs,eventKey:'evento-cafe',expenseKey:'clave-cafe',spent:1438.47,budget:1500,
    budgetLeft:61.53,shownDelta:2,againstDelta:2,counts:1,cashCounts:1};
  datos.pagos['suMes/cafe']=JSON.stringify({ok:true,tipo:'gasto',importe:2,fecha:iso(nowMs-1000),cat:'super',comercio:'Café sintético',ack:'fila-cafe',
    month:Object.assign({},cafe,{spent:1924.19,budgetLeft:0}),widget:Object.assign({},cafe,{contract:2,periodKind:'mes',scope,gastado:1638.47,gastadoDelta:2,entrado:200,entradoDelta:0})});
}
/* ALTERNAR MI CICLO ↔ MES (reporte del dueño con la APK 62, 26/10/2026): «cuando cambio de Mi
   ciclo a mes y al revés, el widget no se cambia solo; si cambio la tarjeta, al momento». Su mes
   con la nómina del 30 del mes anterior y una compra después: el ciclo compara 100 € más. */
const conCiclo=cycle=>Object.assign({},suMes,{settings:Object.assign({},suMes.settings,{budgetCycle:cycle}),expenses:suMes.expenses.concat([
  {date:iso(mes-5*86400000),amount:-3333,category:'ingreso',source:'ob:trade_republic',merchant:'NOMINA EMPRESA SINTETICA'},
  {date:iso(mes-2*86400000),amount:100,category:'super',source:'macrodroid'}])});
// Con y sin un café pagado con la app cerrada (ya en el registro del nativo y en la lectura de la app).
const cafeFila={id:'fila-cafe',fecha:iso(nowMs-1000),ingest_event_id:'evento-cafe',source:'macrodroid'};
for(const cafe of [false,true]) for(const cycle of [false,true]){
  const st=conCiclo(cycle);
  if(cafe) st.expenses=st.expenses.concat([{id:'fila-cafe',date:cafeFila.fecha,amount:2,category:'super',source:'macrodroid'}]);
  const bud=cli.dashboardBudgetStats(st);
  assert.equal(bud.cycle,cycle,'el estado de prueba ancla Mi ciclo');
  const anchor=cycle?cli.keyOfExpense(cli.budgetPaydayOf(st,nowMs).inc):'';
  const scope=cli.widgetScopeOf(st,bud,anchor,'trade_republic');
  const data=WEB.nueva(bud,st,{current:cafe?[cafeFila]:[]},W[54],'es',scope,cli.widgetCoveredEvents,cli.Date,MARCA,5932-(cafe?2:0),
    {ent:'trade_republic'},()=>({label:'Trade Republic'}),Math.round(Math.max(0,bud.remaining)*100)/100,5932-(cafe?2:0));
  // «Devolución seguro» baja lo gastado también en Mi ciclo, venga con la categoría que venga (4.26.312).
  assert.equal(data.spent,(cycle?1536.47:1436.47)+(cafe?2:0));
  datos.fotos['alternar'+(cafe?'Cafe':'')+'/'+(cycle?'ciclo':'mes')]=puente(data);
  // La web 4.26.185 mandaba el mes con las listas de noveno elemento (el ciclo no cambia).
  if(!cafe){ const q=JSON.parse(scope); datos.fotos['alternar185/'+(cycle?'ciclo':'mes')]=puente(cycle?data:Object.assign({},data,{scope:JSON.stringify([...q.slice(0,4),'',...q.slice(5),q[4]])})); }
  if(!cafe&&!cycle){
    const w={periodStart:bud.periodStart,readAt:nowMs,eventKey:'evento-cafe',expenseKey:'clave-cafe',spent:1438.47,budget:1500,
      budgetLeft:61.53,shownDelta:2,againstDelta:2,counts:1,cashCounts:1};
    datos.pagos['alternar/cafe']=JSON.stringify({ok:true,tipo:'gasto',importe:2,fecha:cafeFila.fecha,cat:'super',comercio:'Café sintético',ack:'fila-cafe',
      month:Object.assign({},w,{spent:1924.19,budgetLeft:0}),widget:Object.assign({},w,{contract:2,periodKind:'mes',scope,gastado:1638.47,gastadoDelta:2,entrado:200,entradoDelta:0})});
  }
}
/* LO GASTADO Y LO QUE QUEDA (regla del dueño, 21/12/2026): compra 100, Bizum recibido 30 y
   devolución 20 con límite 800 → «80 €» y «te quedan 750 €». Las cifras no se escriben a mano en
   la foto ni en la respuesta: una sale de Inicio y la otra de la que calcula `ingest`.
   «pasado» separa las dos: lo gastado pasa del límite y lo que se compara con él, no. */
const cargaTs=(file,imports={})=>{
  const mod={exports:{}}, src=show(null,file).replace(/^import\s[\s\S]*?from\s+"[^"]+";\r?\n/gm,'');
  new Function('module','exports',...Object.keys(imports),transformSync(src,{loader:'ts',format:'cjs'}).code)(mod,mod.exports,...Object.values(imports));
  return mod.exports;
};
const servidor=cargaTs('supabase/functions/ingest/widget.ts',cargaTs('supabase/functions/_shared/presupuesto.ts'));
// Categoría e importe de cada pago; detrás, lo gastado y lo comparado con el límite tras él.
const RECORRIDOS={gastado:[['super',100,100,100],['bizum',-30,100,70],['super',-20,80,50]],
  pasado:[['super',900,900,900],['bizum',-30,900,870],['bizum',-120,900,750]]};
const enInicio=(filasNube,cycle,budget=800,banks=['trade_republic'])=>{
  const st={budget,accounts:['trade_republic','caixabank'].map(ent=>({ent,role:banks.includes(ent)?'diario':'recibos',spendFrom:ent==='trade_republic'})),reservaLog:[],deleted:[],
    settings:{expenseBanks:banks,widgetBank:'trade_republic',budgetCycle:cycle,gTotalMode:'net'},
    expenses:cli.mergeExpenses([],filasNube.map(cli.expenseFromRow)).list};
  const bud=cli.dashboardBudgetStats(st), ancla=cycle?cli.keyOfExpense(cli.budgetPaydayOf(st,nowMs).inc):'';
  const scope=cli.widgetScopeOf(st,bud,ancla,'trade_republic');
  st.widgetPeriod=cli.widgetPeriodOf(bud,ancla,scope);
  return {st,bud,scope};
};
// La web de la 4.26.398 no manda `gastado`: la foto «/web398» va tal cual sale de ella y la otra lleva
// además los dos campos nuevos, de la misma cuenta que pinta Inicio. La APK tiene que valer con las dos.
const fotoDeInicio=({st,bud,scope},cubiertas,saldo)=>Object.assign({gastado:bud.gastado,entrado:bud.otrosIngresos},WEB.nueva(bud,st,{current:cubiertas},W[54],'es',scope,
  cli.widgetCoveredEvents,cli.Date,MARCA,saldo,{ent:'trade_republic'},()=>({label:'Cuenta'}),Math.round(Math.max(0,bud.remaining)*100)/100,saldo));
const ponFoto=(clave,data)=>{ const {gastado,entrado,...web398}=data; datos.fotos[clave]=puente(data); datos.fotos[clave+'/web398']=puente(web398); };
for(const [caso,pasos] of Object.entries(RECORRIDOS)) for(const cycle of [false,true]){
  const clave=caso+'/'+(cycle?'ciclo':'mes')+'/', tras=n=>n?pasos[n-1].slice(2):[0,0];
  const lineas=[{id:'nomina',fecha:iso(nowMs-dias*86400000),importe:-1800,cat:'ingreso',source:'ob:trade_republic',comercio:'NOMINA EMPRESA'}]
    .concat(pasos.map(([cat,importe],i)=>({id:caso+'-'+(i+1),fecha:iso(nowMs-1000*(10-i)),importe,cat,source:'macrodroid',
      comercio:'Movimiento sintético '+(i+1),ingest_event_id:'evento-'+caso+'-'+(i+1)})));
  const enApp=hasta=>enInicio(lineas.slice(0,hasta+1),cycle);
  for(const n of [0,1,2,3]){
    const saldo=2000-pasos.slice(0,n).reduce((a,p)=>a+p[1],0), [gastado,contra]=tras(n), data=fotoDeInicio(enApp(n),lineas.slice(0,n+1),saldo);
    assert.deepEqual([data.gastado,data.spent,data.budgetLeft],[gastado,contra,Math.max(0,800-contra)],clave+n+': la foto lleva las cifras de Inicio');
    ponFoto(clave+n,data);
    if(!n) continue;
    // Con la app cerrada la nube conserva el estado de la primera foto y ya tiene la fila del pago.
    const fila=lineas[n], w=servidor.widgetSnapshot(enApp(0).st,lineas.slice(0,n+1),nowMs,{id:fila.id,event:fila.ingest_event_id,key:'clave-'+fila.id});
    assert.ok(w,clave+n+': ingest calcula la foto del pago');
    assert.deepEqual([w.gastado,w.spent,w.budgetLeft],[gastado,contra,Math.max(0,800-contra)],clave+n+': ingest dice lo mismo que Inicio');
    assert.deepEqual([w.gastadoDelta,w.shownDelta,w.againstDelta],[gastado-tras(n-1)[0],contra-tras(n-1)[1],contra-tras(n-1)[1]],clave+n+': la parte de este pago');
    datos.pagos[clave+n]=JSON.stringify({ok:true,tipo:fila.importe<0?'ingreso':'gasto',importe:fila.importe,fecha:fila.fecha,cat:fila.cat,
      comercio:fila.comercio,ack:fila.id,month:{periodStart:mes,readAt:nowMs,spent:1,budget:800,budgetLeft:799},widget:w});
  }
}
/* AL PAGAR, EL WIDGET SE QUEDABA EN «—» TENIENDO UNA CIFRA BUENA (#1106, 22/12/2026). El móvil cambia
   el límite y la nube no lo sabe todavía: si las dos partían de la misma cifra, el pago se suma y sale la
   de Inicio EN EL MÓVIL, con su límite de 800. Sin foto, con otros bancos o sin cuadrar, «—»: sumar a
   ciegas pintó 24 cifras falsas de 90 (29/12/2026). */
const SIN_SUBIR={igual:{},limite:{limite:600},banco:{movil:['caixabank','trade_republic']},
  ajeno:{movil:['caixabank'],nube:['caixabank','trade_republic'],base:'ob:caixabank'}};
const fila=(id,hace,importe,cat,source,evento)=>({id,fecha:iso(nowMs-hace),importe,cat,source,comercio:'Movimiento sintético '+id,ingest_event_id:evento});
const pagos=[fila('pago-1',5000,50,'super','macrodroid','tr:trade_republic:v1_uno'),fila('pago-2',4000,10,'bares','macrodroid','wallet:trade_republic:v1_dos')];
// Sin foto, `ingest` dice por qué en `widgetMotivo`; con ella el campo no viaja, y un servidor anterior no lo manda.
const respuestaDe=limite=>(p,evento,widget,readAt,widgetMotivo)=>JSON.stringify({ok:true,tipo:p.importe<0?'ingreso':'gasto',importe:p.importe,fecha:p.fecha,cat:p.cat,comercio:p.comercio,ack:p.id,
  month:{periodStart:mes,readAt,eventKey:evento,expenseKey:'clave-'+p.id,spent:1,budget:limite,budgetLeft:limite-1,shownDelta:1,againstDelta:1,counts:1,cashCounts:1},widget,widgetMotivo});
for(const [caso,{limite=800,movil,nube,base='macrodroid'}] of Object.entries(SIN_SUBIR)) for(const cycle of [false,true]){
  const clave='vacio/'+caso+'/'+(cycle?'ciclo':'mes')+'/';
  const previas=[fila('nomina',dias*86400000,-1800,'ingreso','ob:trade_republic'),fila('compra',9000,100,'super',base),fila('bizum',8000,-30,'bizum',base)];
  const contesta=respuestaDe(limite);
  for(const n of [0,1,2]){
    const enMovil=previas.concat(pagos.slice(0,n)), data=fotoDeInicio(enInicio(enMovil,cycle,800,movil),enMovil,2000-(n>0?50:0)-(n>1?10:0));
    const m=caso==='ajeno'?0:n; // Trade Republic no es allí un banco de diario
    assert.deepEqual([data.gastado,data.spent,data.budgetLeft],[[100,70,730],[150,120,680],[160,130,670]][m],clave+n+': la cifra de Inicio en el móvil');
    ponFoto(clave+n,data);
    // La misma foto como la manda una web que no ha reconocido la APK: sin contrato.
    ponFoto(clave+n+'/legado',Object.assign({},data,{contract:undefined}));
    if(!n) continue;
    const p=pagos[n-1], enNube=enInicio(previas,cycle,limite,nube), readAt=nowMs-10+n;
    const w=servidor.widgetSnapshot(enNube.st,enMovil,readAt,{id:p.id,event:p.ingest_event_id,key:'clave-'+p.id});
    assert.ok(w,clave+n+': la nube contesta con su propio alcance');
    const difieren=JSON.parse(w.scope).map((x,i)=>JSON.stringify(x)===JSON.stringify(JSON.parse(data.scope)[i])?-1:i).filter(i=>i>=0);
    // La nómina es de hace unos días: a principios de mes cae en el anterior y no cambia el hueco de los ingresos (1/1/2027).
    assert.deepEqual(difieren,{igual:[],limite:[5],banco:[6],ajeno:cycle||nowMs-dias*86400000<mes?[6]:[4,6]}[caso],clave+n+': el hueco del alcance que cambia');
    datos.pagos[clave+n]=contesta(p,p.ingest_event_id,w,readAt);
    datos.pagos[clave+n+'/nula']=contesta(p,p.ingest_event_id,null,readAt);
    datos.pagos[clave+n+'/vieja']=contesta(p,p.ingest_event_id,undefined,readAt); // servidor sin `widget`
    datos.pagos[clave+n+'/desconocido']=contesta(p,'wallet:unknown:v1_'+n,null,readAt);
  }
  const nomina=fila('nomina-nueva',3000,-2000,'ingreso','macrodroid','tr:trade_republic:v1_nomina');
  datos.pagos[clave+'nomina/nula']=contesta(nomina,nomina.ingest_event_id,null,nowMs-5);
  const antiguo=fila('antiguo',46*86400000,50,'super','macrodroid','tr:trade_republic:v1_antiguo');
  datos.pagos[clave+'antiguo/nula']=contesta(antiguo,antiguo.ingest_event_id,null,nowMs-5);
}
/* PERO SI PARA LA NUBE YA HA EMPEZADO OTRO CICLO, NO (#1106, 22/12/2026): la nómina nueva entró por el
   banco y la foto del móvil es del ciclo anterior. Sumarle el pago daba 150 €, y Inicio dice 50 al abrir.
   El motivo sale del `widgetSnapshot` real: si allí cambia de nombre, el móvil deja de entenderlo y cae. */
for(const cycle of [false,true]){
  const clave='vacio/nomina/'+(cycle?'ciclo':'mes')+'/', dia=86400000, antes=cycle?3*dia:0;
  const previas=[fila('nomina',30*dia,-1800,'ingreso','ob:trade_republic'),fila('compra',antes+9000,100,'super','macrodroid'),fila('bizum',antes+8000,-30,'bizum','macrodroid')];
  const enNube=previas.concat(fila('nomina-nueva',(cycle?dia:0)+6000,-2000,'ingreso','ob:trade_republic'));
  for(const n of [0,1,2]){
    const enMovil=(n?enNube:previas).concat(pagos.slice(0,n)), data=fotoDeInicio(enInicio(enMovil,cycle),enMovil,2000-(n>0?50:0)-(n>1?10:0));
    assert.deepEqual([data.gastado,data.spent,data.budgetLeft],[[100,70,730],cycle?[50,50,750]:[150,120,680],cycle?[60,60,740]:[160,130,670]][n],clave+n+': la cifra de Inicio al abrir la app');
    ponFoto(clave+n,data);
    if(!n) continue;
    const p=pagos[n-1], diag={}, w=servidor.widgetSnapshot(enInicio(previas,cycle).st,enNube.concat(pagos.slice(0,n)),nowMs-10+n,{id:p.id,event:p.ingest_event_id,key:'clave-'+p.id},undefined,diag);
    assert.deepEqual([!!w,diag.motivo],cycle?[false,'ancla-posterior']:[true,'ok'],clave+n+': solo en Mi ciclo la nómina deja a la nube sin foto');
    datos.pagos[clave+n]=respuestaDe(800)(p,p.ingest_event_id,w,nowMs-10+n,w?undefined:diag.motivo);
  }
}
/* LA NUBE SABE ALGO QUE EL MÓVIL NO HA VISTO, con el límite sin subir (29/12/2026): una compra del banco,
   o una compra y un Bizum que se compensan y solo mueven lo gastado. */
const SIN_VER={compra:[['super',80]],compensado:[['super',30],['bizum',-30]]};
for(const [caso,extra] of Object.entries(SIN_VER)) for(const cycle of [false,true]){
  const clave='vacio/'+caso+'/'+(cycle?'ciclo':'mes')+'/', p=pagos[0];
  const previas=[fila('nomina',dias*86400000,-1800,'ingreso','ob:trade_republic'),fila('compra',9000,100,'super','macrodroid'),fila('bizum',8000,-30,'bizum','macrodroid')];
  const enNube=previas.concat(extra.map(([cat,importe],i)=>fila('banco-'+i,7000-i,importe,cat,'ob:trade_republic')),p);
  ponFoto(clave+0,fotoDeInicio(enInicio(previas,cycle),previas,2000));
  const w=servidor.widgetSnapshot(enInicio(previas,cycle,600).st,enNube,nowMs-9,{id:p.id,event:p.ingest_event_id,key:'clave-'+p.id});
  assert.deepEqual([w.gastado,w.spent,w.gastado-w.gastadoDelta,w.spent-w.shownDelta],caso==='compra'?[230,200,180,150]:[180,120,130,70],clave+': la nube lleva algo más');
  datos.pagos[clave+1]=respuestaDe(600)(p,p.ingest_event_id,w,nowMs-9);
}
for(const p of PAGOS) for(const v2 of [false,true]) datos.pagos[(v2?'v2':'legacy')+'/'+p.n]=respuesta(p,v2);
cli.Date=RealDate;

/* MUTANTES de lo gastado: el Java del árbol con un solo texto cambiado, cada uno en su paquete. El
   mismo recorrido tiene que caer, y en la regla de ese texto: si cae en otra, a la suya no la vigila nadie. */
const QUEDAN='WidgetPeriod.clientV2(contract) ? budget - spent : p.getFloat("budgetLeft", 0f)';
const MUTANTES=[ // fichero, texto, cambio, regla en la que cae
  ['MiCarteraWidget','eur0(grande)','eur0(spent)','copia del pago 2: la cifra grande es lo gastado'],
  ['MiCarteraWidget','double left = budget - spent;','double left = budget - grande;','copia del pago 2: lo que queda sale de lo comparado con el límite'],
  ['MiCarteraWidget','spent / budget * 100','grande / budget * 100','copia del pago 2: la barra mide lo comparado con el límite'],
  ['MiCarteraWidget','spent > budget','grande > budget','copia del pago 3: el pasado lo decide lo comparado con el límite'],
  ['MiCarteraWidget','hasGastado ? "gasto" : p.getString("magnitude", "")','p.getString("magnitude", "")','ciclo/foto de la app: la etiqueta es la de gasto'],
  ['MiCarteraWidget',QUEDAN,'p.getFloat("budgetLeft", 0f)','pasado/mes/suma de los envíos en vuelo: «Puedes gastar» es lo que queda'],
  ['MiCarteraWidget',QUEDAN,'budget - spent','un contrato antiguo pinta lo que le mandaron'],
  ['MiCarteraWidget','Math.min(budgetLeft, safeLiq)','budgetLeft','el dinero de la cuenta sigue siendo un tope'],
  ['WidgetSnapshotArbiter','gastado + gastadoPart','gastado','diario con la foto 0: la cifra grande es lo gastado'],
  ['WidgetSnapshotArbiter',' + "\\t" + gastadoDelta','','diario con la foto 0: lo gastado está encendido'],
  ['TrExpenseListener','month.optDouble("gastado", Double.NaN)','Double.NaN','copia del pago 1: lo gastado está encendido'],
  ['TrExpenseListener','month.optDouble("gastadoDelta", Double.NaN)','Double.NaN','copia del pago 1: lo gastado está encendido'],
  ['MiCarteraPlugin','bridgeDouble(call, "gastado")','null','foto de la app: lo gastado está encendido'],
];
/* Uno por regla de lo decidido el 22/12/2026 para el #1106. Tocan lo que se hace con el pago, así que
   recorren `vacio`, y su regla es el caso que tiene que caer, en el mes y en Mi ciclo si no se dice. */
const MUTANTES_VACIO=[
  // Un pago nunca se suma dos veces: ni al reintentar, ni con dos en vuelo, ni al abrir la app.
  ['WidgetSnapshotArbiter','s.events += "|" + event + "|";','','no dos veces, reentrega'],
  ['WidgetSnapshotArbiter','s.serverIssued = s.issued;','','no dos veces, la app abre con uno en vuelo'],
  // Y ninguno se da por contado sin saberlo: si iba en vuelo cuando llegó un total, «—».
  ['WidgetSnapshotArbiter','if (newEvent) s.unknownPending = true;','','no dos veces, la app abre con uno en vuelo'],
  ['MiCarteraWidget','.putBoolean("unknownPending", true)','','la web no reconoce la APK y manda una foto sin contrato'],
  ['WidgetSnapshotArbiter','has(coveredEvents, p[0]) || has(deletedKeys, p[6])','has(deletedKeys, p[6])','no dos veces, al abrir'],
  ['WidgetSnapshotArbiter','s.coveredEvents = coveredEvents != null ? coveredEvents : "";','s.coveredEvents = "";','no dos veces, al abrir'],
  // El límite es el del móvil, no el que contesta la nube.
  ['MiCarteraWidget','WidgetPeriod.sameScope(savedScope, respScope)','onlyBudgetDiffers(savedScope, respScope)','a) límite sin subir'],
  // Con límites distintos no se sabe cuál es el nuevo: ni lo que queda, ni la barra, hasta abrir la app.
  ['WidgetSnapshotArbiter','if (added) s.limitDoubt = true;','','a) límite sin subir'],
  ['MiCarteraWidget','ed.putBoolean("limitDoubt", s.limitDoubt);','','a) límite sin subir'],
  ['MiCarteraWidget','{ hasAfford = false; budget = 0; }','budget = 0;','a) límite sin subir'],
  ['MiCarteraWidget','mesDistinto || sinDato || limiteDudoso','mesDistinto || sinDato','a) límite sin subir'],
  ['WidgetSnapshotArbiter','s.limitDoubt = false; // la foto trae el mismo límite que Inicio','','no dos veces, al abrir'],
  // Solo se suma si nube y móvil cuentan lo mismo y partían de la misma cifra.
  ['MiCarteraWidget','&& onlyBudgetDiffers(savedScope, respScope)','','f) banco sin subir'],
  ['MiCarteraWidget','&& sameBase(s.spent, spent, shownDelta)','','web 4.26.398, la nube tiene una compra que el móvil no ha visto'],
  ['MiCarteraWidget','(!s.hasGastado || sameBase(s.gastado, gastado, gastadoDelta))','true','solo no cuadra lo gastado'],
  ['MiCarteraWidget','WidgetPeriod.stale(contract, kind, p.getLong("periodStart", 0), System.currentTimeMillis())','false','b) otro mes o ciclo'],
  // Un pago aceptado quita la espera, y si la app no contesta en 3 s vuelve la última cifra.
  ['MiCarteraWidget','if (contract >= WidgetPeriod.CONTRACT && !s.unknownPending) ed.putBoolean("negotiating", false);','','g) espera ya puesta'],
  ['MiCarteraWidget','putBoolean("negotiating", !vigente)','putBoolean("negotiating", true)','g) la app no contesta'],
];
const enLosDos=regla=>(regla.endsWith(']')?[regla]:[regla+' [mes]',regla+' [ciclo]']).map(r=>'\n  '+r+' ');
datos.mutantes={m:MUTANTES.map(m=>[m[3]]),x:MUTANTES_VACIO.map(m=>enLosDos(m[3]))};
const muta=(src,texto,cambio)=>{
  const partes=src.split(texto); assert.equal(partes.length,2,'un mutante necesita su texto una sola vez: '+texto);
  return partes.join(cambio);
};

// ── NATIVO: el Java de producción de cada APK en su propio paquete, sobre los mismos dobles ────
const capacitor=fs.readFileSync(path.join(root,'node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/PluginCall.java'),'utf8');
const getters=['String getString','Integer getInt','Double getDouble'].map(sig=>{
  const found=capacitor.match(new RegExp('^    public '+sig+'\\(String name[^]*?^    }','gm'));
  assert.equal(found&&found.length,2,'Capacitor ya no declara '+sig+' como se esperaba'); return found.join('\n');
}).join('\n').replaceAll('@Nullable ','');
const metodo=(src,firma)=>{ const m=src.match(new RegExp('^    '+firma+'[^]*?^    }','m')); return m?m[0]:''; };
const arnes=(code,paquete,fuente)=>{
  const [widget,listener,plugin]=['MiCarteraWidget','TrExpenseListener','MiCarteraPlugin'].map(fuente);
  const methods=widget.slice(widget.indexOf('    private static WidgetSnapshotArbiter.State read('),widget.lastIndexOf('\n}')).replaceAll('org.json.','');
  const update=metodo(plugin,'public void updateWidget\\(PluginCall call\\)'); assert.ok(update,'APK '+code+' sin updateWidget');
  const read=metodo(plugin,'public void beginWidgetRead\\(PluginCall call\\)');
  // Cualquier ayudante estático del plugin que lea del puente entra tal cual (APK 54).
  const helpers=(plugin.match(/^    (?:private )?static [A-Za-z]+ bridge[A-Za-z]*\(PluginCall call[^]*?^    }/gm)||[]).join('\n');
  return `package ${paquete};
import fx.Fx.*;
import java.util.*;
import java.text.NumberFormat;
public class Harness implements Apk {
  static class MiCarteraWidget {
    static final String PREFS="micartera_widget";
    static final int MINT=1,CORAL=2,MUTED=3;
    static RemoteViews last;
    static void refreshAll(Context ctx){last=build(ctx);}
    static long monthStart(long when){return WidgetPeriod.monthStart(when);}
${methods}
  }
  static class Listener extends Context {
    static String eur(double n){return String.valueOf(n);}
    static String eur0(double n){return String.valueOf(n);}
${metodo(listener,'private void handleResponse\\(')}
  }
  static class Plugin {
    Context ctx;
    Context getContext(){return ctx;}
${helpers}
${update}
${read}
  }
  final Listener l=new Listener();
  final Plugin plugin=new Plugin();
  public Harness(){plugin.ctx=l;}
  public SharedPreferences prefs(){return l.prefs;}
  public String[] beginRead(){
    ${read?'PluginCall call=new PluginCall(new JSObject());plugin.beginWidgetRead(call);if(call.resolved==null)return null;return new String[]{call.resolved.optString("readGeneration",""),call.resolved.optString("nativeCut","")};':'return null;'}
  }
  public void updateWidget(PluginCall call){plugin.updateWidget(call);}
  public void pay(String response){responder(pedir(),response);}
  public void esperando(){${widget.includes('void waiting(')?'MiCarteraWidget.waiting(l);':''}}
  public long pedir(){return MiCarteraWidget.beginIngest(l);}
  public void responder(long ticket,String response){
    l.handleResponse(response,ticket,"raw");
    ${widget.includes('void finishIngest(')?'MiCarteraWidget.finishIngest(l,ticket);':''}
  }
  public String text(int id){return vista().text.get(id);}
  public RemoteViews vista(){MiCarteraWidget.refreshAll(l);return MiCarteraWidget.last;}
}
`;
};
const FX=`package fx;
import java.util.*;
public class Fx {
  public static class SharedPreferences {
    public final Map<String,Object> values=new HashMap<>();
    public int commits;
    public boolean contains(String k){return values.containsKey(k);}
    public long getLong(String k,long d){return contains(k)?(Long)values.get(k):d;}
    public int getInt(String k,int d){return contains(k)?(Integer)values.get(k):d;}
    public float getFloat(String k,float d){return contains(k)?(Float)values.get(k):d;}
    public boolean getBoolean(String k,boolean d){return contains(k)?(Boolean)values.get(k):d;}
    public String getString(String k,String d){return contains(k)?(String)values.get(k):d;}
    public Editor edit(){return new Editor(this);}
    public static class Editor {
      final SharedPreferences p; Editor(SharedPreferences p){this.p=p;}
      public Editor putLong(String k,long v){p.values.put(k,v);return this;}
      public Editor putInt(String k,int v){p.values.put(k,v);return this;}
      public Editor putFloat(String k,float v){p.values.put(k,v);return this;}
      public Editor putBoolean(String k,boolean v){p.values.put(k,v);return this;}
      public Editor putString(String k,String v){p.values.put(k,v);return this;}
      public Editor remove(String k){p.values.remove(k);return this;}
      public boolean commit(){p.commits++;return true;}
      public void apply(){}
    }
  }
  public static class Context {
    public static final int MODE_PRIVATE=0;
    public final SharedPreferences prefs=new SharedPreferences();
    public SharedPreferences getSharedPreferences(String name,int mode){return prefs;}
    public String getPackageName(){return "fixture";}
  }
  public static class RemoteViews {
    public final Map<Integer,String> text=new HashMap<>();
    public final Map<Integer,Integer> color=new HashMap<>(), visibility=new HashMap<>(), progress=new HashMap<>();
    public RemoteViews(String p,int layout){}
    public void setTextViewText(int id,String value){text.put(id,value);}
    public void setTextColor(int id,int value){color.put(id,value);}
    public void setViewVisibility(int id,int value){visibility.put(id,value);}
    public void setProgressBar(int id,int max,int current,boolean indeterminate){progress.put(id,current);}
    public void setOnClickPendingIntent(int id,PendingIntent p){}
  }
  public static class View {public static final int VISIBLE=0,GONE=8;}
  public static class Intent {public Intent(Context c,Class<?> cls){}}
  public static class MainActivity {}
  public static class PendingIntent {
    public static final int FLAG_UPDATE_CURRENT=1,FLAG_IMMUTABLE=2;
    public static PendingIntent getActivity(Context c,int id,Intent i,int flags){return new PendingIntent();}
  }
  public static class R {
    public static class layout {public static final int widget_micartera=0;}
    public static class id {public static final int w_title=1,w_amount=2,w_afford=3,w_sub=4,w_bar=5,w_foot=6,w_root=7,w_bar_over=8;}
  }
  // #1106: la telemetría del widget escribe en la cola del keepalive de TR. Aquí solo hace falta
  // que compile: el arnés mide la cifra del widget, no lo que se sube a app_events.
  public static class TrKeepalive {
    public static final Object LOCK=new Object(); public static final String P_LOG="kaLog";
    public static String appendLog(String log,long t,String kind,String outcome,int http){return log;}
  }
  public static class TrKeepaliveWorker { public static final String PREFS="tr_bridge"; }
  public static class Notif {
    public static int idFor(String s){return s.hashCode();}
    public static void show(Context c,String title,String body,int id,String... extra){}
  }
  /** Lector JSON mínimo con los tipos numéricos de Android (JSONTokener.readLiteral). */
  static final class Parser {
    final String s; int i;
    Parser(String s){this.s=s;}
    void blancos(){while(i<s.length()&&Character.isWhitespace(s.charAt(i)))i++;}
    Object valor(){
      blancos(); if(i>=s.length())throw new IllegalArgumentException("fin");
      char c=s.charAt(i);
      if(c=='{'){ i++; JSONObject o=new JSONObject(); blancos();
        if(s.charAt(i)=='}'){i++;return o;}
        while(true){ blancos(); String k=cadena(); blancos(); if(s.charAt(i++)!=':')throw new IllegalArgumentException(":");
          o.data.put(k,valor()); blancos(); char d=s.charAt(i++); if(d=='}')return o; if(d!=',')throw new IllegalArgumentException(","); } }
      if(c=='['){ i++; JSONArray a=new JSONArray(); blancos();
        if(s.charAt(i)==']'){i++;return a;}
        while(true){ a.data.add(valor()); blancos(); char d=s.charAt(i++); if(d==']')return a; if(d!=',')throw new IllegalArgumentException(","); } }
      if(c=='"')return cadena();
      int from=i; while(i<s.length()&&",]}".indexOf(s.charAt(i))<0&&!Character.isWhitespace(s.charAt(i)))i++;
      String lit=s.substring(from,i);
      if(lit.equals("null"))return null; if(lit.equals("true"))return Boolean.TRUE; if(lit.equals("false"))return Boolean.FALSE;
      if(lit.indexOf('.')==-1){
        try{ long n=Long.parseLong(lit); if(n<=Integer.MAX_VALUE&&n>=Integer.MIN_VALUE)return (int)n; return n; }
        catch(NumberFormatException e){}
      }
      return Double.valueOf(lit);
    }
    String cadena(){
      if(s.charAt(i++)!='"')throw new IllegalArgumentException("comilla");
      StringBuilder b=new StringBuilder();
      while(true){ char c=s.charAt(i++); if(c=='"')return b.toString();
        if(c!='\\\\'){b.append(c);continue;}
        char e=s.charAt(i++);
        switch(e){ case 'n':b.append('\\n');break; case 't':b.append('\\t');break; case 'r':b.append('\\r');break;
          case 'b':b.append('\\b');break; case 'f':b.append('\\f');break;
          case 'u':b.append((char)Integer.parseInt(s.substring(i,i+4),16));i+=4;break; default:b.append(e); } }
    }
    Object todo(){Object v=valor();blancos();if(i!=s.length())throw new IllegalArgumentException("resto");return v;}
  }
  public static class JSONObject {
    final Map<String,Object> data=new LinkedHashMap<>();
    public JSONObject(){}
    public JSONObject(String s){Object v=new Parser(s).todo();if(!(v instanceof JSONObject))throw new IllegalArgumentException("no es objeto");data.putAll(((JSONObject)v).data);}
    public JSONObject put(String k,Object v){data.put(k,v);return this;}
    public Object opt(String k){return data.get(k);}
    public boolean has(String k){return data.containsKey(k);}
    public boolean optBoolean(String k,boolean d){return data.get(k) instanceof Boolean?(Boolean)data.get(k):d;}
    public String optString(String k,String d){return data.get(k)!=null?String.valueOf(data.get(k)):d;}
    public int optInt(String k,int d){return data.get(k) instanceof Number?((Number)data.get(k)).intValue():d;}
    public long optLong(String k,long d){return data.get(k) instanceof Number?((Number)data.get(k)).longValue():d;}
    public double optDouble(String k,double d){return data.get(k) instanceof Number?((Number)data.get(k)).doubleValue():d;}
    public JSONObject optJSONObject(String k){return data.get(k) instanceof JSONObject?(JSONObject)data.get(k):null;}
    public JSONArray optJSONArray(String k){return data.get(k) instanceof JSONArray?(JSONArray)data.get(k):null;}
  }
  public static class JSONArray {
    final List<Object> data=new ArrayList<>();
    JSONArray(){}
    public JSONArray(String s){Object v=new Parser(s).todo();if(!(v instanceof JSONArray))throw new IllegalArgumentException("no es lista");data.addAll(((JSONArray)v).data);}
    public int length(){return data.size();}
    public int optInt(int i,int d){return i<data.size()&&data.get(i) instanceof Number?((Number)data.get(i)).intValue():d;}
    public long optLong(int i,long d){return i<data.size()&&data.get(i) instanceof Number?((Number)data.get(i)).longValue():d;}
    public String optString(int i,String d){return i<data.size()&&data.get(i)!=null?String.valueOf(data.get(i)):d;}
    public Object get(int i){return data.get(i);}
    public JSONArray optJSONArray(int i){return i<data.size()&&data.get(i) instanceof JSONArray?(JSONArray)data.get(i):null;}
    // El de Android escribe su JSON: así se comparan los huecos del alcance que son listas.
    public String toString(){return data.toString();}
  }
  public static class JSObject extends JSONObject {
    public JSObject(){}
    JSObject(JSONObject from){data.putAll(from.data);}
  }
  /** Los getters son el código de Capacitor 6 tal cual está en node_modules. */
  public static class PluginCall {
    final JSObject data;
    public JSObject resolved;
    public PluginCall(JSObject data){this.data=data;}
    public JSObject getData(){return data;}
${getters}
    public void resolve(){}
    public void resolve(JSObject r){resolved=r;}
  }
  /** El camino de MessageHandler: texto del mensaje → JSObject → sus «options». */
  public static PluginCall bridge(String message){
    return new PluginCall(new JSObject(new JSONObject(message).optJSONObject("options")));
  }
  public interface Apk {
    SharedPreferences prefs();
    String[] beginRead();
    void updateWidget(PluginCall call);
    void pay(String response);
    void esperando();
    long pedir();
    void responder(long ticket,String response);
    String text(int id);
    RemoteViews vista();
  }
}
`;
const DRIVER=`import fx.Fx;
import fx.Fx.*;
import java.nio.file.*;
public class Driver {
  static JSONObject datos,fotos,pagos;
  static long ciclo,mes;
  static final String AVISO="Abre la app para actualizar";
  static void ok(boolean value,String why){if(!value)throw new AssertionError(why);}
  static String paquete="v54"; // el del árbol, o el de un mutante
  static Apk apk(int code){
    if(code!=54) return code==52?new v52.Harness():code==53?new v53.Harness():new v73.Harness();
    try{return (Apk)Class.forName(paquete+".Harness").getDeclaredConstructor().newInstance();}
    catch(ReflectiveOperationException e){throw new IllegalStateException(e);}
  }
  static String cifra(Apk a){return a.text(R.id.w_amount);}
  static String pie(Apk a){return a.text(R.id.w_sub);}
  static String neto(int pagos){return Math.round(datos.optJSONArray("neto").optInt(pagos,0))+" €";}
  /** Abrir la app: lectura nueva (si la APK sabe), pull con \`hasta\` pagos ya guardados y foto. */
  static void abrir(Apk a,String web,int code,int hasta,boolean conMarca){
    String[] mark=conMarca?a.beginRead():null;
    String foto=fotos.optString(web+"/"+code+"/"+hasta+"/"+(mark!=null?"marca":"sin"),null);
    ok(foto!=null,"falta la foto "+web+"/"+code+"/"+hasta);
    if(mark!=null)foto=foto.replace("@GEN@",mark[0]).replace("@CUT@",mark[1]);
    a.updateWidget(Fx.bridge(foto));
  }
  static void pagar(Apk a,int n,boolean v2){a.pay(pagos.optString((v2?"v2":"legacy")+"/"+n,null));}
  static void heredar(Apk de,Apk a){a.prefs().values.putAll(de.prefs().values);}
  /** Lo que tiene hoy el móvil del dueño: foto de la APK 52, actualiza a la 53, paga dos veces
      con la app cerrada y la web 115 ya no consigue escribir al abrir. */
  static Apk atascado53(boolean servidorV2){
    Apk v52=apk(52); abrir(v52,"w115",52,0,false);
    ok(cifra(v52).equals(neto(0)),"APK 52 + web 115 pintaba la cifra al abrir: "+cifra(v52));
    ok(v52.prefs().getLong("periodStart",0)==mes&&mes!=ciclo,"APK 52 guardaba el día 1 del mes, no el inicio del ciclo (fallo latente)");
    Apk v53=apk(53); heredar(v52,v53);
    pagar(v53,1,servidorV2); ok(pie(v53).equals(AVISO),"APK 53: el primer pago con la app cerrada deja el aviso");
    pagar(v53,2,servidorV2);
    int antes=v53.prefs().commits;
    abrir(v53,"w115",53,2,true);
    ok(v53.prefs().commits==antes&&pie(v53).equals(AVISO),"REPRODUCIDO: APK 53 + web 115 descarta la foto en mudo y el aviso se queda");
    return v53;
  }
  static void diagnostico(){
    PluginCall entero=Fx.bridge(fotos.optString("w115/53/0/sin",null));
    ok(entero.getData().opt("periodStart") instanceof Long,"el inicio de ciclo llega del puente como Long");
    ok(entero.getDouble("periodStart")==null,"Capacitor getDouble devuelve null para un Long: esa es la raíz");
    ok(entero.getDouble("spent")!=null&&entero.getInt("contract")==2,"las cifras pequeñas sí llegan");
    atascado53(false);
    System.out.println("PASS diagnóstico: periodStart llega Long, getDouble da null, la 52 guardaba el día 1 y la 53 descarta en mudo");
  }
  /** El contrato de la APK 54 con el JSON real: instalación limpia, ciclo que no empieza el día 1. */
  static void contrato54(){
    Apk a=apk(54); abrir(a,"nueva",54,0,true);
    ok(a.prefs().getLong("periodStart",0)==ciclo,"APK 54 guarda el inicio REAL del ciclo, no el día 1: "+a.prefs().getLong("periodStart",0)+" frente a "+ciclo);
    ok(cifra(a).equals(neto(0))&&!pie(a).equals(AVISO),"APK 54 escribe la cifra de Mi ciclo: "+cifra(a));
    ok(a.text(R.id.w_title).equals("FUVY · MI CICLO · GASTO NETO"),"cabecera de ciclo");
    Apk m=apk(54); m.updateWidget(Fx.bridge(fotos.optString("nueva/54/mes",null).replace("@GEN@","x").replace("@CUT@","0")));
    ok(m.prefs().getLong("periodStart",0)==mes&&m.text(R.id.w_title).contains("ESTE MES"),"el mes natural sigue guardando el día 1");
    System.out.println("PASS contrato APK 54: payload web → JSON del puente → plugin → widget escribe ciclo y mes");
  }
  /** La secuencia del dueño con la web nueva sobre cada APK. */
  static void secuencia(int code,boolean servidorV2){
    Apk a;
    if(code==52){
      a=apk(52); abrir(a,"w111",52,0,false); pagar(a,1,servidorV2); pagar(a,2,servidorV2);
      ok(pie(a).equals(AVISO),"APK 52: pagar con la app cerrada deja el aviso (ya era así)");
    } else { a=apk(code); heredar(atascado53(servidorV2),a); ok(pie(a).equals(AVISO),"estado heredado con el aviso puesto"); }
    abrir(a,"nueva",code,2,true);
    ok(cifra(a).equals(neto(2))&&!pie(a).equals(AVISO),"APK "+code+": abrir la app restaura la cifra: "+cifra(a)+" / "+pie(a));
    pagar(a,3,servidorV2);
    if(code==52) ok(pie(a).equals(AVISO),"APK 52 no cambia: el pago con la app cerrada sigue pidiendo abrirla");
    else {
      ok(cifra(a).equals(neto(3))&&!pie(a).equals(AVISO),"APK "+code+": el pago con la app cerrada sube la cifra sin aviso: "+cifra(a)+" / "+pie(a));
      ok(a.prefs().getLong("periodStart",0)==ciclo,"APK "+code+" guarda la ventana real del ciclo");
      pagar(a,3,servidorV2); ok(cifra(a).equals(neto(3)),"la reentrega del mismo pago no suma dos veces");
    }
    for(int vez=0;vez<2;vez++){
      abrir(a,"nueva",code,3,true);
      ok(cifra(a).equals(neto(3))&&!pie(a).equals(AVISO),"APK "+code+": al abrir coincide con la app, sin doble suma: "+cifra(a));
    }
    String saldo=a.text(R.id.w_foot);
    ok(saldo!=null&&saldo.contains("785 €"),"el saldo de la cuenta descuenta cada pago una sola vez: "+saldo);
  }
  /** Un móvil que YA arrastra pérdida marcada (registro lleno) solo sale con una lectura nueva. */
  static void heredadoLleno(){
    for(int code:new int[]{53,54}){
      Apk a=apk(code); heredar(atascado53(false),a);
      a.prefs().edit().putBoolean("journalFull",true).putBoolean("unknownLoss",true).putBoolean("identityLost",true)
        .putBoolean("unknownPending",true).putBoolean("negotiating",true).commit();
      abrir(a,"nueva",code,2,false);
      ok(cifra(a).equals("—"),"APK "+code+": sin lectura nueva acreditada la pérdida heredada no se borra");
      abrir(a,"nueva",code,2,true);
      ok(cifra(a).equals(neto(2))&&!pie(a).equals(AVISO),"APK "+code+": la lectura nueva recupera también el registro lleno: "+cifra(a));
    }
    // La alternativa descartada para la 53 (quitarle la marca): vuelve la 52, pero esto no lo cura.
    Apk sinMarca=apk(53); heredar(atascado53(false),sinMarca);
    sinMarca.prefs().edit().putBoolean("journalFull",true).putBoolean("unknownLoss",true).putBoolean("identityLost",true).commit();
    abrir(sinMarca,"w115",53,2,false);
    ok(cifra(sinMarca).equals("—"),"sin marca la APK 53 no puede retirar una pérdida heredada");
    pagar(sinMarca,3,false);
    ok(pie(sinMarca).equals(AVISO),"y sin marca el pago con la app cerrada seguiría dejando el aviso");
    // El corte de lectura puede no llegar a tiempo: la foto sin marca concilia igual lo ya cubierto.
    Apk tarde=apk(53); heredar(atascado53(false),tarde); abrir(tarde,"nueva",53,2,false);
    ok(cifra(tarde).equals(neto(2))&&tarde.prefs().getLong("periodStart",0)==ciclo,"APK 53 sin marca: la foto cubre los pagos y deja la ventana real: "+cifra(tarde));
    System.out.println("PASS heredado: registro lleno + aviso se recuperan con lectura nueva en APK 53 (web nueva) y APK 54");
  }
  /** Su mes del 26/10 con la APK 62: foto vieja de la regla bruta y luego abrir la app desde el
      icono (lectura nueva con marca). La cifra tiene que pasar a la regla nueva. */
  static void suMes(){
    Apk a=apk(54);
    a.updateWidget(Fx.bridge(fotos.optString("suMes/vieja",null)));
    ok(cifra(a).equals("1.922 €"),"partida: el widget enseña la regla vieja: "+cifra(a));
    String[] mark=a.beginRead();
    ok(mark!=null,"la APK 62 abre una lectura nueva al abrir la app");
    // REPRODUCIDO: la foto de la 4.26.185 (alcance de 9) se descarta en mudo con lectura nueva.
    int antes=a.prefs().commits;
    a.updateWidget(Fx.bridge(fotos.optString("suMes/185",null).replace("@GEN@",mark[0]).replace("@CUT@",mark[1])));
    ok(a.prefs().commits==antes&&cifra(a).equals("1.922 €"),"la APK 62 descarta en mudo el alcance de 9 de la web 185: "+cifra(a));
    // Sin marca de lectura (el corte no llegó a tiempo) sí entraba: por eso a veces se arreglaba solo.
    Apk sinMarca=apk(54); heredar(a,sinMarca);
    sinMarca.updateWidget(Fx.bridge(fotos.optString("suMes/185",null).replace("@GEN@","otra").replace("@CUT@","0")));
    ok(cifra(sinMarca).equals("1.436 €"),"sin marca la foto de 9 entraba por la conciliación: "+cifra(sinMarca));
    a.updateWidget(Fx.bridge(fotos.optString("suMes/nueva",null).replace("@GEN@",mark[0]).replace("@CUT@",mark[1])));
    ok(cifra(a).equals("1.436 €"),"APK 62 + web nueva al abrir desde el icono: el widget coge la cifra de Inicio: "+cifra(a)+" / "+pie(a));
    ok(pie(a).contains("1.500 €")&&pie(a).contains("64 €")&&!pie(a).contains("🚨"),"y dice lo que queda, no «de más»: "+pie(a));
    // Reabrir con otra lectura y la misma foto no cambia nada.
    mark=a.beginRead();
    a.updateWidget(Fx.bridge(fotos.optString("suMes/nueva",null).replace("@GEN@",mark[0]).replace("@CUT@",mark[1])));
    ok(cifra(a).equals("1.436 €"),"reabrir mantiene la cifra: "+cifra(a));
    // Con la app cerrada, el café que devuelve ingest con el mismo alcance sube la cifra.
    a.pay(pagos.optString("suMes/cafe",null));
    // El servidor ya manda lo gastado, pero solo lo enciende la foto de la app: sin él, la cifra de siempre.
    ok(cifra(a).equals("1.438 €")&&!pie(a).equals(AVISO),"un pago con la app cerrada sigue la regla nueva: "+cifra(a)+" / "+pie(a));
    System.out.println("PASS su mes del 26/10 en la APK 62: abrir la app con lectura nueva cambia 1.922 € por 1.436 € (quedan 64 €)");
  }
  static boolean web398; // la foto de la app va sin lo gastado, como la manda la web 4.26.398
  static void empujar(Apk a,String modo,String[] mark){
    String f=fotos.optString(web398?modo+"/web398":modo,null);
    a.updateWidget(Fx.bridge(mark!=null?f.replace("@GEN@",mark[0]).replace("@CUT@",mark[1]):f.replace("@GEN@","sin").replace("@CUT@","0")));
  }
  /** Alternar Mi ciclo ↔ mes con la app abierta. Tres formas de llegar la marca de lectura:
      «una» (lo que hace la app: alternar no relee, todas las fotos llevan la misma), «cada» (se
      salió y volvió entre medias: lectura nueva en cada foto) y «sin» (el corte no llegó). Y con
      un café ya pagado con la app cerrada en el registro del nativo. */
  static void alternar(){
    for(boolean cafe:new boolean[]{false,true}) for(String lectura:new String[]{"una","cada","sin"}){
      Apk a=apk(54);
      String[] mark=lectura.equals("sin")?null:a.beginRead();
      empujar(a,"alternar/mes",mark);
      if(cafe) a.pay(pagos.optString("alternar/cafe",null));
      String extra=cafe?"(café) ":"", donde=lectura+" "+extra;
      ok(cifra(a).equals(cafe?"1.438 €":"1.436 €"),"partida en el mes "+donde+": "+cifra(a));
      for(String paso:new String[]{"ciclo","mes","ciclo","mes"}){
        if(lectura.equals("cada"))mark=a.beginRead();
        empujar(a,"alternar"+(cafe?"Cafe":"")+"/"+paso,mark);
        boolean c=paso.equals("ciclo");
        String esperado=c?(cafe?"1.538 €":"1.536 €"):(cafe?"1.438 €":"1.436 €");
        ok(a.text(R.id.w_title).equals(c?"FUVY · MI CICLO · GASTO NETO":"FUVY · ESTE MES · GASTO")&&cifra(a).equals(esperado)&&!pie(a).equals(AVISO),
          "APK 62 + web 186, alternar a "+paso+" "+donde+": "+a.text(R.id.w_title)+" | "+cifra(a)+" | "+pie(a));
      }
    }
    // Con la web 4.26.185 el mes llevaba 9 elementos: tras volver a la app (lectura nueva) el
    // paso a mes se descartaba en mudo y el widget se quedaba en el ciclo. El de ciclo sí entraba.
    Apk v185=apk(54); v185.updateWidget(Fx.bridge(fotos.optString("suMes/vieja",null)));
    String[] m=v185.beginRead(); empujar(v185,"alternar185/ciclo",m);
    ok(cifra(v185).equals("1.536 €"),"web 185: el paso a ciclo entraba: "+cifra(v185));
    m=v185.beginRead(); empujar(v185,"alternar185/mes",m);
    ok(cifra(v185).equals("1.536 €")&&v185.text(R.id.w_title).contains("MI CICLO"),"web 185: el paso a mes con lectura nueva se descartaba: "+cifra(v185));
    System.out.println("PASS alternar Mi ciclo ↔ mes en la APK 62 con la web 186: misma lectura, lectura nueva o sin marca, con y sin pago cerrado (con la 185 el mes se perdía)");
  }
  // Lo gastado, lo que queda y la barra, antes de pagar y tras cada pago (límite 800).
  static final String[][] GASTADO={{"0 €","te quedan 800 €","0"},{"100 €","te quedan 700 €","13"},{"100 €","te quedan 730 €","9"},{"80 €","te quedan 750 €","6"}};
  static final String[][] PASADO={{"0 €","te quedan 800 €","0"},{"900 €","100 € de más 🚨","100"},{"900 €","70 € de más 🚨","100"},{"900 €","te quedan 50 €","94"}};
  static void lee(Apk a,boolean ciclo,String[] v,String donde){
    RemoteViews r=a.vista(); boolean pasado=v[1].contains("de más");
    // Sin lo gastado en la foto, la cifra grande y su etiqueta son las de siempre: lo comparado con el límite.
    String grande=web398?v[3]:v[0];
    ok(a.prefs().contains("gastado")!=web398,donde+": lo gastado está encendido si lo mandó la app, y solo entonces");
    ok(r.text.get(R.id.w_amount).equals(grande),donde+": la cifra grande es lo gastado, "+grande+": "+r.text.get(R.id.w_amount));
    ok(r.text.get(R.id.w_title).equals(ciclo?"FUVY · MI CICLO · GASTO"+(web398?" NETO":""):"FUVY · ESTE MES · GASTO"),donde+": la etiqueta es la de gasto: "+r.text.get(R.id.w_title));
    ok(r.text.get(R.id.w_sub).equals("de 800 € "+(ciclo?"este ciclo":"este mes")+" · "+v[1]),donde+": lo que queda sale de lo comparado con el límite, "+v[1]+": "+r.text.get(R.id.w_sub));
    ok(r.progress.get(R.id.w_bar)==Integer.parseInt(v[2]),donde+": la barra mide lo comparado con el límite, "+v[2]+": "+r.progress.get(R.id.w_bar));
    ok(r.color.get(R.id.w_amount)==(pasado?2:1)&&r.visibility.get(R.id.w_bar)==(pasado?View.GONE:View.VISIBLE)&&r.visibility.get(R.id.w_bar_over)==(pasado?View.VISIBLE:View.GONE),
      donde+": el pasado lo decide lo comparado con el límite");
    String puedes=r.visibility.get(R.id.w_afford)==View.VISIBLE?r.text.get(R.id.w_afford):"";
    ok(puedes.equals(pasado?"":v[1].replace("te quedan","✅ Puedes gastar")),donde+": «Puedes gastar» es lo que queda, "+v[1]+": "+puedes);
  }
  /** Límites distintos en la nube y en el móvil: la cifra es la de Inicio y no se dice nada que salga del límite. */
  static void leeSinLimite(Apk a,boolean ciclo,String[] v,String donde){
    RemoteViews r=a.vista(); String grande=web398?v[3]:v[0];
    ok(r.text.get(R.id.w_amount).equals(grande),donde+": la cifra grande es lo gastado, "+grande+": "+r.text.get(R.id.w_amount));
    ok(r.text.get(R.id.w_title).equals(ciclo?"FUVY · MI CICLO · GASTO"+(web398?" NETO":""):"FUVY · ESTE MES · GASTO"),donde+": la etiqueta es la de gasto: "+r.text.get(R.id.w_title));
    ok(r.text.get(R.id.w_sub).equals(AVISO),donde+": con el límite en duda no se dice lo que queda: "+r.text.get(R.id.w_sub));
    ok(r.color.get(R.id.w_amount)==1&&r.visibility.get(R.id.w_bar)==View.GONE&&r.visibility.get(R.id.w_bar_over)==View.GONE&&r.visibility.get(R.id.w_afford)==View.GONE,
      donde+": con el límite en duda no hay barra, ni pasado, ni «Puedes gastar»");
  }
  /** Los caminos por los que un pago con la app cerrada llega al widget: todos acaban en lo mismo. */
  static void gastado(){
    for(String caso:new String[]{"gastado","pasado"}) for(boolean ciclo:new boolean[]{false,true}){
      String k=caso+"/"+(ciclo?"ciclo":"mes")+"/"; String[][] v=caso.equals("gastado")?GASTADO:PASADO;
      // Ticket posterior a la foto: el total del servidor sustituye al de la app.
      Apk copia=apk(54); empujar(copia,k+0,copia.beginRead()); lee(copia,ciclo,v[0],k+"foto de la app");
      for(int n=1;n<=3;n++){copia.pay(pagos.optString(k+n,null)); lee(copia,ciclo,v[n],k+"copia del pago "+n);}
      // Pedido ANTES de la foto y contestado después: se suma la parte de cada pago. Contestan
      // cruzados, así que el total que trae el último (el del pago 2) ya no es el bueno.
      Apk suma=apk(54); String[] mark=suma.beginRead(); long[] t={0,suma.pedir(),suma.pedir(),suma.pedir()};
      empujar(suma,k+0,mark); lee(suma,ciclo,v[0],k+"foto con tres envíos en vuelo");
      for(int n:new int[]{1,3,2}) suma.responder(t[n],pagos.optString(k+n,null));
      lee(suma,ciclo,v[3],k+"suma de los envíos en vuelo");
      // El dinero de la cuenta sigue siendo un tope, y un contrato antiguo pinta lo que le mandaron:
      // allí spent es el bruto y restarlo del límite sería otra cuenta.
      suma.prefs().edit().putFloat("safeLiq",20f);
      ok(suma.vista().text.get(R.id.w_afford).equals("✅ Puedes gastar 20 €"),k+"el dinero de la cuenta sigue siendo un tope: "+suma.text(R.id.w_afford));
      if(!ciclo){
        suma.prefs().edit().putInt("contract",0).putFloat("safeLiq",2000f).putFloat("budgetLeft",33f);
        ok(suma.vista().text.get(R.id.w_afford).equals("✅ Puedes gastar 33 €"),k+"un contrato antiguo pinta lo que le mandaron: "+suma.text(R.id.w_afford));
      }
      // Contestados mientras la app lee: la foto los reaplica encima.
      Apk durante=apk(54); empujar(durante,k+0,durante.beginRead()); mark=durante.beginRead();
      for(int n=1;n<=3;n++) durante.pay(pagos.optString(k+n,null));
      empujar(durante,k+0,mark); lee(durante,ciclo,v[3],k+"suma de los pagos durante la lectura");
      // Foto que no cubre todos los pagos: los que faltan se suman desde el diario, sin repetir ninguno.
      Apk diario=apk(54); empujar(diario,k+0,diario.beginRead());
      for(int n=1;n<=3;n++) diario.pay(pagos.optString(k+n,null));
      for(int h=0;h<=3;h++){empujar(diario,k+h,null); lee(diario,ciclo,v[3],k+"diario con la foto "+h);}
      diario.pay(pagos.optString(k+3,null)); lee(diario,ciclo,v[3],k+"reentrega de un pago ya cubierto");
    }
    System.out.println("PASS lo gastado y lo que queda: compra 100, Bizum 30 y devolución 20 con límite 800 → 80 € y te quedan 750 €, en el mes y en Mi ciclo, por copia, suma y diario");
  }
  static final String[][] VACIO={{"100 €","te quedan 730 €","9","70 €"},{"150 €","te quedan 680 €","15","120 €"},{"160 €","te quedan 670 €","16","130 €"}};
  interface Caso {void corre(Apk a,String k,boolean ciclo);}
  static StringBuilder fallos;
  /** Cada caso parte de la foto de la app, en mes y en Mi ciclo, con y sin lo gastado, y apunta su fallo sin tapar a los demás. */
  static void caso(String nombre,String movil,Caso c){
    for(boolean vieja:new boolean[]{false,true}) for(boolean enCiclo:new boolean[]{false,true}){
      web398=vieja;
      String donde=enCiclo?"ciclo":"mes", k="vacio/"+movil+"/"+donde+"/"; Apk a=apk(54);
      try{empujar(a,k+0,a.beginRead()); lee(a,enCiclo,VACIO[0],"foto de la app"); c.corre(a,k,enCiclo);}
      catch(AssertionError e){fallos.append("\\n  "+(vieja?"web 4.26.398, ":"")+nombre+" ["+donde+"] "+e.getMessage());}
    }
    web398=false;
  }
  static void paga(Apk a,String clave){a.pay(pagos.optString(clave,null));}
  static final String[][] NUEVO={{"0 €","te quedan 800 €","0","0 €"},{"50 €","te quedan 750 €","6","50 €"},{"60 €","te quedan 740 €","8","60 €"}};
  /** En Mi ciclo la cifra guardada es ya del ciclo anterior; en el mes, una nómina no cambia nada. */
  static void otroCiclo(Apk a,boolean ciclo,String[] enElMes,String donde){
    if(ciclo) ok(cifra(a).equals("—")&&pie(a).equals(AVISO),donde+", es otro ciclo y hay que abrir la app: "+cifra(a)+" / "+pie(a));
    else lee(a,false,enElMes,donde);
  }
  static void raya(Apk a,String donde){ok(cifra(a).equals("—")&&pie(a).equals(AVISO),donde+": no se sabe la cifra de Inicio, hay que abrir la app: "+cifra(a)+" / "+pie(a));}
  /** #1106: un pago se suma si nube y móvil cuadran; si no, «—», y nunca una cifra que no sea la de Inicio. */
  static void vacio(){
    fallos=new StringBuilder();
    caso("a) límite sin subir","limite",(a,k,c)->{for(int n=1;n<=2;n++){paga(a,k+n); leeSinLimite(a,c,VACIO[n],"pago "+n);}});
    caso("no dos veces, reentrega","limite",(a,k,c)->{paga(a,k+1); paga(a,k+1); leeSinLimite(a,c,VACIO[1],"el mismo pago otra vez");});
    caso("no dos veces, al abrir","limite",(a,k,c)->{
      for(int n=1;n<=2;n++)paga(a,k+n);
      for(int h=0;h<=2;h++){empujar(a,k+h,null); lee(a,c,VACIO[2],"foto con "+h+" de los dos pagos");}
      paga(a,k+2); lee(a,c,VACIO[2],"reentrega con la foto puesta");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"lectura nueva");
    });
    caso("no dos veces, con la app leyendo","limite",(a,k,c)->{
      String[] mark=a.beginRead(); for(int n=1;n<=2;n++)paga(a,k+n);
      empujar(a,k+0,mark); leeSinLimite(a,c,VACIO[2],"pagos durante la lectura");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"la foto siguiente trae el límite de Inicio");
    });
    // Dos en vuelo (los envíos van en fila, no debería pasar): si el total del segundo lleva el primero no se sabe.
    caso("no dos veces, cruzadas","igual",(a,k,c)->{
      long uno=a.pedir(), dos=a.pedir();
      a.responder(dos,pagos.optString(k+2,null)); lee(a,c,VACIO[2],"el total llega antes");
      a.responder(uno,pagos.optString(k+1,null)); raya(a,"y después el del primero");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"al abrir vuelve la cifra");
    });
    caso("cruzadas con el límite sin subir","limite",(a,k,c)->{
      long uno=a.pedir(), dos=a.pedir();
      a.responder(dos,pagos.optString(k+2,null)); raya(a,"el segundo lleva un pago que el móvil no tiene");
      a.responder(uno,pagos.optString(k+1,null)); raya(a,"y el primero no lo arregla");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"al abrir vuelve la cifra");
    });
    // La foto de la app sella los envíos en vuelo: el que contesta tarde puede ir ya dentro del último total.
    caso("no dos veces, la app abre con uno en vuelo","igual",(a,k,c)->{
      long uno=a.pedir(); empujar(a,k+0,a.beginRead());
      paga(a,k+2); lee(a,c,VACIO[2],"el total lleva los dos");
      a.responder(uno,pagos.optString(k+1,null)); raya(a,"y el primero contesta tarde");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"al abrir vuelve la cifra");
    });
    // El total del primero se leyó antes o después del segundo: no se sabe (Chatin, 29/12/2026: 120 € por 130 €).
    caso("dos en vuelo y el segundo lo contesta un servidor viejo","igual",(a,k,c)->{
      long uno=a.pedir(), dos=a.pedir();
      a.responder(uno,pagos.optString(k+1,null)); lee(a,c,VACIO[1],"el total del primero");
      for(int n=1;n<=2;n++){a.responder(dos,pagos.optString(k+"2/vieja",null)); raya(a,"el segundo, vez "+n);}
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"al abrir vuelve la cifra");
    });
    caso("dos en vuelo, el total lleva los dos y el otro lo contesta un servidor viejo","igual",(a,k,c)->{
      long uno=a.pedir(), dos=a.pedir();
      a.responder(dos,pagos.optString(k+2,null)); lee(a,c,VACIO[2],"el total lleva los dos");
      a.responder(uno,pagos.optString(k+"1/vieja",null)); raya(a,"no se suma dos veces");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"al abrir vuelve la cifra");
    });
    // Esa foto trae cifras nuevas que no se saben leer: la guardada ya no es la de Inicio.
    caso("la web no reconoce la APK y manda una foto sin contrato","igual",(a,k,c)->{
      empujar(a,k+"1/legado",null); raya(a,"la cifra guardada es vieja");
      a.esperando(); raya(a,"y esperar no la devuelve");
      a.responder(a.pedir(),pagos.optString(k+"2/vieja",null)); raya(a,"ni un pago encima");
      empujar(a,k+2,a.beginRead()); lee(a,c,VACIO[2],"la foto buena sí");
    });
    for(String[] x:new String[][]{{"c bis) respuesta sin foto","igual","1/nula"},{"banco desconocido","igual","1/desconocido"},{"f) banco sin subir","banco","1"},
        {"banco que no cuenta en el móvil","ajeno","1"},{"ingreso grande sin foto","igual","nomina/nula"},{"b) pago de otro mes o ciclo","igual","antiguo/nula"},
        {"la nube tiene una compra que el móvil no ha visto","compra","1"}})
      caso(x[0],x[1],(a,k,c)->{paga(a,k+x[2]); raya(a,"no se suma a ciegas");});
    // Con la web de hoy no hay lo gastado: lo comparado con el límite sí cuadra, y es lo único que se pinta.
    caso("solo no cuadra lo gastado","compensado",(a,k,c)->{
      paga(a,k+1); if(web398) leeSinLimite(a,c,VACIO[1],"lo que se pinta cuadra"); else raya(a,"lo gastado no cuadra");
    });
    caso("sin foto, al abrir vuelve la cifra","igual",(a,k,c)->{
      paga(a,k+"1/nula"); raya(a,"sin foto"); empujar(a,k+1,a.beginRead()); lee(a,c,VACIO[1],"la foto cubre el pago");
    });
    caso("g) la app no contesta","igual",(a,k,c)->{a.esperando(); lee(a,c,VACIO[0],"vuelve la última cifra");});
    caso("g) espera ya puesta","igual",(a,k,c)->{
      for(int n=1;n<=2;n++){a.prefs().edit().putBoolean("negotiating",true); paga(a,k+n); lee(a,c,VACIO[n],"un pago aceptado la quita");}
    });
    caso("b) otro mes o ciclo","igual",(a,k,c)->{
      a.prefs().edit().putLong("periodStart",c?ciclo-46L*86400000L:mes-86400000L);
      for(int n=0;n<3;n++){
        ok(cifra(a).equals("—")&&pie(a).equals(c?"Sin datos de este ciclo":"Sin datos de este mes"),"una cifra de otra ventana no se enseña: "+cifra(a)+" / "+pie(a));
        if(n==0)a.esperando(); else paga(a,k+"1/nula");
      }
    });
    caso("b) la nube en otra ventana","igual",(a,k,c)->{paga(a,"vacio/igual/"+(c?"mes":"ciclo")+"/1"); raya(a,"otra ventana");});
    String sinVer="la nube ya tiene una nómina que este móvil no ha visto";
    caso(sinVer,"nomina",(a,k,c)->{
      for(int n=1;n<=2;n++){paga(a,k+n); otroCiclo(a,c,VACIO[n],"pago "+n);}
      empujar(a,k+2,a.beginRead()); lee(a,c,(c?NUEVO:VACIO)[2],"al abrir la app vuelve la cifra");
    });
    caso("con la app leyendo, "+sinVer,"nomina",(a,k,c)->{
      String[] mark=a.beginRead(); paga(a,k+1); empujar(a,k+0,mark); otroCiclo(a,c,VACIO[1],"la foto tampoco la ha visto");
    });
    Apk nueva=apk(54); nueva.esperando();
    if(!cifra(nueva).equals("—"))fallos.append("\\n  sin foto de la app no hay cifra que enseñar: "+cifra(nueva));
    ok(fallos.length()==0,"al pagar, el widget pierde la cifra o enseña otra:"+fallos);
  }
  /** EL FALLO, CON SU JAVA: la APK 73 pierde la cifra con las mismas fotos y respuestas que la del árbol aguanta. */
  static void apk73(){
    for(boolean vieja:new boolean[]{false,true}) for(boolean ciclo:new boolean[]{false,true}) for(int code:new int[]{73,54}){
      web398=vieja; String donde="APK "+code+(vieja?" + web 4.26.398 ":" + web con lo gastado ")+(ciclo?"[ciclo] ":"[mes] ");
      for(String[] x:new String[][]{{"límite sin subir","limite",""},{"la app tarda","igual",""}}){
        String k="vacio/"+x[1]+"/"+(ciclo?"ciclo":"mes")+"/"; Apk a=apk(code); empujar(a,k+0,a.beginRead());
        StringBuilder visto=new StringBuilder(cifra(a)); if(x[0].equals("la app tarda")) a.esperando();
        for(int n=1;n<=2;n++){paga(a,k+n+x[2]); visto.append(" | ").append(cifra(a));}
        // La 73 no lee lo gastado: con cualquiera de las dos webs parte de lo comparado con el límite.
        String esperado=code==73?"70 € | — | —":vieja?"70 € | 120 € | 130 €":"100 € | 150 € | 160 €";
        ok(visto.toString().equals(esperado),donde+x[0]+": "+visto);
        System.out.println("     "+donde+x[0]+": "+visto);
      }
    }
    web398=false;
    System.out.println("PASS #1106 en rojo con la APK 73 y en verde con la del árbol: dos pagos seguidos");
  }
  static void mutantes(String letra,Runnable recorrido,String que){
    JSONArray grupo=datos.optJSONObject("mutantes").optJSONArray(letra);
    for(int n=0;n<grupo.length();n++){
      String cae="ninguna"; paquete=letra+n;
      try{recorrido.run();}catch(AssertionError e){cae=e.getMessage();}
      JSONArray reglas=grupo.optJSONArray(n);
      for(int r=0;r<reglas.length();r++)
        ok(cae.contains(reglas.optString(r,null)),"el mutante "+letra+n+" tenía que caer en «"+reglas.optString(r,null)+"» y cae en: "+cae);
    }
    paquete="v54";
    System.out.println("PASS "+grupo.length()+" mutantes de "+que+": cada uno cae en su regla");
  }
  public static void main(String[] args) throws Exception {
    datos=new JSONObject(new String(Files.readAllBytes(Paths.get(args[0])),"UTF-8"));
    fotos=datos.optJSONObject("fotos"); pagos=datos.optJSONObject("pagos");
    ciclo=datos.optLong("ciclo",0); mes=datos.optLong("mes",0);
    diagnostico();
    contrato54();
    suMes();
    alternar();
    gastado();
    mutantes("m",Driver::gastado,"lo gastado y lo que queda");
    apk73();
    vacio();
    System.out.println("PASS al pagar no se pierde la cifra: límite sin subir y puente lento, en el mes y en Mi ciclo, sin sumar dos veces; sin foto o si nube y móvil no cuadran, «—»");
    mutantes("x",Driver::vacio,"cuándo se suma un pago");
    for(int code:new int[]{52,53,54}) for(boolean v2:new boolean[]{false,true}) secuencia(code,v2);
    System.out.println("PASS secuencia del dueño (aviso → abrir → pagar cerrada → abrir) en APK 52, 53 y 54 con servidor legacy y v2");
    heredadoLleno();
  }
}
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aely-widget-puente-'));
try {
  const fuentes=[];
  const escribir=(rel,texto)=>{ const f=path.join(dir,rel); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,texto); fuentes.push(f); };
  escribir('fx/Fx.java',FX); escribir('Driver.java',DRIVER);
  const montar=(code,paquete,fuente)=>{
    escribir(paquete+'/Harness.java',arnes(code,paquete,fuente));
    // La telemetría del widget (WidgetDiag) nació después de las APK 52/53: solo la compila
    // quien la tiene, si no el arnés del árbol actual no compila (i309c-test, 21/12).
    for(const pure of ['WidgetSnapshotArbiter','WidgetPeriod'].concat(code>=54?['WidgetDiag']:[]))
      escribir(paquete+'/'+pure+'.java',fuente(pure).replace('package com.micartera.app;','package '+paquete+';'));
  };
  for(const code of [52,53,54,73]) montar(code,'v'+code,nombre=>show(REFS[code],nativeDir+nombre+'.java'));
  for(const [letra,grupo] of [['m',MUTANTES],['x',MUTANTES_VACIO]]) grupo.forEach(([fichero,texto,cambio],n)=>montar(54,letra+n,nombre=>{
    const src=show(null,nativeDir+nombre+'.java'); return nombre===fichero?muta(src,texto,cambio):src;
  }));
  fs.writeFileSync(path.join(dir,'datos.json'),JSON.stringify(datos));
  const jdk=process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin'):'C:/Program Files/Android/Android Studio/jbr/bin';
  for(const [name,args] of [['javac',['-encoding','UTF-8','-nowarn','-d',path.join(dir,'out'),...fuentes]],
      ['java',['-Dfile.encoding=UTF-8','-Dstdout.encoding=UTF-8','-Dstderr.encoding=UTF-8','-cp',path.join(dir,'out'),'Driver',path.join(dir,'datos.json')]]]) {
    const executable=path.join(jdk,name+(process.platform==='win32'?'.exe':''));
    const r=spawnSync(fs.existsSync(executable)?executable:name,args,{encoding:'utf8',cwd:root});
    process.stdout.write(r.stdout||'');
    assert.equal(r.status,0,String(r.error||r.stderr||r.stdout));
  }
} finally { fs.rmSync(dir,{recursive:true,force:true}); }

// ── WEB: qué manda a cada APK ─────────────────────────────────────────────────────────────────
const opciones=clave=>JSON.parse(datos.fotos[clave]).options;
assert.equal(await negociado({}),false,'sin widgetContract (APK 51) sigue el payload mensual histórico');
assert.equal(await negociado(apk(53,1)),false,'un contrato anterior al 2 no se trata como v2');
assert.deepEqual([W[52],W[53],W[54]],[52,53,54],'la negociación guarda qué APK es, y sigue siendo «sí» para el contrato');
const sinVersion=apk(53); sinVersion.appInfo=async()=>{ throw new Error('sin PackageManager'); };
assert.equal(await negociado(sinVersion),true,'si la APK no dice su versión se manda el contrato completo, no se degrada a legacy');
sinVersion.appInfo=async()=>undefined;
assert.equal(await negociado(sinVersion),true,'una respuesta vacía de la APK tampoco degrada el contrato');
for(const h of [0,2,3]) for(const m of ['sin','marca'])
  assert.deepEqual(opciones('nueva/52/'+h+'/'+m),opciones('w115/52/'+h+'/'+m),'APK 52: ni un campo cambia respecto a la web 115');
for(const h of [0,2,3]) assert.deepEqual(opciones('nueva/52/'+h+'/sin'),opciones('w111/52/'+h+'/sin'),'APK52: payload igual a producción111, sin beginWidgetRead en ese nativo');
const p53=opciones('nueva/53/2/marca'), p54=opciones('nueva/54/2/marca');
assert.equal(p53.periodStart,ciclo+0.5,'APK 53 en ciclo: el inicio viaja con medio milisegundo para llegar como Double');
assert.match(datos.fotos['nueva/53/2/marca'],new RegExp('"periodStart":'+ciclo+'\\.5[,}]'),'y así sale en el texto JSON del puente');
assert.equal(Math.trunc(p53.periodStart),ciclo,'que el nativo trunca al milisegundo exacto del ciclo');
assert.deepEqual(Object.assign({},p53,{periodStart:ciclo}),p54,'APK 53: el resto del contrato es el completo, marca incluida');
assert.equal(p54.periodStart,ciclo,'APK 54: entero exacto'); assert.equal(p54.readGeneration,'@GEN@'); assert.equal(p54.nativeCut,'@CUT@');
cli.Date=class extends RealDate {static now(){return nowMs;}};
const mes53=foto('nueva',W[53],0,true,false).data;
cli.Date=RealDate;
assert.equal(mes53.periodKind,'mes'); assert.ok(Number.isInteger(mes53.periodStart),'APK 53 en mes natural no cambia: ya funcionaba con el día 1');
console.log('PASS web: negociación 51/52/53/54 y payload por APK (52 intacta, 53 con inicio Double, 54 contrato completo)');
