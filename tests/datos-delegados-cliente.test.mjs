/* CARTERA COMPARTIDA CON DOS CORREOS, LADO CLIENTE (P2 de docs/ios/CARTERA-COMPARTIDA.md, 03/12/2026).
   El invitado entra con SU correo y trabaja sobre las filas del titular: `mcDataUid(session)` dice de
   quién son los datos y el `fetch` del cliente añade `x-aely-datos` cuando no son los propios. Aquí
   un Supabase falso cuya RLS es la PEOR posible (la delegada sin la restrictiva: el miembro con
   cabecera ve lo suyo Y lo del titular), para fijar que el cliente filtra igual y no mezcla.
   Sin la RPC `datos_mi_dueno` (producción hasta aplicar 0035) todo sigue como hoy (R8, R9). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {extractPureLogicSource,createLogicSandbox} from '../scripts/load-pure-logic.mjs';

const SRC=extractPureLogicSource(fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
// Identidades sintéticas: titular, invitada y una tercera ajena.
const TIT='11111111-1111-4111-8111-111111111111',INV='22222222-2222-4222-8222-222222222222',AJENA='33333333-3333-4333-8333-333333333333';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=sub=>b64({alg:'HS256'})+'.'+b64({sub,role:'authenticated'})+'.firma';

function montar({yo=INV,dueno=TIT,rpc='ok',pruebas=false,invoke=null}={}){
  const mem=new Map(pruebas?[['_mcSandbox','1']]:[]),storage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>{mem.set(k,String(v));},removeItem:k=>{mem.delete(k);}};
  const filas={
    app_state:[{user_id:TIT,data:{quien:'titular'},updated_at:'r-tit'},{user_id:INV,data:{quien:'invitada'},updated_at:'r-inv'}],
    expenses:[{id:'aaaaaaaa-0000-4000-8000-000000000001',user_id:TIT,fecha:'2026-12-01',importe:-10,comercio:'Pan'},
      {id:'aaaaaaaa-0000-4000-8000-000000000002',user_id:INV,fecha:'2026-12-02',importe:-20,comercio:'Leche'}],
    bank_links:[{user_id:TIT,aspsp_name:'Banco T'},{user_id:INV,aspsp_name:'Banco I'}],
  };
  const peticiones=[],escrituras=[];let opts=null;
  const sesion={user:{id:yo},access_token:jwt(yo),expires_at:Math.floor(Date.now()/1000)+3600};
  // Toda lectura/escritura pasa por el fetch que el cliente le dio a createClient, como en supabase-js.
  async function viaFetch(url){
    const headers=new Headers({apikey:'anon',Authorization:'Bearer '+sesion.access_token});
    const f=opts&&opts.global&&opts.global.fetch;
    if(f) await f(url,{method:'GET',headers}); else await realFetch(url,{headers});
    return peticiones[peticiones.length-1].headers['x-aely-datos']||'';
  }
  const realFetch=async(url,init)=>{
    const h={};new Headers(init&&init.headers).forEach((v,k)=>{h[k]=v;});
    peticiones.push({url:String(url),headers:h});
    return new Response('{}',{status:200});
  };
  // RLS falsa: sin cabecera, lo propio; con cabecera del titular y siendo miembro, lo propio Y lo suyo.
  const visible=(tabla,cab)=>filas[tabla].filter(r=>r.user_id===yo||(cab===dueno&&yo!==dueno&&r.user_id===dueno));
  function q(tabla){
    const st={tabla,filtros:[],op:'select',fila:null};
    const b={
      select(){return b;},order(){return b;},limit(){return b;},lt(c,v){st.filtros.push([c,v,'lt']);return b;},
      eq(c,v){st.filtros.push([c,v]);return b;},in(c,v){st.filtros.push([c,v,'in']);return b;},
      insert(f){st.op='insert';st.fila=f;return b;},upsert(f,o){st.op='upsert';st.fila=f;st.opts=o||null;return b;},
      update(f){st.op='update';st.fila=f;return b;},delete(){st.op='delete';return b;},
      async run(){
        const cab=await viaFetch('https://x/rest/v1/'+tabla);
        if(st.op!=='select'){escrituras.push({tabla,op:st.op,fila:st.fila,filtros:st.filtros,cab,opts:st.opts||null});
          return {data:[Object.assign({updated_at:'r-nueva',id:'aaaaaaaa-0000-4000-8000-00000000000f'},st.fila)],error:null};}
        let rows=visible(tabla,cab);
        for(const [c,v,k] of st.filtros) rows=rows.filter(r=>k==='in'?v.includes(r[c]):k==='lt'?r[c]<v:r[c]===v);
        return {data:rows,error:null};
      },
      async maybeSingle(){const r=await b.run();if(r.data.length>1)return {data:null,error:{code:'PGRST116',message:'varias filas'}};return {data:r.data[0]||null,error:null};},
      then(ok,ko){return b.run().then(ok,ko);},
    };
    return b;
  }
  const llamadasRpc=[],salidas=[];
  const sb={
    auth:{signOut:async()=>{salidas.push(1);},getSession:async()=>({data:{session:sesion},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
    from:q,
    async rpc(nombre,args){
      llamadasRpc.push(nombre);
      if(rpc==='sin-funcion') return {data:null,error:{code:'PGRST202',message:'Could not find the function'}};
      if(rpc==='sin-red') throw new TypeError('Failed to fetch');
      if(rpc==='500') return {data:null,error:{code:'XX000',status:500,message:'caida'}};
      if(nombre==='datos_mi_dueno') return {data:dueno,error:null};
      return {data:{ok:true},error:null};
    },
    functions:{invoke:async(n,o)=>invoke?invoke(n,o):({data:{ok:true},error:null})},
  };
  const win={localStorage:storage,matchMedia:()=>({matches:false}),addEventListener(){},dispatchEvent(){},__mcApplyUpdate(){},
    supabase:{createClient(u,k,o){opts=o;return sb;}}};
  const c=createLogicSandbox({window:win,localStorage:storage,sessionStorage:storage,fetch:realFetch,Headers,atob,AbortController});
  vm.runInNewContext(SRC,c,{filename:'pure-logic'});
  return {c,salidas,cloud:vm.runInContext("cloud",c),sesion,peticiones,escrituras,llamadasRpc,storage,setYo(id){yo=id;sesion.user={id};sesion.access_token=jwt(id);}};
}

test('sin uid de datos el pull de una invitada con cabecera mezclaría: con mcDataUid solo sale la del titular',async()=>{
  const m=montar();
  assert.equal(typeof m.c.mcDataUid,'function','falta mcDataUid en 00-core');
  assert.equal(m.c.mcDataUid(m.sesion),INV,'sin preguntar al servidor, los datos son los propios');
  const r=await m.cloud.datosMiDueno();
  assert.equal(r,TIT);
  assert.equal(m.c.mcDataUid(m.sesion),TIT);
  const st=await m.cloud.pullState();
  assert.equal(st.data.quien,'titular');
  assert.equal(await m.cloud.peekStateRevision(),'r-tit');
  const gastos=await m.cloud.pullExpenses();
  assert.deepEqual([...gastos.map(g=>g.user_id)],[TIT]);
  assert.deepEqual([...(await m.cloud.bankLinks()).map(l=>l.aspsp_name)],['Banco T']);
  assert.ok(m.peticiones.length>0&&m.peticiones.filter(p=>p.url.includes('/rest/v1/')).every(p=>p.headers['x-aely-datos']===TIT),'toda lectura lleva la cabecera del titular');
});

test('la invitada escribe en la cartera del titular y la comprobación de dueño la deja',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  const r=await m.cloud.pushState(TIT,{accounts:[]},'r-tit');
  assert.ok(r&&r.updated_at&&!r.conflict,'sube con CAS sobre la fila del titular');
  const w=m.escrituras.find(e=>e.tabla==='app_state');
  assert.equal(w.fila.user_id,TIT);assert.equal(w.cab,TIT);
  assert.ok(w.filtros.some(([k,v])=>k==='user_id'&&v===TIT));
  await assert.rejects(m.cloud.pushState(INV,{accounts:[]},'r-inv'),/ob_confirmed_owner/,'ya no sube a la suya propia');
  await m.cloud.addExpense({date:'2026-12-03',amount:-5,merchant:'Fruta',category:'super'});
  const g=m.escrituras.find(e=>e.tabla==='expenses');
  assert.equal(g.fila.user_id,TIT);assert.equal(g.cab,TIT);
});

test('R8: sin la RPC (o un móvil viejo) todo es como hoy: sin cabecera, lo suyo y ninguna escritura al titular',async()=>{
  const m=montar({rpc:'sin-funcion'});
  assert.equal(await m.cloud.datosMiDueno(),INV);
  assert.equal(m.c.mcDataUid(m.sesion),INV);
  assert.equal((await m.cloud.pullState()).data.quien,'invitada');
  assert.deepEqual([...(await m.cloud.pullExpenses()).map(g=>g.user_id)],[INV]);
  await m.cloud.pushState(INV,{accounts:[]},'r-inv');
  await m.cloud.addExpense({date:'2026-12-03',amount:-5,merchant:'Fruta',category:'super'});
  assert.ok(m.escrituras.length>=2);
  assert.ok(m.escrituras.every(e=>e.fila.user_id!==TIT&&e.filtros.every(([,v])=>v!==TIT)),'cero escrituras con el uid del titular');
  assert.ok(m.peticiones.every(p=>!('x-aely-datos' in p.headers)),'nunca manda la cabecera');
});

test('sin red se queda con lo último sabido; expulsada vuelve a lo suyo',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  const sinRed=montar({rpc:'sin-red'});
  // Mismo almacenamiento que el móvil que ya lo sabía: copia la caché y pregunta sin red.
  for(const k of ['mc_datos_dueno']) if(m.storage.getItem(k)!=null) sinRed.storage.setItem(k,m.storage.getItem(k));
  assert.equal(sinRed.c.mcDataUid(sinRed.sesion),TIT,'la caché vale sin red');
  assert.equal(await sinRed.cloud.datosMiDueno(),TIT);
  assert.equal(sinRed.c.mcDataUid(sinRed.sesion),TIT,'un fallo de red no la borra');
  const fuera=montar({dueno:INV});
  fuera.storage.setItem('mc_datos_dueno',m.storage.getItem('mc_datos_dueno'));
  assert.equal(fuera.c.mcDataUid(fuera.sesion),TIT);
  assert.equal(await fuera.cloud.datosMiDueno(),INV,'el servidor dice que vuelve a ser suya');
  assert.equal(fuera.c.mcDataUid(fuera.sesion),INV);
});

test('la caché es por identidad: otra sesión en el mismo móvil no hereda ni dueño ni cabecera',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  m.setYo(AJENA);
  assert.equal(m.c.mcDataUid(m.sesion),AJENA);
  assert.equal(m.c.mcDataUid(null),null);
  await m.cloud.pullState();
  const ult=m.peticiones[m.peticiones.length-1];
  assert.ok(!('x-aely-datos' in ult.headers),'la ajena no manda la cabecera de la invitada');
});

test('R9: las RPC que escriben del compartir están en CLOUD_WRITES y en pruebas no tocan la nube',async()=>{
  const m=montar({pruebas:true});
  const escritoras=['createDataInvite','joinDataShare','leaveDataShare','kickDataMember'];
  const lista=vm.runInContext('CLOUD_WRITES',m.c);
  for(const n of escritoras){
    assert.ok(lista.includes(n),n+' en CLOUD_WRITES');
    assert.equal(typeof m.cloud[n],'function',n);
  }
  assert.ok(!lista.includes('datosMiDueno'),'preguntar el dueño es una lectura');
  assert.equal(m.c.mcSandbox(),true);
  for(const n of escritoras) assert.equal(await m.cloud[n]('X'),null);
  assert.equal(m.llamadasRpc.length,0,'modo pruebas: ni una RPC');
});

/* p2b (verif-p2, 03/12/2026): los cuatro medios del núcleo. Cada uno pierde o filtra datos en un
   caso concreto que los tests de arriba no tocaban. */
