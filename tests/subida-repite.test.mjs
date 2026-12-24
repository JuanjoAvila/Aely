/* REPETIR UNA SUBIDA QUE FALLÓ (23/12/2026, #1106). Aquí lo puro: cuánto se espera y qué es un NO del
   servidor. El recorrido entero, con la nube y los dos móviles: e2e/subida-limite.spec.mjs. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadPureLogicFromFile} from '../scripts/load-pure-logic.mjs';

const c=loadPureLogicFromFile();

test('sin red: 5, 10, 20 s… y nunca más de 5 min',()=>{
  assert.equal([1,2,3,4].map(n=>c.subidaEspera(n,0)).join(),'5000,10000,20000,40000');
  for(const n of [7,8,50,1e6]) assert.equal(c.subidaEspera(n,0),300000,String(n));
});

test('un NO del servidor: tres repeticiones, y después 5 s como poco entre pruebas',()=>{
  assert.equal([1,2,3,4,5].map(n=>c.subidaEspera(n,n)).join(),'5000,10000,20000,5000,5000');
});

test('qué es un NO y qué es un corte',()=>{
  // supabase-js devuelve el corte de red como un objeto con `code` vacío.
  assert.equal(c.subidaRechazada({code:'',message:'TypeError: Failed to fetch'}),false);
  assert.equal(c.subidaRechazada(new TypeError('Failed to fetch')),false);
  assert.equal(c.subidaRechazada(null),false);
  assert.equal(c.subidaRechazada({code:'42501',message:'permission denied'}),true);
  // Las guardas propias de `pushState`: repetir lo mismo da lo mismo.
  for(const m of ['state_owner','ob_confirmed_owner','ob_confirmed_merge','ob_absorbed_owner'])
    assert.equal(c.subidaRechazada(new Error(m)),true,m);
});

/* ESCONDER Y VOLVER NO ES RED NUEVA (23/12/2026). Con la red cortada, diez idas y vueltas en 2 s lanzaban 21
   intentos: cada una se saltaba la espera. Se ejecutan los dos efectos reales de App, con reloj propio y los
   tres avisos de Android (visibilitychange, Capacitor y pagehide) entrando por sus oyentes. */
const app=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8').replaceAll('\r\n','\n');
const trozo=(desde,hasta)=>{const i=app.indexOf('  useEffect(function(){',app.indexOf(desde)),j=app.indexOf(hasta,i);assert.ok(i>0&&j>i,desde);return app.slice(i,j+hasta.length);};
const SUBE=trozo('const uploadState=cloudUploadState.current;','},[uploadState,uid]);'),AVISA=trozo('// Aparte y por cuenta:','},[uid]);');
const calla=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const NO={code:'42501',message:'permission denied'};
function movil(){
  let ahora=0,desfase=0,id=0,suelta;const relojes=new Map(),oyentes={},app_=[],intentos=[];
  const oye=(n,f)=>(oyentes[n]=oyentes[n]||[]).push(f),calla_=(n,f)=>{oyentes[n]=(oyentes[n]||[]).filter(x=>x!==f);};
  const h={red:'corte',intentos,relojes,suelta:()=>suelta()};
  const g={uid:'A',Date:{now:()=>1e12+ahora+desfase},document:{visibilityState:'visible',addEventListener:oye,removeEventListener:calla_},
    window:{addEventListener:oye,removeEventListener:calla_,Capacitor:{Plugins:{App:{addListener:(n,f)=>{app_.push(f);return Promise.resolve({remove(){}});}}}}},
    stateRef:{current:null},sessionRef:{current:{user:{id:'A'}}},obAbsorbedWriteBlocked:{current:false},cloudPullRef:{current:null},
    cloudPushPendingRef:{current:false},subidaRef:{current:null},subidaVuelo:{current:null},mcSandboxTransition:()=>false,
    showToast:()=>{},t:x=>x,syncFromCloud:()=>{},subidaEspera:c.subidaEspera,subidaRechazada:c.subidaRechazada,
    setTimeout:(fn,ms)=>{relojes.set(++id,{at:ahora+(ms||0),fn});return id;},clearTimeout:x=>relojes.delete(x),
    pushAppState:(u,s)=>{intentos.push([ahora,s.budget]);
      return h.red==='retiene'?new Promise((ok,no)=>{suelta=()=>h.red==='corte'?no(new TypeError('Failed to fetch')):ok({updated_at:'r'});}):h.red==='corte'?Promise.reject(new TypeError('Failed to fetch')):h.red==='no'?Promise.reject(NO):Promise.resolve({updated_at:'r'});}};
  h.g=g;vm.createContext(g);
  const corre=src=>{let fin;g.useEffect=f=>{fin=f();};vm.runInContext('(function(){'+src+'})()',g);return fin;};
  let quita;h.cambia=budget=>{if(quita)quita();g.stateRef.current=g.uploadState={budget};quita=corre(SUBE);};
  h.cambia(550);corre(AVISA);
  h.hasta=async t=>{for(let v=0;;v++){assert.ok(v<2000,'reintentos sin fin');const n=[...relojes].filter(x=>x[1].at<=t).sort((a,b)=>a[1].at-b[1].at)[0];if(!n)break;ahora=n[1].at;relojes.delete(n[0]);n[1].fn();await calla();}ahora=t;};
  h.pasa=ms=>h.hasta(ahora+ms);h.atrasa=ms=>{desfase-=ms;};
  const da=async n=>{(oyentes[n]||[]).slice().forEach(f=>f());await calla();},cap=async v=>{app_.forEach(f=>f({isActive:v}));await calla();};
  h.online=()=>da('online');
  h.esconde=async()=>{await cap(false);g.document.visibilityState='hidden';await da('visibilitychange');await da('pagehide');};
  h.vuelve=async()=>{await cap(true);g.document.visibilityState='visible';await da('visibilitychange');};   // Capacitor llega antes que la página
  h.idas=async(n,ms=100)=>{for(let i=0;i<n;i++){await h.esconde();await h.pasa(ms);await h.vuelve();await h.pasa(ms);}};
  h.horas=()=>intentos.map(x=>x[0]);
  return h;
}

