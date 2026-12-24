#!/usr/bin/env node
/**
 * EL BANCO SE CONECTA EN LA CARTERA QUE SE VEÍA AL TOCAR (23/12/2026).
 *
 * Al pulsar Renovar o Conectar se leen antes las filas de los bancos. Si en ese rato se cambiaba de
 * cartera (dos correos, una compartida), el permiso salía con la otra. Aquí van la nube de la app y la
 * librería de Supabase DE VERDAD; solo el servidor es falso, y se mira qué le llega: quién y qué cartera.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {extractPureLogicSource,createLogicSandbox} from '../scripts/load-pure-logic.mjs';

const lee=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
// De src/ y no de public/index.html: con la página sellada en el disco no hay marcas por donde cortar ni
// nombres locales fijos (el minificado deja `uid` en `uid2`), y caía sin probar nada (24/12/2026).
const APP=JSON.parse(lee('src/build-order.json')).map(f=>lee('src/modules/'+f)).join('\n');
const SRC=extractPureLogicSource(lee('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>APP)),LIB=lee('public/vendor/supabase.min.js');
const YO='11111111-1111-4111-8111-111111111111',OTRA='22222222-2222-4222-8222-222222222222',AJENA='33333333-3333-4333-8333-333333333333';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=sub=>b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub,role:'authenticated',exp:4e9})+'.firma';
const pausa=ms=>new Promise(r=>setTimeout(r,ms||0));

function montar({dueno=YO,nativo=false,callado=false}={}){
  const mem=new Map(),espia={lee:null};
  const storage={getItem:k=>{if(espia.lee) espia.lee(k);return mem.has(k)?mem.get(k):null;},setItem:(k,v)=>{mem.set(k,String(v));},removeItem:k=>{mem.delete(k);}};
  const salidas=[],puertas={};
  // `puertas[x]`: el servidor se guarda esa respuesta hasta que la prueba la suelta.
  const abre=async x=>{ if(puertas[x]) await puertas[x].p; };
  const cierra=x=>{ let ok;puertas[x]={p:new Promise(r=>{ok=r;})};puertas[x].suelta=ok; };
  const json=(o,st)=>new Response(JSON.stringify(o),{status:st||200,headers:{'content-type':'application/json'}});
  const red=async(url,init)=>{
    const u=String(url&&url.url||url),h=new Headers(init&&init.headers);
    if(u.includes('/functions/v1/bank-connect')){
      const p=JSON.parse(Buffer.from(h.get('authorization').split('.')[1]||'','base64url').toString()||'{}');
      salidas.push({yo:p.sub||null,cartera:h.get('x-aely-datos')||p.sub||null,cabeceras:[...h.keys()]});
      await abre('banco');
      if(callado) throw new TypeError('Failed to fetch');
      return json({ok:true,url:'https://bank.invalid/'});
    }
    if(u.includes('/rest/v1/bank_links')){ await abre('filas');return json([{aspsp_name:'CaixaBank',status:'active',valid_until:'2030-01-01',accounts:[{uid:'c1'}]}]); }
    if(u.includes('supabase.co')) return json({});
    await abre('puente');return new Response('"confirm:"',{status:200});
  };
  const win={localStorage:storage,matchMedia:()=>({matches:false}),addEventListener(){},removeEventListener(){},dispatchEvent(){},__mcApplyUpdate(){}};
  if(nativo) win.Capacitor={isNativePlatform:()=>true};
  const c=createLogicSandbox({window:win,localStorage:storage,sessionStorage:storage,fetch:red,Headers,Request,URL,URLSearchParams,AbortController,FormData,ReadableStream,crypto,WebSocket:class{},
    // El tope de tres segundos de las filas, en corto.
    setTimeout:(f,ms)=>{const t=setTimeout(f,ms===3000?60:ms);if(t.unref&&ms>5000) t.unref();return t;},setInterval:()=>0,clearInterval(){}});
  c._mcOtaBASE='https://app.invalid/';   // vive en 12-boot, que aquí no se carga: sin ella no habría segunda espera
  c.self=c;vm.createContext(c);vm.runInContext(LIB,c);win.supabase=vm.runInContext('supabase',c);
  win.fetch=red;
  vm.runInContext(SRC,c,{filename:'pure-logic'});
  const cloud=vm.runInContext('cloud',c),CLAVE='sb-'+new URL(vm.runInContext('CONFIG.SUPABASE_URL',c)).hostname.split('.')[0]+'-auth-token';
  const entra=id=>{ if(!id) mem.delete(CLAVE); else mem.set(CLAVE,JSON.stringify({access_token:jwt(id),refresh_token:'r',token_type:'bearer',expires_in:3600,expires_at:4e9,user:{id}})); };
  entra(YO);if(dueno) c.mcDatosRecordar(YO,dueno);
  const pulsa=()=>c.bankConnectOnce('CaixaBank','ES',YO).then(d=>({d}),e=>({e}));
  return {c,cloud,mem,espia,CLAVE,salidas,entra,pulsa,cierra,suelta:x=>puertas[x].suelta(),marca:()=>c.bankRenuevaMarca()};
}
const nada=(m,r,txt)=>{
  assert.equal(m.salidas.length,0,(txt||'')+' 0 llamadas al banco');
  assert.equal(r.e&&r.e.code,'cartera',(txt||'')+' '+(r.e&&r.e.message));
  assert.equal(m.marca(),null,(txt||'')+' sin marca de intento');
  assert.equal(m.c._bankConnectBusy,null,(txt||'')+' candado suelto');
};

test('misma cartera: una llamada, la de siempre, propia o compartida',async()=>{
  for(const dueno of [YO,OTRA]){
    const m=montar({dueno}),r=await m.pulsa();
    assert.equal(r.d&&r.d.url,'https://bank.invalid/',r.e&&r.e.stack);
    assert.deepEqual(m.salidas.map(x=>[x.yo,x.cartera]),[[YO,dueno]]);
    const k=m.marca();assert.equal(k.n,'CaixaBank');assert.equal(k.r,1);assert.equal(k.x,1);assert.equal(m.c._bankConnectBusy,null);
  }
});
test('★ cambia la cartera mientras se leen las filas: no sale, y en la correcta se puede repetir',async()=>{
  const m=montar();m.cierra('filas');const v=m.pulsa();await pausa(10);
  m.c.mcDatosRecordar(YO,OTRA);m.suelta('filas');nada(m,await v);
  const r=await m.pulsa();assert.ok(r.d,r.e&&r.e.stack);assert.deepEqual(m.salidas.map(x=>x.cartera),[OTRA]);
});
test('va y vuelve (A-B-A) antes de salir: una llamada, en A',async()=>{
  const m=montar();m.cierra('filas');const v=m.pulsa();await pausa(10);
  m.c.mcDatosRecordar(YO,OTRA);await pausa(5);m.c.mcDatosRecordar(YO,YO);m.suelta('filas');
  assert.ok((await v).d);assert.deepEqual(m.salidas.map(x=>[x.yo,x.cartera]),[[YO,YO]]);
});
test('★ cierra sesión, o entra otra persona, durante la espera: no sale',async()=>{
  for(const [quien,ajena] of [[null,null],[AJENA,AJENA],[AJENA,YO]]){
    const m=montar();m.cierra('filas');const v=m.pulsa();await pausa(10);
    // [AJENA,YO]: otra identidad que mira la MISMA cartera. Tampoco es quien tocó.
    m.entra(quien);if(ajena) m.c.mcDatosRecordar(quien,ajena);m.suelta('filas');nada(m,await v,String(quien));
  }
});
test('★ sin saber de quién es la cartera, al tocar o al salir: no sale',async()=>{
  const m=montar({dueno:null});nada(m,await m.pulsa(),'al tocar');
  const n=montar();n.cierra('filas');const v=n.pulsa();await pausa(10);
  n.c.mcDatosRecordar(YO,null);n.suelta('filas');nada(n,await v,'al salir');
  const s=montar();nada(s,await s.c.bankConnectOnce('CaixaBank','ES').then(d=>({d}),e=>({e})),'sin identidad');
});
test('★ en la app: el cambio llega en la segunda espera, la de la página puente',async()=>{
  for(const cambia of [m=>m.c.mcDatosRecordar(YO,OTRA),m=>m.entra(null),m=>{m.entra(AJENA);m.c.mcDatosRecordar(AJENA,AJENA);}]){
    const m=montar({nativo:true});m.cierra('puente');const v=m.pulsa();await pausa(20);
    assert.ok(m.marca(),'está en la segunda espera');cambia(m);m.suelta('puente');nada(m,await v);
  }
});
test('★ el cambio llega mientras la librería busca el token, lo último antes de salir',async()=>{
  const m=montar({nativo:true});m.cierra('puente');const v=m.pulsa();await pausa(20);
  m.espia.lee=k=>{ if(k===m.CLAVE){ m.espia.lee=null;m.c.mcDatosRecordar(YO,OTRA); } };
  m.suelta('puente');nada(m,await v);
});
test('★ cambia la cartera, o entra otra persona, con la petición ya en el banco: no se va allí ni queda a su nombre',async()=>{
  for(const cambia of [m=>m.c.mcDatosRecordar(YO,OTRA),m=>{m.entra(AJENA);m.c.mcDatosRecordar(AJENA,AJENA);}]){
    const m=montar();m.cierra('banco');const v=m.pulsa();while(!m.salidas.length) await pausa(5);
    cambia(m);m.suelta('banco');const {e}=await v;
    assert.equal(e&&e.code,'cartera');assert.equal(m.mem.has('mc_bk_pend'),false);assert.equal(m.marca(),null);assert.equal(m.c._bankConnectBusy,null);
  }
  // Sin cambio, o solo cerrando sesión: la vuelta queda a nombre de quien tocó, nunca sin titular.
  for(const cambia of [()=>{},m=>m.entra(null)]){
    const m=montar();m.cierra('banco');const v=m.pulsa();while(!m.salidas.length) await pausa(5);
    cambia(m);m.suelta('banco');assert.ok((await v).d);assert.equal(JSON.parse(m.mem.get('mc_bk_pend')).u,YO);
  }
});
test('un intento de antes que sigue vivo no se pierde por uno que no llegó a salir',async()=>{
  const m=montar({nativo:true});m.c.bankRenuevaPon({i:'a.1',n:'Revolut',u:YO,t:1,x:1});
  m.cierra('puente');const v=m.pulsa();await pausa(20);m.c.mcDatosRecordar(YO,OTRA);m.suelta('puente');await v;
  assert.equal(m.marca()&&m.marca().i,'a.1');
  // Salir de la cuenta entre medias la quita: no se vuelve a poner.
  const n=montar({nativo:true});n.c.bankRenuevaPon({i:'a.1',n:'Revolut',u:YO,t:1});
  n.cierra('puente');const w=n.pulsa();await pausa(20);n.c.bankRenuevaPon(null);n.entra(null);n.suelta('puente');await w;
  assert.equal(n.marca(),null);assert.equal(n.salidas.length,0);
});
test('las filas no contestan: a los tres segundos se sale igual, en la suya; y si cambió, no',async()=>{
  const m=montar();m.cierra('filas');assert.ok((await m.pulsa()).d);assert.deepEqual(m.salidas.map(x=>x.cartera),[YO]);
  const n=montar();n.cierra('filas');const v=n.pulsa();await pausa(10);n.c.mcDatosRecordar(YO,OTRA);nada(n,await v);
});
test('el banco no responde: el error de siempre, con su intento, y no el de la cartera',async()=>{
  const m=montar({callado:true}),{e}=await m.pulsa();
  assert.equal(m.salidas.length,1);assert.equal(e.name,'FunctionsFetchError');assert.equal(e.intento,m.marca().i);assert.equal(m.c._bankConnectBusy,null);
});
test('doble toque: una llamada, y el segundo es «busy» también si cambió la cartera',async()=>{
  const m=montar();m.cierra('filas');const v=m.pulsa(),b=await m.pulsa();assert.equal(b.e.code,'busy');
  m.suelta('filas');assert.ok((await v).d);assert.equal(m.salidas.length,1);
});
test('no viaja ninguna cabecera nueva: el servidor rechazaría la petición entera',async()=>{
  const m=montar({dueno:OTRA});await m.pulsa();
  assert.deepEqual(m.salidas[0].cabeceras.filter(h=>/aely/.test(h)),['x-aely-datos']);
});
test('el aviso, corto y en los tres idiomas; con los textos de la versión anterior, el genérico',()=>{
  const m=montar(),{c}=m;vm.runInContext('globalThis.__L=LANG;globalThis.__id=l=>{CURLANG=l;};',c);
  // Los idiomas del bundle van aparte (public/i18n): se cargan como los carga la app.
  for(const l of ['es','en','ca']) c.__L[l]=JSON.parse(lee('public/i18n/'+l+'.json'));
  const dicho=['es','en','ca'].map(l=>{c.__id(l);return c.bankOtraCarteraTxt(c.bankOtraCartera());});
  assert.equal(new Set(dicho).size,3);for(const x of dicho){assert.ok(x.length<75,x);assert.ok(!/bank_/.test(x),x);}
  c.__id('es');assert.match(c.bankOtraCarteraTxt(c.bankOtraCartera('bx_e_datos_no_disponibles')),/de quién es la cartera/);
  for(const l of ['es','en','ca']) delete c.__L[l].bank_error_cartera;
  assert.equal(c.bankOtraCarteraTxt(c.bankOtraCartera()),'⚠ No se pudo conectar el banco');
});
// Los dos sitios que piden el permiso lo toman en el mismo toque, sin esperas por medio, y avisan.
test('los dos caminos dan la identidad al tocar y dicen lo que pasó',()=>{
  assert.match(APP,/bankConnectOnce\(name, country\|\|"ES", uid\)/);
  assert.match(APP,/bankConnectOnce\(aspsp,"ES",sessionRef\.current\.user\.id\)/);
  assert.equal(APP.split('bankConnectOnce(').length-1,3,'la definición y los dos caminos');
  assert.equal(APP.split('e.code==="cartera"){ showToast(bankOtraCarteraTxt(e)); return; }').length-1,2);
});