test('medio 2: invitada sin caché y RPC caída NO recibe su uid propio: falla cerrado (null)',async()=>{
  for(const modo of ['sin-red','500']){
    const m=montar({rpc:modo});
    assert.equal(await m.cloud.datosMiDueno(),null,modo+': sin saber de quién son los datos no se contesta con lo propio');
  }
  // Una vez confirmado lo propio (servidor sin 0035), una caída posterior sí puede contestar con lo sabido.
  const v=montar({rpc:'sin-funcion'});
  assert.equal(await v.cloud.datosMiDueno(),INV);
  const caida=montar({rpc:'sin-red'});
  caida.storage.setItem('mc_datos_dueno',v.storage.getItem('mc_datos_dueno'));
  assert.equal(await caida.cloud.datosMiDueno(),INV,'lo propio ya confirmado vale sin red');
});

test('medio 3: pushState no sube al titular un estado con _historyOwner ajeno',async()=>{
  const m=montar({yo:TIT,dueno:TIT});
  await assert.rejects(m.cloud.pushState(TIT,{accounts:[],_historyOwner:INV},'r-tit'),/state_owner/);
  assert.equal(m.escrituras.filter(e=>e.tabla==='app_state').length,0,'ninguna escritura');
  const r=await m.cloud.pushState(TIT,{accounts:[],_historyOwner:TIT},'r-tit');
  assert.ok(r&&r.updated_at,'con su propio dueño sí sube');
});

