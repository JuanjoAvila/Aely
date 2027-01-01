import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {test} from "node:test";
import assert from "node:assert/strict";
const android=readFileSync(new URL("../src/lazy/carrusel-android.js",import.meta.url),"utf8");
const main=readFileSync(new URL("../src/modules/11-app-main.js",import.meta.url),"utf8");
const extrae=(s,n)=>{const a=s.indexOf("function "+n+"("); assert.ok(a>=0);return s.slice(a,s.indexOf("\n}",a)+2);};
const noop=()=>{};
function simulaBarra(){
 let handler, frames=[], llamados=0;
 const b={isConnected:true,contains:x=>x===b,click(){click({isTrusted:false,detail:0});}};
 const c=runInNewContext("("+extrae(android,"mcToqueBarra")+")",{document:{onscrollend:null,elementFromPoint:()=>b},window:{CSS:{}},CSS:{supports:()=>true},ResizeObserver:class{},Math,requestAnimationFrame:f=>frames.push(f)});
 handler=c();
 const e=(type,mas={})=>({type,target:{closest:()=>b},isPrimary:true,pointerType:"touch",pointerId:8,clientX:42,clientY:100,timeStamp:type==="pointerdown"?0:80,detail:1,isTrusted:true,...mas});
 const click=mas=>{let frenado=false;handler.onClickCapture(e("click",{...mas,stopPropagation:()=>{frenado=true;},preventDefault:noop}));if(!frenado)llamados++;};
 return {down:()=>handler.onPointerDownCapture(e("pointerdown")),up:()=>handler.onPointerUpCapture(e("pointerup")),cancel:()=>handler.onPointerCancelCapture(e("pointercancel")),click,dibuja:()=>{const f=frames;frames=[];f.forEach(x=>x());},cuenta:()=>llamados};
}
for(const orden of ["click primero","click después del dibujo","sin click nativo"] )test("barra: "+orden,()=>{const b=simulaBarra();b.down();b.up();if(orden==="click primero")b.click();b.dibuja();if(orden==="click después del dibujo")b.click();assert.equal(b.cuenta(),1);});
test("barra: segundo toque real y teclado no se pierden",()=>{const b=simulaBarra();b.down();b.up();b.dibuja();b.click();b.down();b.up();b.click();b.dibuja();b.click({pointerType:"",detail:0});assert.equal(b.cuenta(),3);});
test("barra: cancelar no fabrica click",()=>{const b=simulaBarra();b.down();b.cancel();b.dibuja();assert.equal(b.cuenta(),0);});

function simulaFila(t){
 const ev={},marcas=[],llegadas=[],clases=new Set(["scroll-host-park"]),frames=[];
 let hora=0,temporizador=0;
 const el={children:Array.from({length:5},()=>({style:{},scrollTop:0,setAttribute:noop,removeAttribute:noop})),style:{},classList:{add:x=>clases.add(x),remove:x=>clases.delete(x),toggle(x,v){v?clases.add(x):clases.delete(x);},contains:x=>clases.has(x)},scrollLeft:1080,scrollTop:25,
 querySelector(){return this.children[3];},addEventListener(k,f){ev[k]=f;},removeEventListener:noop,scrollTo({left,top}){if(left!=null)this.scrollLeft=left;if(top!=null)this.scrollTop=top;}};
 const fuente="(()=>{"+extrae(main,"mcTacto")+extrae(android,"mcFilasAndroid")+extrae(android,"mcCarruselAndroid")+"return mcCarruselAndroid})()";
 const c=runInNewContext(fuente,{window:{addEventListener:noop,removeEventListener:noop},performance:{now:()=>hora},ResizeObserver:class{observe(){} disconnect(){}},getComputedStyle:()=>({width:"360px"}),requestAnimationFrame:f=>{frames.push(f);return ++temporizador;},cancelAnimationFrame:noop,setTimeout:()=>++temporizador,clearTimeout:noop,mcAnchoGesto:w=>w,mcReduced:()=>false,mcEsAncho:()=>false});
 const control=c(el,3,noop,i=>marcas.push(i),i=>llegadas.push(i),noop); t.after(()=>control.cerrar());
 const dedo=(type,x)=>{hora+=50;const p={clientX:x,clientY:210};ev[type]({type,touches:/^touch(?:end|cancel)$/.test(type)?[]:[p],changedTouches:[p],target:{closest:()=>null},timeStamp:hora});};
 const salto=x=>{el.scrollLeft=x;ev.scroll();};
 return {el,marcas,llegadas,dedo,salto,clases,control};
}
for(const fin of ["touchend","touchcancel"])test("fila: el compositor tardío no decide la pestaña, "+fin,t=>{const f=simulaFila(t);f.dedo("touchstart",100);f.el.mcOrdena(true);f.dedo("touchmove",250);f.salto(750);assert.equal(f.el.scrollLeft,1080);f.el.mcOrdena(false);f.dedo(fin,250);f.salto(740);assert.equal(f.el.scrollLeft,1080);assert.deepEqual(f.marcas,[]);assert.ok(!f.clases.has("gx-ordenando"));f.dedo("touchstart",100);f.salto(1000);assert.equal(f.el.scrollLeft,1000);});

test("fila: se pierde touchend y otra pulsacion recupera el carril",t=>{const f=simulaFila(t);f.dedo("touchstart",100);f.el.mcOrdena(true);f.el.mcOrdena(false);f.el.mcOrdena(false);f.salto(750);assert.equal(f.el.scrollLeft,1080);assert.ok(!f.clases.has("gx-ordenando"));f.dedo("touchstart",100);f.salto(1000);assert.equal(f.el.scrollLeft,1000);});
test("fila: liberar bloqueada conserva la Y de la lista",t=>{const f=simulaFila(t);f.dedo("touchstart",100);f.el.mcOrdena(true);f.el.scrollTop=180;f.salto(750);f.el.mcOrdena(false);f.dedo("touchend",100);assert.equal(f.el.scrollTop,180);assert.equal(f.el.scrollLeft,1080);});
