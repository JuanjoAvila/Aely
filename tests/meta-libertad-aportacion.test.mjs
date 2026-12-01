// LO QUE APORTAS AL MES A LA CARTERA (diseño de Metas, trozo 6 · test 5 «meta-aportacion»; el
// nombre ya lo usa la marca «es aportación a la meta X» de Gastos). Salidas a bróker − retornos,
// media de los meses cerrados; Saveback y recompensas fuera; sin movimientos, el plan «previsto».
// Reloj: 21/11/2026. Cifras inventadas.
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("meta-libertad-aportacion");

const en=(id,d,m,amount,extra)=>Object.assign(mov(id,d,amount,extra),{date:dia(d,m)});
const tr=(id,d,m,amount,nombre)=>en(id,d,m,amount,{category:"inversion",source:"macrodroid",ent:"trade_republic",merchant:nombre});
function meses(){
  const x=[];
  for(let m=5;m<=10;m++){
    x.push(en("i"+m,6,m,500,{category:"inversion",merchant:"Transferencia a bróker"}));
    x.push(en("s"+m,7,m,80,{category:"super"}));
  }
  return x;
}
const st=(exps,over)=>{
  const lap=exps.filter(e=>/^lap/.test(e.id)).map(e=>c.keyOfExpense(e));
  return base(Object.assign({expenses:exps,deleted:lap},over||{}));
};

t("salidas a bróker − retornos, media de 6 meses cerrados; fuera repetidos, lápidas y el mes en curso", ()=>{
  const exps=meses().concat([
    en("ret",20,8,-300,{category:"inversion",merchant:"Venta fondo"}),
    en("dup",9,9,500,{category:"inversion",possibleDup:true}),
    en("lap1",10,9,200,{category:"inversion"}),
    en("nov",5,11,9000,{category:"inversion"}),
  ]);
  const a=c.metaAportacionMes(st(exps),AHORA);
  assert.equal(a.n,6); assert.equal(a.previsto,false);
  assert.equal(a.mes,(6*500-300)/6);
});

t("el Saveback no cuenta; el redondeo de TR, sí", ()=>{
  const exps=meses().concat([tr("sb",3,9,12.5,"Saveback"),tr("ru",3,10,6,"Round up")]);
  const a=c.metaAportacionMes(st(exps),AHORA);
  assert.equal(a.mes,Math.round((6*50000+600)/6)/100);
});

t("el plan de TR del mes suma cada mes", ()=>{
  const s=st(meses(),{accounts:[{ent:"sabadell",role:"diario",spendFrom:true,value:2380,monthlyInvest:100}]});
  assert.equal(c.metaAportacionMes(s,AHORA).mes,600);
});

t("sin movimientos de inversión: el plan de Cartera, marcado «previsto»", ()=>{
  const ap=[{id:"a",name:"Fondo",amount:200,ent:"myinvestor",bolsa:"inversion"},{id:"b",name:"Colchón",amount:50,ent:"",bolsa:"emergencia"},{id:"c",name:"Viejo",amount:25.5,ent:"trade_republic"}];
  const exps=[]; for(let m=5;m<=10;m++) exps.push(en("s"+m,7,m,80,{category:"super"}));
  const a=c.metaAportacionMes(st(exps,{aportaciones:ap}),AHORA);
  assert.equal(a.previsto,true); assert.equal(a.n,0);
  assert.equal(a.mes,225.5,"inversión + «otros» (lo de antes), nunca la de emergencia");
  assert.equal(c.metaAportacionMes(base({expenses:[],aportaciones:[]}),AHORA).mes,0);
});

t("la vista de Libertad usa ese ritmo para la previsión si él no fijó uno", ()=>{
  const s=st(meses());
  const g={id:"l",kind:"libertad",name:"Libertad",target:0,saved:0};
  const v=c.metaVista(g,s,{invested:1000,roundupThisMonth:0,savebackThisMonth:0,monthlyInvestThisMonth:0,rewardsPending:0},AHORA);
  assert.equal(v.monthly,500); assert.equal(v.aportacion.previsto,false);
  assert.equal(c.metaVista(Object.assign({},g,{monthly:300}),s,{invested:1000},AHORA).monthly,300);
});
