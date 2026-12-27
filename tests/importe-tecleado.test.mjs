import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");

/* «176.328» SON MILES, NO 176,33 (26/12/2026). En los campos con el teclado del móvil el punto de los miles se leía
   como coma y se guardaba mil veces menos sin avisar. Aquí se teclea en las pantallas de verdad y se mira lo que
   queda guardado. Importes inventados; reloj fijo el 15/11/2026. */
const AHORA=Date.parse("2026-11-15T11:00:00Z");
const Reloj=class extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}};
const h=createLogicSandbox({Date:Reloj});
// React mínimo: cada componente guarda lo suyo por el sitio que ocupa, y se despliega hasta llegar a las etiquetas.
let memoria={},sitio="",orden=0;
const casilla=ini=>{ const k=sitio+"#"+orden++; if(!(k in memoria)) memoria[k]=ini(); return k; };
Object.assign(h.React,{
  createElement:(type,props,...children)=>({type,props:props||{},children}),
  useState:init=>{ const k=casilla(()=>typeof init==="function"?init():init); return [memoria[k],v=>{ memoria[k]=typeof v==="function"?v(memoria[k]):v; }]; },
  useRef:v=>memoria[casilla(()=>({current:v}))],
  cloneElement:(e,p)=>({...e,props:{...e.props,...p}}),useId:()=>"id"});
const despliega=(x,ruta="r")=>{
  if(Array.isArray(x)) return x.flatMap((y,i)=>despliega(y,ruta+"/"+((y&&y.props&&y.props.key)??i)));
  if(x==null||typeof x!=="object") return x==null||x===false||x===true?[]:[String(x)];
  if(typeof x.type==="function"){
    const [s,o]=[sitio,orden]; sitio=ruta+":"+x.type.name; orden=0;
    try{ const p=Object.assign({},x.props,x.children.length?{children:x.children}:{}); return despliega(x.type(p),sitio); }finally{ sitio=s;orden=o; }
  }
  const hijos=despliega(x.children.concat(x.props.children||[]),ruta+"/"+String(x.type));
  return [{type:x.type,props:x.props,texto:hijos.map(y=>typeof y==="string"?y:y.suelto||"").join(""),suelto:hijos.map(y=>typeof y==="string"?y:"").join("")},...hijos.filter(y=>typeof y!=="string")];
};
vm.createContext(h);
vm.runInContext(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),h);
for(const f of ["compartido","viaje","conversor"]) vm.runInContext(read("src/lazy/"+f+".js"),h);
const {t,NF,idioma}=vm.runInContext("({t:t,NF:NF,idioma:function(l){ CURLANG=l; }})",h);
h.requestAnimationFrame=()=>0;h.HogarMesCard=h.HogarSection=()=>null; // trozos que no pintan importes de aquí
const broker=e=>e.type==="button"&&!!e.props["data-broker-key"];
const plain=x=>JSON.parse(JSON.stringify(x));
let total=0,fallos=0;
async function test(name,fn){ try{ await fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(process.env.TRAZA?e.stack:e.message).slice(0,900)); } }
// Una pantalla viva: se pinta, se teclea en ella y se mira el estado que deja.
function pantalla(comp,state,props={}){
  memoria={};const v={state,avisos:[]};
  const set=f=>{ v.state=typeof f==="function"?f(v.state):f; };
  v.pinta=()=>despliega({type:h[comp],props:{state:v.state,set,showToast:m=>v.avisos.push(m),...props},children:[]});
  v.busca=(f,i=0)=>{ const e=v.pinta().filter(f)[i]; assert.ok(e,"no se pinta: "+f); return e; };
  v.toca=(f,i)=>v.busca(f,i).props.onClick({preventDefault(){},stopPropagation(){},currentTarget:{getAttribute:()=>null},target:{}});
  v.teclea=(f,texto,i)=>{ const p=v.busca(f,i).props; if(p.onFocus) p.onFocus({target:{select(){}}});
    for(let n=1;n<=texto.length;n++) v.busca(f,i).props.onChange({target:{value:texto.slice(0,n)}}); };
  v.sale=(f,i)=>{ const p=v.busca(f,i).props; if(p.onBlur) p.onBlur(); };
  return v;
}
const boton=k=>e=>e.type==="button"&&e.texto.includes(t(k)),campo=k=>e=>e.type==="input"&&e.props["data-field"]===k;
const invalido=()=>t("g_invalid");
const respuestas=[],preguntas=[];
h.askText=o=>{ preguntas.push(o); return Promise.resolve(respuestas.length?respuestas.shift():null); };
const turno=()=>new Promise(r=>setTimeout(r,5));