test('medio 4: la función prices no recibe x-aely-datos (CORS en producción); el resto sí',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  const h={Authorization:'Bearer '+jwt(INV)};
  await m.c.mcDatosFetch('https://x.supabase.co/functions/v1/prices',{method:'POST',headers:h});
  assert.ok(!('x-aely-datos' in m.peticiones.at(-1).headers),'prices sin cabecera');
  await m.c.mcDatosFetch('https://x.supabase.co/functions/v1/bank-sync',{method:'POST',headers:h});
  assert.equal(m.peticiones.at(-1).headers['x-aely-datos'],TIT,'las demás funciones la llevan');
});

test('menor: la copia diaria de la invitada no falla si el titular ya la hizo hoy (sin UPDATE delegado)',async()=>{
  const m=montar();
  await m.cloud.datosMiDueno();
  await m.cloud.backupState(TIT,{accounts:[]});
  const w=m.escrituras.filter(e=>e.tabla==='state_backups');
  assert.equal(w[0].op,'upsert');
  assert.equal(w[0].opts&&w[0].opts.ignoreDuplicates,true,'insert on conflict do nothing: la delegada no tiene UPDATE');
  assert.ok(!w.some(e=>e.op==='delete'),'ni poda: la delegada no tiene DELETE');
  const t=montar({yo:TIT,dueno:TIT});
  await t.cloud.backupState(TIT,{accounts:[]});
  const wt=t.escrituras.filter(e=>e.tabla==='state_backups');
  assert.ok(!(wt[0].opts&&wt[0].opts.ignoreDuplicates),'el titular sigue reescribiendo la del día');
});

