#!/usr/bin/env node
/**
 * CAIXABANK SE ABRE EN UNA PESTAÑA DENTRO DEL MÓVIL (25/12/2026).
 *
 * Con la app de CaixaBank instalada, el enlace del banco saltaba a ella y, al firmar, la vuelta a la
 * web salía bloqueada. La APK nueva trae `openBankTab`, que lo abre en una pestaña del navegador. Aquí
 * se pulsan los dos botones de verdad («Conectar» de Mis bancos y «Reconectar» de Cartera) y se mira
 * por dónde sale: solo CaixaBank y solo si la APK instalada tiene el método; lo demás, como siempre.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {extractPureLogicSource,createLogicSandbox} from '../scripts/load-pure-logic.mjs';

const lee=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const SRC=extractPureLogicSource(lee('public/index.html'));
const trozo=(s,de,a)=>{const i=s.indexOf(de),j=s.indexOf(a,i);assert.ok(i>=0&&j>i,de);return s.slice(i,j);};
const BOTON={
  connect:trozo(lee('src/modules/10-app-components.js'),'  const connect=function(name,country){','  // Issues de la última sync'),
  reconnectBank:trozo(lee('src/modules/11-app-main.js'),'  const reconnectBank=function(aspsp){','  // El botón del aviso de Trade Republic')
};
// Inglés y catalán van en su propio fichero, no en el index: aquí se cogen de la fuente.
const LANGS=vm.runInNewContext(lee('src/modules/01-i18n.js')+';LANG;',{NF:new Intl.NumberFormat('es-ES'),DISP:{sym:'€',k:1},SIMPLEMODE:false});
const URL_BANCO='https://banco.invalid/entrar?x=1';
const TEXTO={es:'Confirma en CaixaBankNow y vuelve aquí',en:'Confirm in CaixaBankNow and come back here',ca:'Confirma a CaixaBankNow i torna aquí'};

// `abre`: lo que contesta la APK; sin él, una APK vieja sin el método. `null`: la web, sin APK.
async function pulsa(boton,banco,abre,idioma){
  const pedidos=[],location={},avisos=[];
  const plugin={appInfo(){}};
  if(abre) plugin.openBankTab=o=>{ pedidos.push({...o});return abre(); };
  const storage={getItem:()=>null,setItem(){},removeItem(){}};
  const win={localStorage:storage,matchMedia:()=>({matches:false}),addEventListener(){},removeEventListener(){},dispatchEvent(){}};
  if(abre!==null) win.Capacitor={isNativePlatform:()=>true,Plugins:{MiCartera:plugin}};
  const c=createLogicSandbox({window:win,localStorage:storage,sessionStorage:storage,location});
  vm.createContext(c);vm.runInContext(SRC,c,{filename:'pure-logic'});
  c.__langs=LANGS;vm.runInContext('Object.assign(LANG,__langs);CURLANG='+JSON.stringify(idioma||'es'),c);
  Object.assign(c,{uid:'yo',sessionRef:{current:{user:{id:'yo'}}},showToast:x=>avisos.push(x),setBusy(){},set(){},connected:{},origen:'',state:{},pideEntrar(){},
    falloBanco:x=>avisos.push('fallo '+x),__pide:async()=>({ok:true,url:URL_BANCO})});
  vm.runInContext('(function(){ const cloud={enabled:function(){return true;},logEvent:function(){}},bankConnectOnce=__pide,bankAvisaFallo=function(){ showToast("fallo"); };'
    +BOTON[boton]+';'+boton+'('+JSON.stringify(banco)+',"ES"); })()',c);
  for(let i=0;i<5;i++) await new Promise(setImmediate);
  return {pedidos,salida:location.href,avisos};
}
const BOTONES=Object.keys(BOTON),va=async()=>({ok:true});

for(const boton of BOTONES){
  test('★ '+boton+': CaixaBank con la APK nueva sale en la pestaña, con su texto y sin abrir nada más',async()=>{
    for(const idioma of ['es','en','ca']) for(const banco of ['CaixaBank','Caixabank']){
      const r=await pulsa(boton,banco,va,idioma);
      assert.deepEqual(r.pedidos,[{url:URL_BANCO,msg:TEXTO[idioma]}],idioma);
      assert.equal(r.salida,undefined,'el enlace no se abre además por el camino de siempre');
    }
  });
  test(boton+': CaixaBank con una APK vieja, o en la web, exactamente como siempre',async()=>{
    for(const abre of [undefined,null]){
      const r=await pulsa(boton,'CaixaBank',abre);
      assert.equal(r.salida,URL_BANCO);assert.equal(r.avisos.length,1,r.avisos.join());
    }
  });
  test(boton+': los demás bancos no usan la pestaña aunque la APK la tenga',async()=>{
    for(const banco of ['Banco de Sabadell','Trade Republic','Revolut','MyInvestor Banco','Banco Nuevo']){
      const r=await pulsa(boton,banco,va);
      assert.deepEqual(r.pedidos,[],banco);assert.equal(r.salida,URL_BANCO,banco);
    }
  });
  test('★ '+boton+': si la pestaña no se puede abrir, se abre como siempre',async()=>{
    for(const abre of [async()=>({ok:false}),async()=>{throw new Error('x');},()=>{throw new Error('x');},()=>undefined]){
      const r=await pulsa(boton,'CaixaBank',abre);
      assert.equal(r.pedidos.length,1);assert.equal(r.salida,URL_BANCO);assert.equal(r.avisos.length,1,r.avisos.join());
    }
  });
}