// La cuenta aparte: qué vale cada texto, escrito a mano.
const TABLA=[["176.328",176328],["176,328",176328],["1.234",1234],["1.234,56",1234.56],["1,234.56",1234.56],["1.234.567",1234567],["1.234.567,8",1234567.8],
  ["12,50",12.5],["12.5",12.5],["12,",12],[",5",.5],["0",0],["0,00",0],["88 339,65 €",88339.65],["1500",1500],["999",999],
  ["1.2345",null],["12.34.56",null],["0.123",null],["1234.567",null],["1.234.5",null],["-5",null],["abc",null],["",null],[".",null],[null,null]];
await test("lo escrito se lee como lo lee quien lo escribe, y lo que no se entiende no vale nada",()=>{
  for(const [txt,n] of TABLA){ assert.equal(h.importeLeido(txt),n,String(txt)); assert.equal(h.debtSaldoLeido(txt),n||null,"saldo: "+txt); }
  assert.equal(h.importeMalEscrito("12.34.56"),true); assert.equal(h.importeMalEscrito("  "),false); assert.equal(h.importeMalEscrito("0"),false);
});
await test("lo que pinta la app se vuelve a leer igual, en los tres idiomas",()=>{
  for(const l of ["es","en","ca"]){ idioma(l);
    for(let c=0;c<400000;c+=37){ const n=c/100; assert.equal(h.importeLeido(h.ahorroEditable(n)),n,l+" "+n); assert.equal(h.importeLeido(NF.format(n)),n,l+" con formato "+n); } }
  idioma("es");
});
await test("un diálogo de importe vuelve a preguntar lo que no entiende; vacío y cancelar siguen siendo distintos",async()=>{
  preguntas.length=0;respuestas.push("12.34.56","176.328"); assert.equal(await h.askImporte({title:"x"}),176328);
  assert.equal(preguntas.length,2); assert.equal(preguntas[1].value,"12.34.56"); assert.ok(preguntas[1].sub.includes(invalido()));
  respuestas.push(null); assert.equal(await h.askImporte({}),null); respuestas.push(" "); assert.ok(Number.isNaN(await h.askImporte({})));
  respuestas.push("0"); assert.equal(await h.askImporte({}),0);
});
const inv=x=>({id:"i1",name:"Fondo inventado",ent:"myinvestor",kind:"fund",value:5000.123,cost:4000,cur:"EUR",...x});
const base=x=>h.normalizeState?h.normalizeState({investments:[inv()],accounts:[],debts:[],expenses:[],goals:[],flows:[],fixed:[],settings:{},...x}):{investments:[inv()],accounts:[],debts:[],expenses:[],goals:[],flows:[],fixed:[],settings:{},...x};
const TR={id:"a1",name:"Cuenta inventada",ent:"trade_republic",balance:100,spendFrom:true,roundup:true,saveback:true,monthlyInvest:null};
await test("recompensas: 1.250 son 1250, «12,50» conserva la coma y lo ilegible deja lo de antes",()=>{
  const v=pantalla("InvestmentRewards",base({accounts:[TR]}));
  v.toca(e=>e.props.className==="card-head");
  const plan=e=>e.type==="input"&&e.props.placeholder==="0"&&e.props.inputMode==="decimal",guardado=()=>v.state.accounts[0].monthlyInvest;
  v.teclea(plan,"1.250");v.sale(plan);assert.equal(guardado(),1250);assert.equal(v.busca(plan).props.value,"1250");
  v.teclea(plan,"12,50");v.sale(plan);assert.equal(guardado(),12.5);assert.equal(v.busca(plan).props.value,"12,50");
  v.teclea(plan,"12.34.56");v.sale(plan);assert.equal(guardado(),12.5);assert.ok(v.pinta().some(e=>e.props.role==="alert"&&e.texto===invalido()));
});
await test("consejo de amortizar: 1.500 son mil quinientos",()=>{
  const d={id:"d",name:"Deuda inventada",value:9000,monthly:200,months:45,day:1,asOf:2026*12+10,account:"sabadell"};
  const leer=txt=>{ const v=pantalla("AmortAdvisor",base({debts:[d]}),{onEdit(){}});const c=e=>e.type==="input"&&e.props.inputMode==="decimal";
    v.teclea(c,txt);return v.pinta().filter(e=>e.type!=="input").map(e=>e.suelto).join("|"); };
  assert.equal(leer("1.500"),leer("1500"));assert.notEqual(leer("1.500"),leer("1,50"));
});
await test("viaje: una cena de 1.234 € entra entera; lo que no se entiende no entra",()=>{
  const g={id:"g1",name:"Viaje inventado",people:["Tú","Ana"],expenses:[],viaje:{yo:"Tú",desde:"2026-11-01",hasta:"2026-11-20"}};
  const con=txt=>{ const v=pantalla("ViajeHoja",base({shared:[g]}),{g,onBack(){},onDelete(){}});
    const c=e=>e.type==="input"&&e.props.inputMode==="decimal";
    if(!v.pinta().some(c)) v.toca(boton("vj_add_manual"));
    v.teclea(c,txt);const b=v.pinta().filter(e=>e.type==="button"&&/anadirManual/.test(String(e.props.onClick&&e.props.onClick.name)))[0];b.props.onClick();
    return {n:v.state.shared[0].expenses.map(e=>e.amount),avisos:v.avisos.length}; };
  assert.deepEqual(plain(con("1.234")),{n:[1234],avisos:0});assert.deepEqual(plain(con("1.2.3")),{n:[],avisos:1});
});
await test("inversiones, alta a mano: 1.234,56 y 0 valen; lo ilegible no se guarda",()=>{
  const alta=(valor,coste)=>{ const v=pantalla("Investments",base(),{fetchPrices(){},syncInv(){},totals:{},fullMode:true,pricing:false});
    v.toca(e=>e.type==="button"&&e.props["data-act"]==="inv-add");
    v.teclea(campo("inv-name"),"Oro inventado");v.teclea(campo("inv-value"),valor);v.teclea(campo("inv-cost"),coste);
    const b=v.pinta().find(e=>e.type==="button"&&/saveManualAdd/.test(String(e.props.onClick&&e.props.onClick.name)));
    if(b.props.disabled) return "no";b.props.onClick();const n=v.state.investments.find(i=>i.name==="Oro inventado");return [n.value,n.cost]; };
  assert.deepEqual(plain(alta("1.234","1.000,50")),[1234,1000.5]);assert.deepEqual(plain(alta("0","0")),[0,0]);assert.equal(alta("12.34.56","1"),"no");
});
await test("inversiones, editar un bróker: se guarda lo tocado, lo de al lado ni un decimal, y lo ilegible no cierra",()=>{
  const abre=()=>{ const v=pantalla("Investments",base({investments:[inv(),inv({id:"i2",name:"Otro inventado",value:70.129,cost:60.127})]}),{fetchPrices(){},syncInv(){},totals:{},fullMode:true,pricing:false});
    v.toca(broker);v.toca(e=>e.type==="button"&&e.props["data-act"]==="inv-edit"&&e.texto===t("iv_edit"));return v; };
  const caja=e=>e.type==="input"&&e.props.className==="num",mira=v=>plain(v.state.investments.map(i=>[i.value,i.cost]));
  let v=abre();v.toca(boton("inv_save"));assert.deepEqual(mira(v),[[5000.123,4000],[70.129,60.127]],"abrir y guardar no redondea");
  v=abre();v.teclea(caja,"176.328");v.toca(boton("inv_save"));assert.deepEqual(mira(v),[[176328,4000],[70.129,60.127]]);
  v=abre();v.teclea(caja,"0",0);v.teclea(caja,"0",1);v.toca(boton("inv_save"));assert.deepEqual(mira(v)[0],[0,0]);assert.equal(v.state.investments[0].costEur,0);
  v=abre();v.teclea(caja,"12.34.56");v.toca(boton("inv_save"));assert.deepEqual(mira(v)[0],[5000.123,4000]);
  assert.equal(v.avisos.length,1);assert.equal(v.busca(caja).props.value,"12.34.56","sigue abierto con lo escrito");
});
await test("inversiones, el valor de hoy desde Cartera",async()=>{
  const pide=async r=>{ const v=pantalla("Investments",base(),{fetchPrices(){},syncInv(){},totals:{},fullMode:false,pricing:false});respuestas.push(r);v.toca(broker);
    const e=v.pinta().find(e=>e.type==="button"&&!!e.props["data-inv-position"]);e.props.onClick({});await turno();return v.state.investments[0].value; };
  assert.equal(await pide("176.328"),176328);assert.equal(await pide(""),5000.123);assert.equal(await pide("0"),0);
});
await test("gastos compartidos: 1.234 € entre dos",()=>{
  const g={id:"g1",name:"Piso inventado",people:["Tú","Ana"],expenses:[]};
  const con=txt=>{ const v=pantalla("Shared",base({shared:[g]}),{totals:{}});
    v.toca(e=>String(e.props.className).includes("sh-card"));v.toca(boton("sh_addexp"));
    const c=e=>e.type==="input"&&e.props.inputMode==="decimal";v.teclea(c,txt);
    v.pinta().find(e=>e.type==="button"&&e.texto===t("sh_addexp")).props.onClick();
    return {n:v.state.shared[0].expenses.map(e=>e.amount),avisos:v.avisos.length}; };
  assert.deepEqual(plain(con("1.234")),{n:[1234],avisos:0});assert.deepEqual(plain(con("1.2.3")),{n:[],avisos:1});
});
await test("cuenta a mano: 12.500 son doce mil quinientos, un descubierto vale y lo ilegible no deja guardar",()=>{
  h.PlanEditSheet=({closer,children})=>{ closer.current=()=>{};return children; }; // la hoja sin sus gestos
  const alta=txt=>{ const v=pantalla("AltaCuentaManual",base({_historyOwner:"o1"}),{onClose(){}});
    v.busca(e=>e.type==="select").props.onChange({target:{value:"ing"}});
    const saldo=e=>e.type==="input"&&e.props.inputMode==="decimal";v.teclea(saldo,txt);
    if(v.busca(e=>e.props["data-act"]==="manual-save").props.disabled) return v.pinta().some(e=>e.props.role==="alert"&&e.texto===t("ac_manual_bad"))?"avisa":"calla";
    v.busca(e=>e.type==="form").props.onSubmit({preventDefault(){}});return v.state.accounts[0].value; };
  for(const [txt,n] of [["12.500",12500],["12.500,50",12500.5],["-1.200",-1200],["-3,5",-3.5],["1200",1200],["0",0],["1.2345","avisa"],["-","avisa"],["1a","avisa"],["","calla"]]) assert.equal(alta(txt),n,"«"+txt+"»");
});
console.log("\nimporte-tecleado: "+total+" bien, "+fallos+" mal");
process.exit(fallos?1:0);