test('sin red, diez idas y vueltas no añaden ni un intento, y el siguiente conserva su hora',async()=>{
  const h=movil();await h.hasta(1300);await h.idas(10);
  assert.deepEqual(h.horas(),[1200]);assert.equal(h.relojes.size,1);
  await h.hasta(6199);assert.equal(h.intentos.length,1);
  await h.hasta(6200);assert.deepEqual(h.horas(),[1200,6200]);
});

test('sin red y sin parar de entrar y salir un minuto: los mismos intentos que sin tocarla',async()=>{
  const quieta=movil();await quieta.hasta(61300);
  const h=movil();await h.hasta(1300);await h.idas(300);
  assert.deepEqual(quieta.horas(),[1200,6200,16200,36200]);
  assert.equal(h.intentos.length,4);
  h.horas().forEach((x,i)=>assert.ok(x>=quieta.horas()[i]&&x-quieta.horas()[i]<=500,String(h.horas())));
});

test('escondida no se insiste; al volver, si ya tocaba sale al momento, y si no, a su hora',async()=>{
  const h=movil();await h.hasta(1300);await h.esconde();await h.hasta(60000);
  assert.deepEqual(h.horas(),[1200]);h.red='';await h.vuelve();await h.pasa(0);
  assert.deepEqual(h.horas(),[1200,60000]);await h.pasa(600000);assert.equal(h.intentos.length,2);
  const p=movil();await p.hasta(1300);await p.esconde();await p.hasta(3000);p.red='';await p.vuelve();
  await p.pasa(600000);assert.deepEqual(p.horas(),[1200,6200]);
});

test('la red vuelve sin avisar: sube sola a su hora y calla',async()=>{
  const h=movil();await h.hasta(7000);h.red='';await h.pasa(600000);
  assert.deepEqual(h.horas(),[1200,6200,16200]);assert.equal(h.relojes.size,0);
});

test('el aviso real de red sí lo adelanta, también si llega con la app escondida',async()=>{
  const h=movil();await h.hasta(17000);h.red='';await h.online();await h.pasa(1000);
  assert.deepEqual(h.horas(),[1200,6200,16200,18000]);
  const o=movil();await o.hasta(17000);await o.esconde();o.red='';await o.online();await o.pasa(5000);
  assert.equal(o.intentos.length,3);await o.vuelve();await o.pasa(0);
  assert.deepEqual(o.horas(),[1200,6200,16200,22000]);await o.pasa(600000);assert.equal(o.intentos.length,4);
});

