/* CARTERA COMPARTIDA, LO QUE QUEDABA DE p2b (p2c, 03/12/2026; docs/ios/CARTERA-COMPARTIDA.md §9).
   - Medio 1: el «falla cerrado» de `datosMiDueno` (invitada sin caché + RPC caída = null) solo vivía
     en el valor de retorno y nadie lo miraba: las escrituras seguían yendo a la cartera propia. Ahora
     con el dueño sin saber NO se escribe ni el estado ni los gastos, y la App lo pregunta al entrar.
   - Medio 2: `help-assistant` no lleva datos de nadie: como `prices`, sin `x-aely-datos` (así no
     depende de redesplegarla con el CORS nuevo).
   - 4b: el estado de MyInvestor es el de la CARTERA (la función guarda el enlace con el uid de datos).
   - Quien no comparte: una RPC al entrar y nada más; ni cabecera ni escrituras de más. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {extractPureLogicSource,createLogicSandbox} from '../scripts/load-pure-logic.mjs';

const SRC=extractPureLogicSource(fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const APP=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8');
const TIT='11111111-1111-4111-8111-111111111111',INV='22222222-2222-4222-8222-222222222222';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=sub=>b64({alg:'HS256'})+'.'+b64({sub,role:'authenticated'})+'.firma';

// Supabase falso mínimo (mismo patrón que datos-delegados-cliente): RLS «peor posible» y todo por el fetch del cliente.
function montar({yo=INV,dueno=TIT,rpc='ok'}={}){
  const mem=new Map(),storage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>{mem.set(k,String(v));},removeItem:k=>{mem.delete(k);}};
  const filas={app_state:[{user_id:TIT,data:{},updated_at:'r-tit'},{user_id:INV,data:{},updated_at:'r-inv'}],expenses:[],
    myinvestor_links:[{user_id:TIT,status:'active'}]};
  const peticiones=[],escrituras=[],llamadasRpc=[],lecturas=[];let opts=null;const est={rpc};
  const sesion={user:{id:yo},access_token:jwt(yo),expires_at:Math.floor(Date.now()/1000)+3600};
  const realFetch=async(url,init)=>{const h={};new Headers(init&&init.headers).forEach((v,k)=>{h[k]=v;});peticiones.push({url:String(url),headers:h});return new Response('{}',{status:200});};
  async function viaFetch(url){
    await opts.global.fetch(url,{method:'GET',headers:new Headers({apikey:'anon',Authorization:'Bearer '+sesion.access_token})});
    return peticiones[peticiones.length-1].headers['x-aely-datos']||'';
  }
  function q(tabla){
    const st={filtros:[],op:'select',fila:null};
    const b={select(){return b;},order(){return b;},limit(){return b;},lt(){return b;},in(c,v){st.filtros.push([c,v,'in']);return b;},
      eq(c,v){st.filtros.push([c,v]);return b;},insert(f){st.op='insert';st.fila=f;return b;},upsert(f){st.op='upsert';st.fila=f;return b;},
      update(f){st.op='update';st.fila=f;return b;},delete(){st.op='delete';return b;},
      async run(){
        const cab=await viaFetch('https://x/rest/v1/'+tabla);
        if(st.op!=='select'){escrituras.push({tabla,op:st.op,fila:st.fila,cab});return {data:[Object.assign({updated_at:'r-nueva',id:'aaaaaaaa-0000-4000-8000-00000000000f'},st.fila)],error:null};}
        lecturas.push({tabla,filtros:st.filtros,cab});
        let rows=filas[tabla].filter(r=>r.user_id===yo||(cab===dueno&&r.user_id===dueno));
        for(const [c,v,k] of st.filtros) rows=rows.filter(r=>k==='in'?v.includes(r[c]):r[c]===v);
        return {data:rows,error:null};
      },
      async maybeSingle(){const r=await b.run();return {data:r.data[0]||null,error:null};},
      async single(){const r=await b.run();return {data:r.data[0]||null,error:null};},
      then(ok,ko){return b.run().then(ok,ko);}};
    return b;
  }
  const sb={
    auth:{signOut:async()=>{},getSession:async()=>({data:{session:sesion},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
    from:q,
    async rpc(nombre){
      llamadasRpc.push(nombre);
      if(est.rpc==='sin-funcion') return {data:null,error:{code:'PGRST202',message:'Could not find the function'}};
      if(est.rpc==='500') return {data:null,error:{code:'XX000',status:500,message:'caida'}};
      if(nombre==='datos_mi_dueno') return {data:dueno,error:null};
      return {data:{ok:true},error:null};
    },
    functions:{invoke:async()=>({data:{ok:true},error:null})},
  };
  const win={localStorage:storage,matchMedia:()=>({matches:false}),addEventListener(){},dispatchEvent(){},__mcApplyUpdate(){},
    supabase:{createClient(u,k,o){opts=o;return sb;}}};
  const c=createLogicSandbox({window:win,localStorage:storage,sessionStorage:storage,fetch:realFetch,Headers,atob,AbortController});
  vm.runInNewContext(SRC,c,{filename:'pure-logic'});
  return {c,cloud:vm.runInContext("cloud",c),peticiones,escrituras,llamadasRpc,lecturas,storage,est};
}
const gasto={date:'2026-12-03',amount:-5,merchant:'Pan',category:'comida'};

test('medio 1: invitada sin caché y RPC caída: ni estado ni gastos van a su cartera propia',async()=>{
  const m=montar({rpc:'500'});
  assert.equal(await m.cloud.datosMiDueno(),null);
  assert.equal(await m.cloud.pushState(INV,{accounts:[],_historyOwner:INV},'r-inv'),null,'el estado no sube');
  assert.equal(await m.cloud.addExpense(gasto),null,'el gasto no sube');
  assert.equal(await m.cloud.backupState(INV,{accounts:[]}),null,'ni la copia del día');
  assert.equal(m.escrituras.length,0,'cero escrituras con el dueño sin saber');
  // Vuelve la red: se sabe el dueño y se escribe en SU cartera, con cabecera.
  m.est.rpc='ok';
  assert.equal(await m.cloud.datosMiDueno(),TIT);
  const r=await m.cloud.pushState(TIT,{accounts:[],_historyOwner:TIT},'r-tit');
  assert.ok(r&&r.updated_at,'ya sabido, sube');
  assert.deepEqual(m.escrituras.map(e=>[e.tabla,e.cab]),[['app_state',TIT]]);
});

test('medio 1: lo ya confirmado vale sin red (no bloquea a quien ya sabía de quién es)',async()=>{
  const m=montar({rpc:'ok'});
  assert.equal(await m.cloud.datosMiDueno(),TIT);
  m.est.rpc='500';
  assert.equal(await m.cloud.datosMiDueno(),TIT,'túnel: sigue con lo sabido');
  assert.ok(await m.cloud.pushState(TIT,{accounts:[],_historyOwner:TIT},'r-tit'));
});

test('quien no comparte: una sola RPC, sin cabecera y escrituras normales',async()=>{
  const m=montar({yo:INV,rpc:'sin-funcion'});
  assert.equal(await m.cloud.datosMiDueno(),INV);
  assert.ok(await m.cloud.pushState(INV,{accounts:[],_historyOwner:INV},'r-inv'));
  assert.equal(m.llamadasRpc.length,1);
  assert.equal(m.peticiones.filter(p=>'x-aely-datos' in p.headers).length,0,'nunca cabecera');
  assert.equal(m.escrituras.length,1);
});

test('medio 2: help-assistant no recibe x-aely-datos (como prices); las de datos sí',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  const h={Authorization:'Bearer '+jwt(INV)};
  for(const u of ['https://x.supabase.co/functions/v1/help-assistant','https://x.supabase.co/functions/v1/help-assistant?a=1']){
    await m.c.mcDatosFetch(u,{method:'POST',headers:h});
    assert.ok(!('x-aely-datos' in m.peticiones.at(-1).headers),u+' sin cabecera');
  }
  await m.c.mcDatosFetch('https://x.supabase.co/functions/v1/help-assistant-x',{method:'POST',headers:h});
  assert.equal(m.peticiones.at(-1).headers['x-aely-datos'],TIT,'otro nombre que empieza igual sí la lleva');
});

test('4b: el estado de MyInvestor es el de la cartera (uid de datos); quien no comparte, el suyo',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  const r=await m.cloud.myinvestorStatus();
  assert.deepEqual(m.lecturas.at(-1).filtros,[['user_id',TIT]]);
  assert.equal(r&&r.status,'active','la invitada ve el enlace del titular');
  const solo=montar({yo:TIT,dueno:TIT,rpc:'sin-funcion'});
  await solo.cloud.datosMiDueno();
  await solo.cloud.myinvestorStatus();
  assert.deepEqual(solo.lecturas.at(-1).filtros,[['user_id',TIT]]);
  assert.equal(solo.lecturas.at(-1).cab,'');
});

test('4c/medio 1 en la App: pregunta el dueño al entrar y sube con el uid de DATOS',()=>{
  assert.match(APP,/cloud\.datosMiDueno\(\)/,'la App no pregunta nunca de quién son los datos');
  assert.match(APP,/const du=cloud\.datosUid\?cloud\.datosUid\(sessionRef\.current\):u;[^]{0,1600}?return cloud\.pushState\(du,/,'pushState debe recibir el uid de datos (si no, la invitada choca con ob_confirmed_owner)');
  assert.match(APP,/baseObj\._historyOwner=du;/,'_historyOwner es el dueño de los datos, no la identidad');
  assert.match(APP,/if\(cloud\.datosDudoso&&cloud\.datosDudoso\(u\)\)return;/,'con el dueño sin saber no se baja ni se da la lectura por lista');
});

test('p2d: invitada de X y X sin fila: su cartera propia no se crea en la fila de X (falla cerrado)',async()=>{
  const m=montar();
  assert.equal(await m.cloud.datosMiDueno(),TIT);
  // Sin revisión de X (no hay fila que leer) solo cabría un INSERT a su nombre con lo de este móvil.
  assert.equal(await m.cloud.pushState(TIT,{accounts:[{id:'mia',value:1}]},null),null,'no se crea la fila del titular');
  assert.equal(m.escrituras.length,0,'ninguna escritura en la cartera de X');
  // Con la fila de X ya leída (CAS con su revisión) sí escribe: es la cartera compartida de verdad.
  assert.ok(await m.cloud.pushState(TIT,{accounts:[],_historyOwner:TIT},'r-tit'));
  // Quien no comparte sí crea la suya la primera vez, como siempre.
  const solo=montar({yo:INV,dueno:INV,rpc:'sin-funcion'});
  assert.equal(await solo.cloud.datosMiDueno(),INV);
  assert.ok(await solo.cloud.pushState(INV,{accounts:[]},null),'la primera subida propia sigue');
  assert.equal(solo.escrituras.filter(e=>e.op==='insert').length,1);
});