/* P3 de la cartera compartida (lo que P5 dejó al cliente, 03/12/2026). */
const APP=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8');
const COMP=fs.readFileSync(new URL('../src/modules/10-app-components.js',import.meta.url),'utf8');
const AJUSTES=fs.readFileSync(new URL('../src/lazy/ajustes.js',import.meta.url),'utf8');   // el cajón de Ajustes va aparte del index (26/12/2026)
const conCodigo=(st,code)=>({data:null,error:Object.assign(new Error('Edge Function returned a non-2xx status code'),{context:new Response(JSON.stringify({ok:false,error:code}),{status:st})})});

test('P3: la lectura sola de banco manda auto:true (el cupo compartido solo cuenta si lo lleva)',()=>{
  const i=APP.indexOf('cloud.bankSync({recoverGaps:true');
  assert.ok(i>0);
  assert.match(APP.slice(i,i+160),/auto:opts\.auto===true/,'el cuerpo lleva auto cuando la lectura es la automática');
});

test('P3: un 429 auto_cupo es «ya leído»: no pausa hasta mañana y lo dice con su código',async()=>{
  const m=montar({invoke:()=>conCodigo(429,'auto_cupo')});
  await assert.rejects(m.cloud.bankSync({auto:true}),/^Error: auto_cupo$/);
  assert.ok(!m.c.bankAutoLee().pausa,'otro móvil ya leyó: no es un 429 del banco');
  const b=montar({invoke:()=>conCodigo(429,'rate_limit')});
  await assert.rejects(b.cloud.bankSync({auto:true}));
  assert.ok(b.c.bankAutoLee().pausa,'el 429 de verdad sigue pausando');
});

test('P3: borrar la cuenta del titular con miembros (409) avisa con texto propio y no cierra sesión',async()=>{
  const m=montar({yo:TIT,dueno:TIT,invoke:()=>conCodigo(409,'titular_con_miembros')});
  await assert.rejects(m.cloud.deleteAccount('x'),/titular_con_miembros/);
  assert.equal(m.salidas.length,0,'sin borrar no se sale');
  assert.match(AJUSTES,/titular_con_miembros"\?t\("st_delete_acc_members"\)/,'Ajustes pinta el texto, no el código');
});

test('P3: la fila «Atajo de iPhone» tiene su icono de trazo como las demás (el emoji iba descolocado)',()=>{
  const i=COMP.indexOf('const SET_ICO='),j=COMP.indexOf('function setIco');
  assert.match(COMP.slice(i,j),/\biosshortcut:\[/);
});