test('esconder con un cambio sin subir: a la primera y una sola vez con los tres avisos, llegue o falle',async()=>{
  for(const red of ['','corte','no']){
    const h=movil();h.red=red;await h.hasta(300);await h.esconde();
    assert.deepEqual(h.horas(),[300],red);await h.pasa(100);await h.vuelve();await h.pasa(0);assert.deepEqual(h.horas(),[300],red);
  }
});

test('otro cambio mientras espera: sube el nuevo, y el reintento del viejo no sale',async()=>{
  const h=movil();await h.hasta(3000);h.cambia(600);await h.pasa(100);await h.esconde();
  assert.deepEqual(h.intentos,[[1200,550],[3100,600]]);
  await h.hasta(3200);h.red='';await h.vuelve();await h.pasa(600000);
  assert.deepEqual(h.intentos,[[1200,550],[3100,600],[8100,600]]);
});

test('con otro envío en vuelo se espera a su acuse; si se pierde, el cambio nuevo sale una vez',async()=>{
  const h=movil();h.red='retiene';await h.hasta(1200);h.cambia(600);await h.pasa(100);await h.esconde();
  assert.deepEqual(h.intentos,[[1200,550]]);h.red='corte';h.suelta();await calla();
  assert.deepEqual(h.intentos,[[1200,550],[1300,600]]);await h.idas(10);assert.equal(h.intentos.length,2);
});

test('rechazo del servidor: cuatro y para; luego uno por vuelta, no por aviso, y nunca a menos de 5 s',async()=>{
  const h=movil();h.red='no';await h.hasta(1300);await h.idas(10);assert.equal(h.intentos.length,1);
  await h.hasta(200000);assert.equal(h.intentos.length,4);
  for(let n=5;n<8;n++){await h.esconde();assert.equal(h.intentos.length,n-1);await h.pasa(100);await h.vuelve();await h.pasa(20000);assert.equal(h.intentos.length,n);}
  await h.online();await h.pasa(20000);assert.equal(h.intentos.length,7);
  await h.idas(10);await h.pasa(20000);assert.ok(h.intentos.length<=9,String(h.horas()));
});

test('cola del banco dudosa: cero subidas, también al esconder y al volver',async()=>{
  const h=movil();h.g.obAbsorbedWriteBlocked.current=true;await h.hasta(600);await h.idas(10);await h.online();await h.pasa(600000);
  assert.equal(h.intentos.length,0);
  const f=movil();await f.hasta(1300);f.g.obAbsorbedWriteBlocked.current=true;await f.idas(10);await f.online();await f.pasa(600000);
  assert.equal(f.intentos.length,1);f.g.obAbsorbedWriteBlocked.current=false;f.red='';await f.esconde();await f.vuelve();await f.pasa(0);
  assert.equal(f.intentos.length,2,'el bloqueo no se come el reintento');
});

test('si el reloj del aparato se atrasa, no se espera de más',async()=>{
  const h=movil();await h.hasta(1300);h.atrasa(3600000);h.red='';await h.idas(1);await h.pasa(5000);
  assert.equal(h.intentos.length,2);
});

test('un rechazo no se adelanta con el aviso de red: conserva su hora',async()=>{
  const h=movil();h.red='no';await h.hasta(1300);
  for(let i=0;i<5;i++){await h.online();await h.pasa(100);}
  await h.hasta(60000);assert.deepEqual(h.horas(),[1200,6200,16200,36200]);
});

test('con una lectura en vuelo el reintento espera a que acabe, y sale una vez',async()=>{
  const h=movil();await h.hasta(1300);h.red='';h.g.cloudPullRef.current=Promise.resolve();
  await h.hasta(8500);assert.deepEqual(h.horas(),[1200]);
  h.g.cloudPullRef.current=null;await h.pasa(1000);assert.equal(h.intentos.length,2);
  await h.pasa(600000);assert.equal(h.intentos.length,2);
});
