// EL BANCO CORRIGE LA CUENTA DE UN MOVIMIENTO Y NO SE CUENTA DOS VECES (23/12/2026).
// La clave de un gasto lleva su cuenta: si la nube traía la misma fila (mismo id) en otra cuenta, el móvil se
// quedaba con las dos. Aquí se fija que mismo id, banco, comercio e importe = misma fila, aunque cambie también el
// día o ya estuviera guardada dos veces; con ids distintos o con una copia que no casa no se toca nada. Corre sobre src/modules. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html"), CORE="00-core.js";
const cargar=(cambiar,donde=CORE)=>loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>{
  const s=source("src/modules/"+f); return cambiar&&f===donde?cambiar(s):s; }).join("\n")));
const copia=x=>JSON.parse(JSON.stringify(x));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const HORA=Date.parse("2026-12-22T18:00:00Z");
const fila=(n,acc,extra)=>Object.assign({id:uuid(n),ent:"trade_republic",date:"2026-12-22T12:00:00.000Z",amount:25,merchant:"Tienda Ejemplo",obName:"Tienda Ejemplo",category:"otros",source:"ob",status:"BOOK",obAcc:acc,extId:"r"+n},extra||{});
const con=(f,x)=>{ const y=Object.assign({},f,x); for(const k in y) if(y[k]===undefined) delete y[k]; return y; };

function suite(c){
  const fallos=[], caso=(nombre,fn)=>{ try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message); } };
  // Una lectura como la de la app: primero lo que él eligió, luego la fusión.
  const lee=(rows,nube)=>{ const k=c.keepCategoryChoices(rows,copia(nube),HORA), g=c.mergeExpensesFromCloud(k.prev,k.incoming,HORA,{}); return {list:g.list,changed:g.changed,recat:k.recat}; };
  const cuentas=l=>copia(l).map(e=>+e.id.slice(-3)+"@"+e.obAcc).sort();
  caso("la cuenta se corrige mientras se guarda una acción: el acuse sigue valiendo, y otro cambio no",()=>{
    const antes=[fila(1,"T1",{reciboId:"luz"})], foto=l=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1)), f=foto(antes);
    const movida=lee(antes,[fila(1,"T2",{reciboId:"luz"})]).list; assert.deepEqual(cuentas(movida),["1@T2"]); assert.equal(foto(movida),f);
    assert.equal(foto(lee(antes,[fila(1,"T2",{reciboId:"luz",date:"2026-12-23T12:00:00.000Z"})]).list),f,"con otro día");
    for(const x of [{reciboId:undefined},{category:"super"},{amount:26},{ent:"caixabank"}]) assert.notEqual(foto([con(movida[0],x)]),f);
  });
  // Si el día lo cambia ÉL mientras se guarda, el acuse no vale: ni con la fila recién corregida ni con una que ya lo estaba.
  caso("él cambia la fecha mientras se guarda una acción: se nota, también con la cuenta ya corregida",()=>{
    const foto=e=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:[e]},uuid(1)), dia=n=>"2026-12-"+n+"T12:00:00.000Z";
    const nube=(e,acc,n)=>lee([e],[fila(1,acc,{date:dia(n)})]).list[0], libre=fila(1,"T1"), igual=nube(libre,"T2",22), otro=nube(libre,"T2",23);
    const guardada=fila(1,"T2",{date:dia(23),obAccAntes:[["T1","Tienda Ejemplo",dia(22)]]}); // corregida antes de que existiera `obDia`
    for(const e of [libre,igual,otro,guardada]) for(const n of [20,21,22,23,24]) if(dia(n)!==e.date) assert.notEqual(foto(con(e,{date:dia(n)})),foto(e),JSON.stringify(e)+" al "+n);
    // La puso él y el banco corrige la cuenta mientras tanto: se nota contra lo de antes.
    assert.notEqual(foto(nube(con(libre,{date:dia(20)}),"T2",23)),foto(libre)); assert.notEqual(foto(nube(con(otro,{date:dia(20)}),"T3",24)),foto(otro));
  });
  // Si el banco la devuelve a la primera cuenta con otro día se rechaza, igual que ya hacía la app: avisa de más, no pierde nada.
  caso("el banco corrige la cuenta otra vez, con otro día: el acuse sigue valiendo",()=>{
    const foto=(e,era)=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:[e]},uuid(1),era), nube=(e,acc,n)=>lee([e],[fila(1,acc,{date:"2026-12-"+n+"T12:00:00.000Z"})]).list[0];
    const pasos=[["T2",23],["T3",24],["T3",24]]; let e=fila(1,"T1"); const era={expenses:[e]}, f=foto(e);
    for(const [acc,n] of pasos){ e=nube(e,acc,n); assert.deepEqual([e.obAcc,e.date.slice(8,10)],[acc,String(n)]); assert.equal(foto(e,era),f,acc+" "+n); }
  });
  // Grok, 26/12/2026: tras una corrección pone él la fecha, empieza otra acción y el banco corrige otra vez mientras se guarda. La rechazaba.
  caso("la fecha la puso él después de una corrección y el banco vuelve a corregir: el acuse sigue valiendo",()=>{
    const foto=l=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1)), dia=n=>"2026-12-"+n+"T12:00:00.000Z", nube=(l,acc,n)=>lee(l,[fila(1,acc,{date:dia(n)})]).list;
    for(const suyo of [dia(25),dia(22),"2026-12-25","2026-12-22"]) for(const banco of [26,24,25]){
      let l=[con(nube([fila(1,"T1")],"T2",23)[0],{date:suyo})]; const f=foto(l), que=suyo+" y el banco al "+banco;
      for(const [acc,n] of [["T3",banco],["T1",21],["T2",banco]]){ l=nube(l,acc,n); assert.equal(l[0].date.slice(0,10),dia(n).slice(0,10)); assert.equal(foto(l),f,que+" en "+acc); }
      // Y si la vuelve a cambiar, también al día que tenía, se nota y se sigue notando con otra corrección.
      for(const n of [20,22,25]) if(n!==banco){ const otra=[con(l[0],{date:dia(n)})]; assert.notEqual(foto(otra),f,que+", y él al "+n); assert.notEqual(foto(nube(otra,"T3",23)),f,que+", y él al "+n+" con otra cuenta"); }
    }
  });
  caso("con dos copias guardadas o una compra igual que las separa: el acuse sigue valiendo",()=>{
    const foto=l=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1)), dia=n=>"2026-12-"+n+"T12:00:00.000Z";
    const dos=[fila(1,"T1"),fila(1,"T2",{date:dia(23)})]; assert.equal(foto(lee(dos,[fila(1,"T3",{date:dia(24)})]).list),foto(dos),"dos copias");
    // Llega otra igual a la de T1: la corregida se separa, y la que se ve es la primera.
    for(const suyo of [null,dia(25)]){
      const e=lee([fila(1,"T1")],[fila(1,"T2",{date:dia(23)})]).list[0], l=[suyo?con(e,{date:suyo}):e], n=fila(1,"T2",{date:l[0].date}), sep=c.separaIguales(l,[n,fila(2,"T1")],null);
      assert.equal(sep.length,2); assert.equal(sep[0].date,dia(22)); assert.equal(foto(sep),foto(l),"separada, "+suyo);
      assert.equal(foto(lee(l,[n,fila(2,"T1")]).list),foto(l),"y vuelta a juntar, "+suyo);
    }
  });
  // Un gasto del banco también lo puede cambiar de día él, desde el otro móvil: solo se distingue por lo que ya aceptaba la app.
  caso("el día de un gasto del banco cambiado en el otro móvil mientras se guarda: el acuse no vale",()=>{
    const era={_historyOwner:"yo",expenses:[fila(1,"T1")]}, st={expenses:era.expenses,deleted:[]};
    for(const date of ["2026-12-25","2026-12-25T12:00:00.000Z"]){
      const suya=con(fila(1,"T1"),{date}), del=c.expenseDeletedSet({...st,...c.lapidasAlEditar(st,c.expenseDeletionKey(era.expenses[0]),c.expenseDeletionKey(suya),HORA)});
      const k=c.keepCategoryChoices(era.expenses,[suya],HORA), l=c.mergeExpensesFromCloud(k.prev,k.incoming,HORA,del,undefined,[suya]).list;
      assert.equal(l[0].date.slice(0,10),"2026-12-25"); assert.notEqual(c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1),era),c.expenseSourceActionSnapshot(era,uuid(1)));
    }
  });
  // Chatin, 26/12/2026: lo cambia y lo devuelve al mismo día desde el otro móvil. La app ya lo rechazaba, y de noche el día de Madrid es otro.
  caso("cambiado y devuelto en el otro móvil mientras se guarda: el acuse no vale",()=>{
    for(const de of ["2026-12-22T12:00:00.000Z","2026-12-22T23:30:00.000Z"]){
      const era={_historyOwner:"yo",expenses:[fila(1,"T1",{date:de})]};
      assert.notEqual(c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:[fila(1,"T1",{date:"2026-12-22"})]},uuid(1),era),c.expenseSourceActionSnapshot(era,uuid(1)),de);
    }
  });
  // Lo devuelve al día de antes desde el otro móvil, después de que el banco lo moviera y de tomar la foto.
  caso("el banco movió el día antes de la foto y él lo devuelve: el acuse no vale",()=>{
    const foto=(l,era)=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1),era), l=lee([fila(1,"T1")],[fila(1,"T2",{date:"2026-12-25T12:00:00.000Z"})]).list;
    const f=foto(l), vuelta=[con(l[0],{date:fila(1).date})];
    assert.notEqual(foto(vuelta,{expenses:l}),f);
  });
  caso("un gasto a mano con el día cambiado en el otro móvil mientras se guarda: el acuse no vale",()=>{
    const foto=l=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1)), g=con(fila(1),{source:"manual",obAcc:undefined,extId:undefined});
    const l=lee([g],[con(g,{date:"2026-12-25T12:00:00.000Z"})]).list;
    assert.deepEqual(copia(l).map(e=>[e.date.slice(8,10),e.obDia]),[["25",undefined]]); assert.notEqual(foto(l),foto([g]));
  });
  // La unión de copias devuelve la fila al día 22 y el apunte se queda en [25,22]: rechazaba un acuse bueno con el mismo día a la vista.
  caso("mismo día a la vista que al empezar, tras juntar copias: el acuse sigue valiendo",()=>{
    const foto=l=>c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1)), dia=n=>"2026-12-"+n+"T12:00:00.000Z";
    const leeCon=(rows,nube,d)=>{ const k=c.keepCategoryChoices(rows,copia(nube).filter(e=>!c.expenseIsTombstoned(e,d)),HORA); return c.mergeExpensesFromCloud(k.prev,k.incoming,HORA,d,undefined,copia(nube)).list; };
    let l=[fila(1,"T1")], nube=[fila(1,"T1")]; const f=foto(l);
    const del=c.expenseDeletedSet({deleted:[c.expenseDeletionKey(fila(3,"T3",{date:dia(25)}))],expenses:[]});
    const banco=(acc,n,mas)=>{ nube=nube.map(e=>e.id===uuid(1)?con(e,{obAcc:acc,date:dia(n)}):e).concat(mas||[]); };
    banco("T3",25); l=leeCon(l,nube,{}); assert.deepEqual(copia(l).map(e=>[e.obAcc,e.date]),[["T3",dia(25)]]);
    l=leeCon(l,nube,del); assert.deepEqual(copia(l).filter(e=>!c.expenseIsTombstoned(e,del)).map(e=>[e.obAcc,e.date]),[["T1",dia(22)]]);
    banco("T1",22); l=leeCon(l,nube,del);
    banco("T3",22,[fila(2,"T2")]); l=leeCon(l,nube,del);
    const vis=copia(l).filter(e=>!c.expenseIsTombstoned(e,del));
    assert.deepEqual(vis.filter(e=>e.id===uuid(1)).map(e=>e.date.slice(0,10)),["2026-12-22","2026-12-22"],"mismo día a la vista");
    assert.notEqual(foto(l),f,"sin el estado de partida no se puede saber");
    assert.equal(c.expenseSourceActionSnapshot({_historyOwner:"yo",expenses:l},uuid(1),{expenses:[fila(1,"T1")]}),f);
  });
  // Se lee dos veces más: lo que queda no se mueve.
  const queda=(rows,nube,debe)=>{
    let r=lee(rows,nube); assert.deepEqual(cuentas(r.list),debe);
    for(const l of [c.mergeExpensesFromCloud(rows,copia(nube),HORA,{}).list,lee(r.list,nube).list]) assert.deepEqual(cuentas(l),debe);
    return r.list;
  };
  const A=fila(2,"T1"), B=fila(2,"T2");

  caso("la cuenta cambia una vez, dos, y vuelve",()=>{
    let l=[A]; for(const acc of ["T2","T3","T1"]) l=queda(l,[con(A,{obAcc:acc})],["2@"+acc]);
    const sin=con(A,{extId:undefined}); l=[sin]; for(const acc of ["T2","T1"]) l=queda(l,[con(sin,{obAcc:acc})],["2@"+acc]);
    queda([A],[con(B,{extId:undefined})],["2@T2"]); queda([sin],[B],["2@T2"]);
  });
  caso("la fusión avisa de que ha cambiado y la app lo guarda",()=>{
    assert.equal(c.mergeExpensesFromCloud([A],[copia(B)],HORA,{}).changed,true);
    const r=lee([A],[B]); assert.ok(r.changed||r.list[0]!==A,"la fila es otra");
    const igual=[A]; assert.equal(c.mergeExpensesFromCloud(igual,[copia(A)],HORA,{}).changed,false,"sin cambios no se reescribe nada"); assert.equal(c.cuentasDeLaNube(igual,[copia(A)]),igual);
  });
  caso("ids distintos no se unen por esto",()=>{
    queda([A,fila(3,"T2")],[A,fila(3,"T2")],["2@T1","3@T2"]);
    queda([fila(2,"T1",{extId:"r"}),fila(3,"T2",{extId:"r"})],[fila(2,"T1",{extId:"r"}),fila(3,"T2",{extId:"r"})],["2@T1","3@T2"]);
  });
  // Lo que la publicada dejó guardado doble: mismo id y todo casa, así que son la misma compra y manda la cuenta de la nube.
  caso("lo ya guardado en dos o tres filas se queda en una al leer, con lo que él puso",()=>{
    const v=(acc,mas)=>con(A,Object.assign({obAcc:acc},mas)), limpia=x=>con(copia(x),{obAccAntes:undefined});
    for(const rows of [[v("T1"),v("T2")],[v("T2"),v("T1")],[v("T1"),v("T2"),v("T3")],[v("T1",{date:"2026-12-21T12:00:00.000Z"}),v("T2")]])
      for(const acc of ["T1","T2","T4"]){ const l=queda(rows,[v(acc)],["2@"+acc]); assert.equal(l[0].date,A.date); }
    // Una categoría que solo era vieja no gana ni se queda protegida; la que él puso y no ha subido, sí, y se vuelve a mandar.
    for(const rows of [[v("T1",{category:"super"}),v("T2",{category:"ocio"})],[v("T2",{category:"ocio"}),v("T1",{category:"super"})]]) assert.deepEqual(limpia(lee(rows,[v("T3",{category:"casa"})]).list[0]),v("T3",{category:"casa"}));
    const suya={category:"ocio",catStale:["otros"]}, rancia={category:"otros",catStale:["otros"]};
    for(const rows of [[v("T1",suya),v("T2",rancia)],[v("T2",rancia),v("T1",suya)],[v("T1",suya),v("T2",suya)]]){ const r=lee(rows,[B]); assert.deepEqual(copia(r.list).map(e=>[e.obAcc,e.category]),[["T2","ocio"]]); assert.deepEqual(copia(r.recat.map(x=>x.cat)),["ocio"]); }
    const l=lee([v("T1",{note:"mía",noteEdited:true,noteEditAt:5,debtId:"d1",ownTransferRejected:true}),v("T2")],[B]).list;
    assert.deepEqual([l.length,l[0].note,l[0].debtId,l[0].ownTransferRejected],[1,"mía","d1",true]);
    // Si después se borra otra igual en esa cuenta, vuelve la de antes: la compra no desaparece.
    const junta=lee([v("T1"),B],[B]).list; assert.deepEqual(copia(junta[0].obAccAntes),[["T1","Tienda Ejemplo"]]);
    assert.deepEqual(copia(lee([v("T1"),v("T3",{obAccAntes:[["T1","Tienda Ejemplo"]]})],[B]).list[0].obAccAntes),[["T1","Tienda Ejemplo"],["T3","Tienda Ejemplo"]]);
    const del=c.expenseDeletedSet({deleted:[c.expenseDeletionKey(fila(9,"T2"))],expenses:[]}), k=c.mergeExpensesFromCloud(junta,[],HORA,del,undefined,[copia(B)]).list;
    assert.deepEqual(cuentas(k.filter(e=>!c.expenseIsTombstoned(e,del))),["2@T1"]);
    // Con otro día vuelve la de antes con el suyo, y sin rastro del que trajo el banco.
    const hoy=copia(con(B,{date:"2026-12-23T12:00:00.000Z"})), suelta=lee([v("T1")],[hoy]).list; assert.deepEqual(copia(suelta[0].obDia),[hoy.date,A.date]);
    const del2=c.expenseDeletedSet({deleted:[c.expenseDeletionKey(con(hoy,{id:uuid(9)}))],expenses:[]});
    assert.deepEqual(copia(c.mergeExpensesFromCloud(suelta,[],HORA,del2,undefined,[hoy]).list).filter(e=>!c.expenseIsTombstoned(e,del2)).map(e=>[e.obAcc,e.date,"obDia" in e]),[["T1",A.date,false]]);
    c.__f=v("T1"); vm.runInContext("ownTransferRecent.set(__f,7)",c); c.__p=c.cuentasDeLaNube([c.__f,v("T3")],[B])[0]; assert.equal(vm.runInContext("ownTransferRecent.get(__p)",c),7);
  });
  // Una de las copias puede no llevar cuenta, ser a mano o tener otra referencia: no se sabe cuál es, y se queda lo que hubiera.
  caso("con una copia que no casa no se elige ninguna",()=>{
    for(const mas of [{obAcc:undefined},{source:"manual"},{extId:"otra"},{obOrd:2}]) for(const rows of [[A,con(A,mas)],[con(A,mas),A]]) assert.equal(c.cuentasDeLaNube(rows,[B]),rows,JSON.stringify(mas));
  });
  caso("con otra referencia, otro importe u otro comercio no es la misma",()=>{
    queda([A],[con(B,{extId:"otra"})],["2@T1","2@T2"]);
    queda([A],[con(B,{amount:30})],["2@T1","2@T2"]);
    queda([A],[con(B,{merchant:"Comercio Beta",obName:"Comercio Beta"})],["2@T1","2@T2"]);
    queda([con(A,{obName:undefined})],[con(B,{merchant:"Comercio Beta",obName:undefined})],["2@T1","2@T2"]);
    // Otra fila del mismo banco con ese id hace dudar aunque no case: la que se corrige podía ser la otra.
    for(const mas of [{amount:30},{amount:-25,category:"ingreso"},{merchant:"Persona Inventada",obName:"Persona Inventada"}]) for(const rows of [[A,con(A,mas)],[con(A,mas),A]]) assert.equal(c.cuentasDeLaNube(rows,[B]),rows);
  });
  caso("un gasto renombrado por él sigue siendo la misma fila",()=>{
    for(const [f,g] of [[con(A,{merchant:"La tienda"}),B],[A,con(B,{merchant:"La tienda"})],[con(A,{obName:undefined}),con(B,{merchant:"La tienda"})]]) queda([f],[g],["2@T2"]);
  });
  caso("dos bancos con el mismo id y la misma referencia: cada fila sigue siendo de su banco (Chatin)",()=>{
    const a=con(A,{note:"Nota Alfa",noteEdited:true,noteEditAt:40}), b=con(A,{ent:"caixabank",obAcc:"B1",merchant:"Comercio Beta",obName:"Comercio Beta",category:"ocio",note:"Nota Beta",noteEdited:true,noteEditAt:90});
    const ve=l=>copia(l).map(e=>[e.ent,e.obAcc,e.merchant,e.category,e.note].join()).sort();
    for(const otro of [b,con(b,{merchant:A.merchant,obName:A.obName})]) for(const rows of [[a,otro],[otro,a]]) for(const acc of ["T2","B1"]){
      const debe=ve([con(a,{obAcc:acc}),otro]), n=[con(a,{obAcc:acc})]; let l=rows; for(let i=0;i<3;i++){ l=lee(l,n).list; assert.deepEqual(ve(l),debe); }
    }
  });
  caso("la referencia de cuando estaba pendiente también es la misma fila",()=>queda([con(A,{extId:"pend",obPending:true})],[con(B,{obPendingRef:"pend"})],["2@T2"]));
  caso("la nube con el mismo id en dos cuentas: no se toca",()=>{
    for(const nube of [[A,B],[B,A]]) queda([A],nube,["2@T1","2@T2"]);
    for(const nube of [[A,B],[B,A]]) assert.equal(c.cuentasDeLaNube([con(A,{category:"ocio",catStale:["otros"]})],nube)[0].obAcc,"T1","lo que puso no cambia de fila");
  });
  // Semilla 31273: la fila del móvil tenía el día 21 y la de la nube el 22; al volver a T1 contaba 50 por 25 y así se guardaba.
  caso("la cuenta y el día cambian: una sola fila, con el día de la nube, también en disco y al abrir en frío",()=>{
    const base={accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],fixed:[],flows:[],debts:[],oneoffs:[],deleted:[],_dataVer:6,_dynBalAnchored:true,_netoUnaCuenta:true,settings:{brokersOn:["trade_republic"]}};
    const en=(acc,d)=>con(A,{merchant:"Mi compra",obAcc:acc,date:"2026-12-"+d+"T10:00:00.000Z"}), ve=l=>copia(l).map(e=>e.obAcc+"/"+e.date.slice(8,10));
    let s=Object.assign({},base,{expenses:[en("T1","21")]});
    const paso=(n,debe)=>{ for(let i=0;i<2;i++){ s=Object.assign({},s,{expenses:lee(s.expenses,[n]).list}); assert.deepEqual(ve(s.expenses),[debe]);
      c.mcSaveRaw(c.mcStateKey(),copia(s)); assert.equal(c.mcLoadRaw(c.mcStateKey()).expenses.length,1); s=c.loadState(); assert.deepEqual(ve(s.expenses),[debe]); } };
    paso(en("T3","21"),"T3/21"); paso(en("T3","22"),"T3/21"); paso(en("T1","22"),"T1/22"); paso(en("T3","22"),"T3/22");
    const enero=con(B,{date:"2027-01-02T12:00:00.000Z"}); assert.deepEqual(copia(c.mergeExpensesFromCloud([A],[enero],HORA,{}).list).map(e=>e.date.slice(0,7)),["2027-01"],"cuenta en el mes que dice la nube");
  });
  // Semilla 508208: el móvil la tenía en T2 el día 21, la nube la movió por otras cuentas y la devolvió a T2 el 22. Al
  // llegar otra igual, deshacer el cambio la dejaba en T2 el 22 y no el 21, y el importador daba la nueva por ya guardada.
  caso("vuelve a su cuenta con otro día y el banco trae otra igual: la nueva entra",()=>{
    const en=(acc,d)=>con(fila(1,acc,{date:"2026-12-"+d+"T10:00:00.000Z",merchant:"Mi compra",obName:"Tienda Ejemplo"}),{extId:undefined}), ve=l=>copia(l).map(e=>e.obAcc+"/"+e.date.slice(8,10));
    const tx=id=>({id,date:"2026-12-22",amount:25,merchant:"Tienda Ejemplo",ent:"trade_republic",acc:"T2",status:"BOOK"});
    let l=[en("T2","21")]; for(const a of ["T3","T1","T2"]) l=lee(l,[en(a,"22")]).list;
    const mas=c.importObExpenses(Object.assign({accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],fixed:[],flows:[],debts:[],oneoffs:[],deleted:[],settings:{brokersOn:["trade_republic"]}},{expenses:l}),[tx(""),tx("r3")])||[];
    assert.deepEqual(copia(mas).map(e=>e.extId),["r3"]);
    assert.deepEqual(ve(l),["T2/22"]); assert.deepEqual(copia(l[0].obAccAntes).map(a=>a[0]+"/"+(a[2]||"").slice(8,10)),["T2/21","T3/","T1/"]);
    const s=c.separaConElBanco({expenses:l},[tx(""),tx("r3")]).expenses;
    assert.deepEqual(ve(s),["T2/21","T3/22","T1/22"],"como estaba sin el cambio: ni una copia más");
    // Con el nombre que tiene ahora, que es el que la nube le habría puesto en esa cuenta.
    assert.deepEqual(copia(c.separaConElBanco({expenses:[con(l[0],{merchant:"Otro nombre"})]},[tx(""),tx("r3")]).expenses).map(e=>e.merchant),["Otro nombre","Mi compra","Mi compra"]);
    // Si vuelve también el día, no queda nada apuntado de esa cuenta.
    assert.deepEqual(copia(lee(lee([en("T2","21")],[en("T3","22")]).list,[en("T2","21")]).list[0].obAccAntes).map(a=>a[0]+"/"+a[2].slice(8,10)),["T3/22"]);
  });
  caso("si el día lo puso él y no ha subido, su día se queda y no hay dos",()=>{
    const mia=con(A,{date:"2026-12-24T12:00:00.000Z",note:"mía",noteEdited:true}), del=c.expenseDeletedSet({deleted:[c.expenseDeletionKey(A)],expenses:[]});
    let l=[mia]; for(let i=0;i<3;i++){ l=c.mergeExpensesFromCloud(l,[copia(B)],HORA,del,undefined,[copia(B)]).list; assert.deepEqual(copia(l).map(e=>[e.obAcc,e.date.slice(8,10),e.note]),[["T2","24","mía"]]); }
  });
  // Semilla 903436: una lápida antigua tapa el día que trae la nube y se queda el de aquí. Al llegar otra igual, deshacer
  // el cambio dejaba en la cuenta nueva una copia con el día de aquí, que ya no tapaba nadie: dos por una.
  caso("con el día de aquí, si llega otra igual vuelve a haber una y no dos",()=>{
    const en=(n,acc,d,mas)=>con(fila(n,acc,{date:"2026-12-"+d+"T10:00:00.000Z"}),mas||{}), del=c.expenseDeletedSet({deleted:["2026-12-22|25|Tienda Ejemplo"],expenses:[]});
    const lista=(l,nube)=>c.mergeExpensesFromCloud(l,copia(nube),HORA,del,undefined,copia(nube)).list, n=en(1,"T2","22");
    let l=lista([en(1,"T1","21")],[n]); assert.deepEqual(copia(l).map(e=>[e.obAcc,e.date.slice(8,10),e.obAccAntes]),[["T2","21",[["T1","Tienda Ejemplo"],["T2","Tienda Ejemplo",n.date]]]]);
    for(let i=0;i<2;i++){ l=lista(l,[n,en(4,"T3","21",{obOrd:2,extId:undefined})]); assert.deepEqual(copia(l).filter(e=>!c.expenseIsTombstoned(e,del)).map(e=>+e.id.slice(-3)+"@"+e.obAcc),["1@T1","4@T3"]); }
    // Si en esa cuenta ya había estado con otro día, no se apunta dos veces.
    assert.deepEqual(copia(lista([en(1,"T1","21",{obAccAntes:[["T2","Tienda Ejemplo","2026-12-20T10:00:00.000Z"]]})],[n])[0].obAccAntes).map(a=>a[0]),["T2","T1"]);
  });
  // Semilla 1059852: guardada en dos cuentas, y la de antes con la referencia de otra igual. Al juntarlas se quedaba esa
  // referencia: al renombrarla en otro móvil, la lápida del nombre viejo no la reconocía y se veía dos veces.
  caso("al juntar dos copias manda la referencia de la que ya estaba en su cuenta",()=>{
    for(const ref of [undefined,"r5"]) for(const alReves of [false,true]){
      const alli=fila(1,"T3",{extId:ref}), n=fila(1,"T3",{extId:undefined}), m=con(n,{merchant:"Mi compra"}), rows=[fila(1,"T2",{extId:"r2"}),alli]; if(alReves) rows.reverse();
      const del=c.expenseDeletedSet({deleted:[c.expenseRenameKey(alli)],expenses:[]}), una=lee(rows,[n]).list;
      assert.deepEqual(copia(una).map(e=>[e.obAcc,e.extId]),[["T3",ref]]); assert.equal("extId" in una[0],!!ref);
      assert.deepEqual(copia(c.mergeExpensesFromCloud(una,[m],HORA,del,undefined,[m]).list).filter(e=>!c.expenseIsTombstoned(e,del)).map(e=>[e.obAcc,e.merchant]),[["T3","Mi compra"]]);
    }
  });
  caso("con el día cambiado también se vigilan las iguales del día de antes",()=>{
    const del=c.expenseDeletedSet({deleted:[c.expenseDeletionKey(fila(9,"T2",{date:"2026-12-24T12:00:00.000Z"}))],expenses:[]}), n=con(B,{date:"2026-12-24T12:00:00.000Z"});
    const l=c.mergeExpensesFromCloud([A],[copia(n)],HORA,{}).list; assert.deepEqual(copia(l[0].obAccAntes),[["T1","Tienda Ejemplo",A.date]]);
    assert.deepEqual(copia(c.cuentasDeLaNube(l,[con(A,{obAcc:"T3",date:"2026-12-25T12:00:00.000Z"})])[0].obAccAntes),[["T1","Tienda Ejemplo",A.date],["T2","Tienda Ejemplo",n.date]]);
    // Llega el borrado de otra igual en su sitio nuevo: vuelve la de antes, con su día.
    const v=c.mergeExpensesFromCloud(l,[],HORA,del,undefined,[copia(n)]).list.filter(e=>!c.expenseIsTombstoned(e,del)); assert.deepEqual(copia(v).map(e=>[e.obAcc,e.date]),[["T1",A.date]]);
    // Y si llega otra igual al día de antes, se deshace como con la cuenta: las dos compras siguen.
    const otra=fila(3,"T1"), w=c.mergeExpensesFromCloud(l,[copia(n),otra],HORA,{}).list; assert.ok(["2@T1","2@T2","3@T1"].every(x=>cuentas(w).includes(x)),cuentas(w).join());
    assert.equal(c.cuentasDeLaNube(l.concat(otra),[con(n,{obAcc:"T3"})])[0].obAcc,"T2","con otra igual en el día de antes no se cambia más");
    const sola=[l[0]]; assert.equal(c.separaIguales(sola,[copia(n)],{},[copia(n)]),sola);
  });
  // Él cambió el día en otro móvil y la fila vieja quedó borrada en la cuenta de antes: adoptarla escondía la compra.
  caso("la compra no desaparece si su sitio nuevo ya lo tiene otra fila borrada",()=>{
    const otroDia=con(A,{date:"2026-12-24T12:00:00.000Z"}), nube=[otroDia], rows=[con(A,{id:uuid(9)}),con(A,{obAcc:"T3"})];
    assert.equal(c.cuentasDeLaNube(rows,nube),rows);
    const del=c.expenseDeletedSet({deleted:[c.expenseDeletionKey(A)],expenses:[]}), l=c.mergeExpensesFromCloud(rows,copia(nube),HORA,del).list.filter(e=>!c.expenseIsTombstoned(e,del));
    assert.equal(l.length,1);
  });
  // Otra compra igual, ya borrada en la cuenta corregida: su lápida no lleva referencia y taparía esta (Chatin, 23/12/2026).
  // `debe`: las que cuentan. Se mira en el móvil que ya la tenía, en uno en frío y tres lecturas seguidas.
  const D=fila(9,"T2",{extId:"borrada-antes"}), vivas=(l,del)=>cuentas(l.filter(e=>!c.expenseIsTombstoned(e,del)));
  const con_=(...claves)=>c.expenseDeletedSet({deleted:claves,expenses:[]});
  // Como la app (`syncCloudExpenses`): la fusión no recibe las filas de la nube con lápida, solo sabe que siguen ahí.
  const leeCon=(rows,nube,del,todas)=>{ const k=c.keepCategoryChoices(rows,copia(nube).filter(e=>todas||!c.expenseIsTombstoned(e,del)),HORA); return c.mergeExpensesFromCloud(k.prev,k.incoming,HORA,del,undefined,todas?undefined:copia(nube)).list; };
  const cuenta=(rows,nube,del,debe)=>{ let l; for(const todas of [true,false]){ l=rows; for(let i=0;i<3;i++){ l=leeCon(l,nube,del,todas); assert.deepEqual(vivas(l,del),debe,todas?"con todas":"como la app"); } } return l; };
  caso("la lápida de otra compra igual no tapa la que cambia de cuenta",()=>{
    let s=c.lapidaPon({deleted:[]},c.expenseDeletionKey(D)); s.gemelos=c.pushGemelos([],[c.bankDeletionLink(D)]);
    const del=c.expenseDeletedSet(s); cuenta([A],[B],del,["2@T1"]);
    assert.ok(c.expenseIsTombstoned(D,del),"la borrada sigue borrada");
    // Deshacer aquel borrado: vuelve la otra, y se sigue contando esta.
    s=Object.assign(s,c.lapidaLevanta(s,c.expenseDeletionKey(D))); assert.deepEqual(vivas(leeCon([A],[B],c.expenseDeletedSet(s)),c.expenseDeletedSet(s)),["2@T2"]);
  });
  caso("lápida antigua, de otra cuenta, de otro nombre o con ordinal",()=>{
    const vieja=con_(c.keyOfExpense(D)), dos=con(D,{obOrd:2});
    cuenta([A],[B],vieja,[]);   // sin cuenta ya tapaba las dos en la publicada: ni resucita ni empeora
    for(const x of [con(D,{obAcc:"T1"}),con(D,{obAcc:"T3"}),con(D,{ent:"caixabank"}),con(D,{amount:30}),dos]) cuenta([A],[B],con_(c.expenseDeletionKey(x)),["2@T2"]);
    cuenta([con(A,{obOrd:2})],[con(B,{obOrd:2})],con_(c.expenseDeletionKey(dos)),["2@T1"]); cuenta([con(A,{obOrd:2})],[con(B,{obOrd:2})],con_(c.expenseDeletionKey(D)),["2@T2"]);
    // Renombrada: la tapa también la lápida con el nombre que dijo el banco.
    const mia=x=>con(x,{merchant:"Mi compra"});
    for(const [e,n] of [[mia(A),mia(B)],[mia(A),B],[A,mia(B)]]) cuenta([e],[n],con_(c.expenseDeletionKey(D)),["2@T1"]);
  });
  caso("la fila de antes ya estaba retirada: ni revive ni se pierde la de la nube",()=>{
    cuenta([A],[B],con_(c.expenseDeletionKey(A)),["2@T2"]);
    cuenta([A],[B],con_(c.expenseDeletionKey(A),c.expenseDeletionKey(D)),[]);
    // Retirada con el nombre viejo en la cuenta de antes y con el nuevo en la corregida: mover la resucitaba.
    const sin=con(A,{obName:undefined}), nueva=con(B,{obName:A.merchant,merchant:"Mi compra"}), r=con_(c.expenseDeletionKey(sin),c.expenseDeletionKey(nueva)); cuenta([sin],[nueva],r,[]);
  });
  caso("retirada aquí en las dos cuentas por su referencia: no tapa la de la nube, que no la trae",()=>{
    cuenta([A],[con(B,{extId:undefined})],con_(c.expenseDeletionKey(A),c.expenseRenameKey(B)),["2@T2"]);
  });
  caso("con otro ordinal no se sabe cuál de las iguales es: no se toca",()=>{
    const dos=x=>con(x,{obOrd:2}); for(const [e,n] of [[dos(A),B],[A,dos(B)]]){ const rows=[e]; assert.equal(c.cuentasDeLaNube(rows,[n]),rows); }
  });
  // La app reparte los ordinales por el nombre del banco: al entrar esta, la borrada pasaba a ser la segunda y volvía a contar.
  caso("una igual renombrada y ya borrada en la cuenta corregida no vuelve",()=>{
    const mia=con(D,{merchant:"Mi compra"}), del=con_(c.expenseDeletionKey(mia)); cuenta([mia,A],[B],del,["2@T1","2@T2"]); cuenta([A,mia],[B],del,["2@T1","2@T2"]);
  });
  caso("renombrar en el otro móvil no es borrar: sigue siendo una",()=>{
    const nueva=con(B,{merchant:"Mi compra"}), del=con_(c.expenseRenameKey(B)); assert.ok(c.expenseIsTombstoned(B,del));
    cuenta([A],[nueva],del,["2@T2"]);
  });
  caso("borrar y deshacer la propia, antes y después de cambiar de cuenta",()=>{
    const l=leeCon([A],[B],null), s0={deleted:[],expenses:copia(l)}, k=c.expenseDeletionKey(l[0]), s1=Object.assign({},s0,c.lapidaPon(s0,k));
    // Después: el borrado la quita de la nube y sigue borrada en el otro móvil, que ya la tenía cambiada; al deshacer vuelve una sola.
    cuenta(copia(l),[],c.expenseDeletedSet(s1),[]);
    // Con la fila aún en la nube no se sabe de cuál de las dos era la lápida: cuenta, como en la publicada.
    for(const rows of [copia(l),[A]]) cuenta(rows,[B],c.expenseDeletedSet(s1),["2@T1"]);
    const s2=Object.assign({},s1,c.lapidaLevanta(s1,k)); cuenta(copia(l),[B],c.expenseDeletedSet(s2),["2@T2"]); cuenta([A],[B],c.expenseDeletedSet(s2),["2@T2"]);
    // Antes: borrada en la cuenta de antes y deshecha.
    const a1=c.lapidaPon({deleted:[]},c.expenseDeletionKey(A)), a2=c.lapidaLevanta(a1,c.expenseDeletionKey(A)); cuenta([A],[B],c.expenseDeletedSet(a2),["2@T2"]);
  });
  caso("la lápida de la otra llega cuando esta ya había cambiado de cuenta",()=>{
    const del=(...acc)=>con_(...acc.map(a=>c.expenseDeletionKey(con(D,{obAcc:a})))), va=acc=>con(A,{obAcc:acc});
    const antes=(...x)=>x.map(q=>[q,"Tienda Ejemplo"]);
    let l=leeCon([con(A,{note:"mía",noteEdited:true})],[B],null); assert.deepEqual(copia(l[0].obAccAntes),antes("T1"));
    // La tapada se queda en la lista: guarda su hueco.
    const r=cuenta(l,[B],del("T2"),["2@T1"]), x=r.find(e=>e.obAcc==="T1"); assert.equal(x.note,"mía"); assert.ok(!("obAccAntes" in x)); assert.deepEqual(cuentas(r),["2@T1","2@T2"]);
    cuenta(l,[B],del("T1","T2"),[]); cuenta(l,[B],del("T1"),["2@T2"]); cuenta(leeCon([B],[B],null),[B],del("T2"),[]);
    // Dos cambios seguidos: vuelven las dos, como en la publicada. Y al volver a la primera no se guarda a sí misma.
    l=leeCon(l,[va("T3")],null); assert.deepEqual(copia(l[0].obAccAntes),antes("T1","T2")); cuenta(l,[va("T3")],del("T3"),["2@T1","2@T2"]); cuenta(l,[va("T3")],del("T3","T2"),["2@T1"]); cuenta(l,[va("T3")],del("T3","T1"),["2@T2"]);
    assert.deepEqual(copia(leeCon(l,[va("T1")],null)[0].obAccAntes),antes("T2","T3"));
    // El ordinal que le puso este móvil también cuenta: la de la nube no está tapada, pero esta sí.
    cuenta([con(B,{obOrd:2,obAccAntes:antes("T1")})],[B],con_(c.expenseDeletionKey(con(D,{obOrd:2}))),["2@T1"]);
    // Tapada solo la de la nube: la del móvil ya cuenta y no se mueve.
    const mia=[con(B,{merchant:"Mi compra",obName:undefined,obAccAntes:antes("T1")})]; assert.equal(c.separaIguales(mia,[],del("T2"),[con(B,{obName:undefined})]),mia);
    // Otra cuenta nueva a la vez, sin lápida: sigue siendo una. El nombre cambiado en el otro móvil no la tapa.
    cuenta(leeCon([A],[B],null),[va("T3")],del("T2"),["2@T3"]);
    cuenta(leeCon([A],[B],null),[con(B,{merchant:"Mi compra"})],con_(c.expenseRenameKey(B)),["2@T2"]);
    const renombrada=[con(B,{obAccAntes:antes("T1")})]; assert.equal(c.separaIguales(renombrada,[],con_(c.expenseRenameKey(B)),[con(B,{merchant:"Mi compra"})]),renombrada);
    c.__f=copia(B); c.__f.obAccAntes=antes("T1"); vm.runInContext("ownTransferRecent.set(__f,7)",c); c.__p=c.separaIguales([c.__f],[],del("T2"),[B])[0];
    assert.equal(c.__p.obAcc,"T1"); assert.equal(vm.runInContext("ownTransferRecent.get(__p)",c),7);
  });
  caso("con la lápida de por medio, la categoría puesta a mano sigue y se manda una vez",()=>{
    const del=con_(c.expenseDeletionKey(D)), e=con(A,{category:"ocio",catStale:["otros"]}), k=c.keepCategoryChoices([e],[copia(B)],HORA);
    assert.deepEqual(copia(k.recat.map(x=>[x.cat,x.expense.id])),[["ocio",A.id]]);
    const l=c.mergeExpensesFromCloud(k.prev,k.incoming,HORA,del).list, n=[con(B,{category:"ocio"})]; const otra=fila(3,"T4",{merchant:"Otra",obName:"Otra",category:"ocio",catStale:["otros"]});
    const suelta=c.keepCategoryChoices([otra,A],[con(otra,{catStale:undefined}),copia(B)],HORA).prev; assert.ok(!suelta[0].catStale); assert.equal(suelta[1].obAcc,"T1","soltar una no mueve las demás"); assert.deepEqual(vivas(l,del),["2@T1"]);
    const k2=c.keepCategoryChoices(l,n,HORA); assert.equal(k2.recat.length,0); assert.equal(c.mergeExpensesFromCloud(k2.prev,k2.incoming,HORA,del).list.find(x=>x.obAcc==="T1").category,"ocio");
  });
  /* Ocho lecturas del azar (Chatin, 23/12/2026): «id@cuenta», m = renombrada, #n = ordinal, ' = otro día. Pasos: «1>T3» el banco la cambia,
     «T1#2» llega la lápida de otra igual de esa cuenta, «*» la antigua, sin cuenta, «-» se deshace. `debe`: las que enseña la
     publicada (`app`, si con la lectura de la app enseña menos); ninguna puede faltar, las compras son de verdad. */
  const lee1=t=>{ const [,n,acc,m,o,d]=/^(\d)@(T\d)(m?)(?:#(\d))?('?)$/.exec(t); return fila(+n,acc,Object.assign(m?{merchant:"Mi compra"}:{},o?{obOrd:+o}:{},d?{date:"2026-12-23T12:00:00.000Z"}:{})); };
  const clave=t=>{ const o=t.split("#")[1], d=con(D,Object.assign({obAcc:t.slice(0,2)},o?{obOrd:+o}:{})); return t==="*"?c.keyOfExpense(D):c.expenseDeletionKey(d); };
  for(const [semilla,inicio,pasos,debe,app] of [
    [35019,"1@T1m#2 2@T1 3@T1","1>T3 T1#2","123"], [21514,"1@T1 2@T2 3@T1m#2","2>T3 1>T2 * 2>T2","13"], [23055,"1@T1#2 2@T2 3@T3","2>T1 3>T2 *","13"],
    [23055,"1@T1#2 2@T2 3@T3","2>T1 3>T2 * 1>T3","13"], [27866,"1@T1 2@T3 3@T1","2>T2 1>T3 *","13"], [30220,"1@T1m 2@T2","* 1>T3 T1 2>T1 -","12","1"],
    [51826,"1@T2' 2@T1 3@T2","1>T3 3>T3 * 2>T2","12","1"], [53320,"1@T3 2@T1 3@T2#2","* 2>T2 1>T1","13","3"]])
    for(const todas of [true,false]) caso("compras iguales y la lápida de otra, lectura "+semilla+(todas?" con todas":""),()=>{
      let nube=inicio.split(" ").map(lee1), l=copia(nube), del=[];
      for(const p of pasos.split(" ")){
        if(p[1]===">") nube=nube.map(e=>e.id===uuid(+p[0])?con(e,{obAcc:p.slice(2)}):e); else if(p==="-") del.pop(); else del.push(clave(p));
        l=leeCon(l,nube,con_(...del),todas);
      }
      const ve=new Set(vivas(l,con_(...del)).map(x=>x[0])); assert.deepEqual([...(todas?debe:app||debe)].filter(i=>!ve.has(i)),[],"faltan");
    });
  caso("otra igual que llega después deshace el cambio: la lista de la publicada, con sus ordinales",()=>{
    const pinta=l=>copia(l).map(e=>+e.id.slice(-3)+"@"+(e.obAcc||"-")+(e.obOrd?"#"+e.obOrd:"")+(e.merchant==="Mi compra"?"m":""));
    const l=lee([A],[B]).list, l2=(...o)=>pinta(lee(l,[B,...o]).list);
    assert.deepEqual(l2(fila(3,"T2")),["2@T1","2@T2","3@T2#2"]); assert.deepEqual(l2(fila(3,"T1")),["2@T1","2@T2","3@T1#2"]); assert.deepEqual(l2(fila(3,"T4")),["2@T1","2@T2","3@T4"]);
    // Igual por el nombre que él puso, por el del banco, sin referencia, de otro banco o un aviso.
    for(const mas of [{merchant:"Mi compra"},{obName:undefined},{extId:undefined},{ent:"caixabank"},{source:"macrodroid",obAcc:undefined,extId:undefined,ent:undefined,obName:undefined}]) assert.equal(cuentas(lee(l,[B,fila(3,"T4",mas)]).list).filter(x=>x[0]==="2").length,2,JSON.stringify(mas));
    // Lo que no es igual no lo deshace: otro día, otro importe, otro nombre, un apunte a mano.
    for(const mas of [{date:"2026-12-20T12:00:00.000Z"},{amount:30},{merchant:"Otra",obName:"Otra"},{source:"manual",obAcc:undefined}]) assert.deepEqual(cuentas(lee(l,[B,fila(3,"T4",mas)]).list).filter(x=>x[0]==="2"),["2@T2"],JSON.stringify(mas));
    // Va a ser igual con el nombre o el importe que trae la nube.
    const otra=con(A,{obName:undefined}), m=lee([otra],[con(otra,{obAcc:"T2"})]).list; assert.equal(m[0].obAcc,"T2");
    assert.equal(cuentas(lee(m,[con(B,{merchant:"Mi compra"}),fila(3,"T4",{merchant:"Mi compra",obName:"Mi compra"})]).list).filter(x=>x[0]==="2").length,2);
    // La copia vuelve con el nombre que tenía: si no, otra sin referencia se daba por ella.
    const n=lee(l,[con(B,{merchant:"Mi compra"})]).list; assert.deepEqual(pinta(n),["2@T2m"]);
    assert.deepEqual(pinta(lee(n,[con(B,{merchant:"Mi compra"}),fila(4,"T1",{merchant:"Mi compra",extId:undefined})]).list).sort(),["2@T1","2@T2m","4@T1m"]);
    // Cada copia en su sitio: la de antes donde estaba y la corregida al final, que es como reparte los ordinales la publicada.
    assert.deepEqual(pinta(c.separaIguales(l.concat(fila(3,"T1"),fila(5,"T1",{amount:9})),[])),["2@T1","3@T1","5@T1","2@T2"]);
    // Nada que separar: la misma lista. Y una lectura vacía no toca nada.
    assert.equal(c.separaIguales(l,[B],con_(),[B]),l); assert.equal(c.separaIguales([A],[B]).length,1); assert.deepEqual(cuentas(lee(l,[]).list),["2@T2"]);
  });
  caso("el banco sigue pudiendo meter otra compra igual donde se borró una",()=>{
    const mete=(l,del,acc)=>copia(c.importObExpenses({accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],expenses:l,deleted:del,fixed:[],flows:[],debts:[],oneoffs:[],settings:{brokersOn:["trade_republic"]}},
      [{id:"nueva",date:"2026-12-22",amount:25,merchant:"Tienda Ejemplo",ent:"trade_republic",acc,status:"BOOK"}])).filter(e=>!e.possibleDup).length;
    const l=leeCon([A],[B],null);
    // Aquí se había borrado una igual (T1) y la de la lista venía de allí: su hueco sigue siendo suyo.
    const k1=[c.expenseDeletionKey(con(D,{obAcc:"T1"}))]; assert.equal(mete([A],k1,"T1"),1); assert.equal(mete(l,k1,"T1"),1);
    // La ya borrada tampoco deja su hueco al cambiar de cuenta.
    assert.equal(mete([A],k1,"T1"),1); assert.equal(mete(leeCon([A],[B],con_(...k1)),k1,"T1"),1);
    // Y la que se deshizo por una lápida guarda el suyo.
    const k2=[c.expenseDeletionKey(D)]; assert.equal(mete(leeCon(l,[B],con_(...k2)),k2,"T2"),1); assert.equal(mete(l,k2,"T2"),1);
  });
  /* Lo que trae el banco (semillas 752060 y 759623, 23/12/2026). Como la app: primero deshace, luego importa. */
  const TR=(expenses,deleted)=>({accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],expenses,deleted:deleted||[],fixed:[],flows:[],debts:[],oneoffs:[],settings:{brokersOn:["trade_republic"]}});
  const tx=(id,acc,mas)=>Object.assign({id,date:"2026-12-22",amount:25,merchant:"Tienda Ejemplo",ent:"trade_republic",acc,status:"BOOK"},mas||{});
  const trae=(l,txs,n)=>{ const s=c.separaConElBanco(TR(l),txs); return copia(c.importObExpenses(s,txs)||[]).map(e=>con(e,{id:uuid(n)})).concat(copia(s.expenses)); };
  caso("el banco trae otra igual sin referencia en la cuenta de antes: se deshace, y la siguiente entra",()=>{
    const l=trae(lee([A],[B]).list,[tx(null,"T1")],3); assert.deepEqual(cuentas(l),["2@T1","2@T2"]); assert.ok(!l.some(e=>e.obAccAntes));
    // 752060: la siguiente llega por la nube. 759623: la trae el banco. Las dos se ven, como en la publicada.
    assert.deepEqual(cuentas(lee(lee(l,[con(B,{merchant:"Mi compra"})]).list,[con(B,{merchant:"Mi compra"}),fila(4,"T1")]).list),["2@T1","2@T2","4@T1"]);
    assert.deepEqual(cuentas(trae(l,[tx(null,"T1"),tx("r4","T1")],4)),["2@T1","2@T2","4@T1"]);
    // Quien importe sin pasar antes por ahí decide lo mismo.
    assert.equal((c.importObExpenses(TR(lee([A],[B]).list),[tx(null,"T1")])||[]).length,0);
  });
  caso("lo que trae el banco es ella misma, o no se le parece: el cambio sigue",()=>{
    const l=lee([A],[B]).list, igual=(l,...txs)=>{ const s=TR(l); return c.separaConElBanco(s,txs)===s; };
    for(const t of [tx("r2","T2"),tx("r2","T1"),tx(null,"T2"),tx(null,null)]) assert.ok(igual(l,t),JSON.stringify(t));
    for(const mas of [{date:"2026-12-20"},{amount:30},{merchant:"Otra"},{ent:"caixabank",merchant:"Otra"}]) assert.ok(igual(l,tx(null,"T1",mas)),JSON.stringify(mas));
    const sin=lee([con(A,{extId:undefined})],[con(B,{extId:undefined})]).list; assert.ok(igual(sin,tx(null,"T2")));
    assert.ok(igual(lee([con(A,{merchant:"Mi compra"})],[con(B,{merchant:"Mi compra"})]).list,tx(null,"T2")));
    assert.ok(igual([con(l[0],{obPendingRef:"p2"})],tx("p2","T2"))); assert.ok(igual([A],tx("r9","T1"))); assert.ok(igual(l)); assert.equal(c.separaConElBanco(TR(l),null).expenses,l);
    // La pendiente que se contabiliza con otra referencia.
    const feed=[{aspsp:"Trade Republic",ok:true,syncFrom:"2026-12-01",accounts:[{ok:true,iban:"T2",transactions:[{ext_id:"b2",date:"2026-12-22",amount:25,merchant:"Tienda Ejemplo",status:"BOOK"}]}]}];
    const s=TR([con(l[0],{obPending:true})]); assert.equal(c.separaConElBanco(s,c.flattenBankTx(feed),feed),s);
  });
  // La retención que el banco suelta se esconde por su id (26/12/2026). Con una copia por cuenta, al cobrarse contaban todas: 50 de 25.
  caso("la retención escondida que ya cambió de cuenta sigue siendo una, y al cobrarse cuenta una vez",()=>{
    const p=con(lee([con(A,{obPending:true})],[con(B,{obPending:true})]).list[0],{}), clave=c.obRetiradaKey(p), del=con_(clave);
    assert.ok(p.obAccAntes); const l=leeCon([p],[con(B,{obPending:true})],del); assert.deepEqual(cuentas(l),["2@T2"]); assert.deepEqual(vivas(l,del),[]);
    // Se cobra con otra referencia, aunque la respuesta no diga desde qué día lee.
    for(const syncFrom of ["2026-12-01",undefined]){
      const feed=[{aspsp:"Trade Republic",ok:true,syncFrom,accounts:[{ok:true,iban:"T2",transactions:[{ext_id:"b2",date:"2026-12-22",amount:25,merchant:"Tienda Ejemplo",status:"BOOK"}]}]}];
      const s=TR(l,[clave]); assert.equal(c.separaConElBanco(s,c.flattenBankTx(feed),feed),s,String(syncFrom));
    }
  });
  caso("lo que trae el banco es otra igual, o no se sabe: el cambio se deshace",()=>{
    const l=lee([A],[B]).list, dos=(l,...txs)=>assert.deepEqual(cuentas(c.separaConElBanco(TR(l),txs).expenses),["2@T1","2@T2"],JSON.stringify(txs));
    dos(l,tx(null,"T1")); dos(l,tx("r4","T2")); dos(l,tx("r4","T1")); dos(l,tx(null,"T4")); dos(l,tx(null,"T2"),tx(null,"T2")); dos(l,tx("r2","T1",{ent:"caixabank"}));
    dos(lee([con(A,{merchant:"Mi compra"})],[con(B,{merchant:"Mi compra"})]).list,tx(null,"T1"));
    for(const [amount,merchant] of [[25,"Compra"],[-25,"Ingreso"]]){ const x={amount,merchant,obName:merchant}; dos(lee([con(A,x)],[con(B,x)]).list,tx(null,"T1",{amount,merchant:""})); }
  });
  // El día lo puso él (26/12/2026): se separaba en cada lectura y la siguiente la volvía a juntar.
  caso("con su referencia es ella aunque él le cambiara el día: el cambio sigue",()=>{
    const dia=n=>"2026-12-"+n+"T12:00:00.000Z", e=fila(2,"T2",{date:dia(20),obAccAntes:[["T1","Tienda Ejemplo",dia(22)]]}), sigue=(l,...txs)=>{ const s=TR(l); assert.equal(c.separaConElBanco(s,txs),s,JSON.stringify(txs)); };
    sigue([e],tx("r2","T2")); sigue([con(e,{obPendingRef:"p2"})],tx("p2","T2"));
    const partida=(l,...txs)=>c.separaConElBanco(TR(l),txs).expenses.length-l.length;
    assert.equal(partida([e],tx("r4","T2")),1); assert.equal(partida([con(e,{extId:undefined})],tx(null,"T2")),1,"sin referencia no se sabe");
    // La misma referencia con otro importe es otro movimiento.
    assert.equal(partida([e,fila(3,"T2",{amount:30,obAccAntes:[["T1","Tienda Ejemplo"]]})],tx("r2","T1",{amount:30})),1);
  });
  caso("la que él borró no vuelve en la cuenta de antes cuando llega otra igual",()=>{
    const l=lee([A],[B]).list, clave=c.expenseDeletionKey(l[0]), del=con_(clave), G=fila(3,"T1");
    assert.deepEqual(vivas(leeCon(l,[G],del),del),["3@T1"]);
    const s=TR(l,[clave]); assert.equal(c.separaConElBanco(s,[tx("r3","T1")]),s);
  });
  caso("si en la cuenta corregida hay otro movimiento calcado, no se toca; tampoco con otro ordinal",()=>{
    const G=fila(3,"T1"), g=con(G,{obAcc:"T2"});
    for(const [rows,nube] of [[[A,G],[B,g]],[[G,A],[g,B]],[[A],[B,g]],[[A,g],[B]]]) assert.equal(c.cuentasDeLaNube(rows,nube),rows);
    queda([A,con(G,{obOrd:2})],[B,con(g,{obOrd:2})],["2@T1","2@T2","3@T1","3@T2"]);
    // Al revés: la del móvil era la unión de las dos y el banco solo mueve una; o la otra no trae cuenta.
    for(const [rows,nube] of [[[G],[g,A]],[[G],[A,g]],[[A,con(G,{obAcc:undefined})],[B]],[[A],[B,con(G,{obAcc:undefined})]],[[A],[B,con(G,{obAcc:undefined,extId:undefined,source:"macrodroid"})]]]) assert.equal(c.cuentasDeLaNube(rows,nube),rows);
    // Otro movimiento con la misma referencia, aunque no se parezca: la app los daría por el mismo.
    for(const mas of [{date:"2026-12-24T12:00:00.000Z"},{amount:30},{merchant:"Persona Inventada",obName:"Persona Inventada"}]) for(const acc of ["T1","T2",undefined]){ const o=con(G,Object.assign({extId:"r2",obAcc:acc},mas));
      for(const [rows,nube] of [[[A,o],[B]],[[A],[B,o]]]) assert.equal(c.cuentasDeLaNube(rows,nube),rows); }
    // Igual por el nombre que solo tiene la del móvil o solo la de la nube.
    const Mi=x=>con(x,{merchant:"Mi compra"}), otra=con(G,{merchant:"Mi compra",obName:"Mi compra",obAcc:"T4"});
    for(const [e,n] of [[Mi(A),B],[A,Mi(B)]]) assert.equal(c.cuentasDeLaNube([e,otra],[n])[0].obAcc,"T1"); assert.equal(c.cuentasDeLaNube([A,otra],[B])[0].obAcc,"T2");
    // La misma referencia en otro banco es de otro.
    assert.equal(c.cuentasDeLaNube([A,con(G,{extId:"r2",ent:"caixabank",amount:30})],[B])[0].obAcc,"T2");
    // Dos sin referencia no comparten ninguna.
    assert.equal(c.cuentasDeLaNube([con(A,{extId:undefined}),con(G,{extId:undefined,amount:30})],[B])[0].obAcc,"T2");
    // Un apunte a mano no es del banco: no estorba.
    assert.equal(c.cuentasDeLaNube([A,con(G,{source:"manual",obAcc:undefined,extId:"r2"})],[B])[0].obAcc,"T2");
    // Calcado en otra cuenta o en otro banco también hace dudar; de otro día, no.
    for(const otro of [con(G,{obAcc:"T4"}),con(g,{ent:"caixabank"})]) assert.equal(c.cuentasDeLaNube([A,otro],[B])[0].obAcc,"T1");
    assert.equal(c.cuentasDeLaNube([A,con(g,{date:"2026-12-20T12:00:00.000Z"})],[B])[0].obAcc,"T2");
  });
  caso("otro banco, un apunte a mano o un id que no es de la nube: no se corrige",()=>{
    const cta=(f,g)=>c.cuentasDeLaNube([f],[g])[0].obAcc;
    assert.equal(cta(A,B),"T2");
    assert.equal(cta(A,con(B,{ent:"caixabank"})),"T1");
    assert.equal(cta(con(A,{source:"manual"}),B),"T1"); assert.equal(cta(A,con(B,{source:"manual"})),"T1");
    assert.equal(cta(con(A,{id:"x1"}),con(B,{id:"x1"})),"T1");
    assert.equal(cta(con(A,{obAcc:undefined}),B),undefined,"sin cuenta conocida decide lo de siempre");
  });
  caso("la categoría puesta a mano sin subir sigue y se vuelve a mandar",()=>{
    const r=lee([con(A,{category:"ocio",catStale:["otros"]})],[B]);
    assert.deepEqual(cuentas(r.list),["2@T2"]); assert.equal(r.list[0].category,"ocio"); assert.deepEqual(copia(r.recat.map(x=>[x.cat,x.expense.obAcc])),[["ocio","T2"]]);
  });
  caso("lo que él puso en la fila no se pierde al cambiar de cuenta",()=>{
    const mio={category:"super",debtId:"d1",note:"regalo",noteEdited:true,ownTransferRejected:true,cuotaPend:true,expenseEditPending:true,renamePending:{merchant:"Puesto por mi",at:1}};
    assert.deepEqual(copia(c.cuentasDeLaNube([con(A,mio)],[B])[0]),con(B,Object.assign({obAccAntes:[["T1","Tienda Ejemplo"]]},mio)));
  });
  caso("el traspaso recién contestado sigue siendo reciente",()=>{
    c.__f=copia(A); vm.runInContext("ownTransferRecent.set(__f,7)",c); c.__p=c.cuentasDeLaNube([c.__f],[B])[0];
    assert.equal(c.__p.obAcc,"T2"); assert.equal(vm.runInContext("ownTransferRecent.get(__p)",c),7);
  });
  return fallos;
}

const bien=suite(cargar()); assert.deepEqual(bien,[],bien.join("\n"));
// La app compara fila a fila: con la cuenta ya corregida por `keepCategoryChoices`, `changed` puede venir en falso.
assert.match(source("src/modules/11-app-main.js"),/const igual=!merged\.changed && next\.length===\(prev\.expenses\|\|\[\]\)\.length\n\s+&& next\.every\(function\(e,i\)\{ return e===\(prev\.expenses\|\|\[\]\)\[i\]; \}\);/);

// Lo deshecho se queda en el estado: si solo lo viera el importador, la siguiente igual volvería a fundirse.
assert.match(source("src/modules/11-app-main.js"),/prev=separaConElBanco\(prev, txs, links\);\n\s+const imported=importObExpenses\(prev, txs, links\);/);

// Cada regla, rota en memoria: el banco de arriba tiene que verlo.
const MUTANTES=[
  ["prevList=cuentasDeLaNube(separaIguales(prevList,incoming,delSet,leidas),incoming,delSet,true,readStartedAt);",""],
  ["prevList=cuentasDeLaNube(separaIguales(prevList,incoming,delSet,leidas),incoming,delSet,true,readStartedAt);","prevList=cuentasDeLaNube(prevList,incoming,delSet,true,readStartedAt);"],
  ["separaIguales(prevList,incoming,delSet,leidas),incoming,delSet,true,readStartedAt);","separaIguales(prevList,incoming,delSet,leidas),incoming,null,true,readStartedAt);"],
  ["leidas),incoming,delSet,true,readStartedAt);","leidas),incoming,delSet);"],
  ["separaIguales(prevList,incoming,delSet,leidas)","separaIguales(prevList,incoming,delSet)"],
  ["separaIguales(prevList,incoming,delSet,leidas)","separaIguales(prevList,incoming)"],
  ["separaIguales(prevList,incoming,delSet,leidas)","separaIguales(prevList,null,delSet,leidas)"],
  // separaIguales
  ["return [e.merchant||\"\",comercioDelBanco(e)]","return [comercioDelBanco(e)]"],
  ["return [e.merchant||\"\",comercioDelBanco(e)]","return [e.merchant||\"\"]"],
  ["return keyOfExpenseLegacy(Object.assign({},e,{merchant:m}))","return keyOfExpense(Object.assign({},e,{merchant:m}))"],
  ["importes.add(n.amount); clavesDeIgual(n).forEach(function(k){ suyas.push(k); });",""],
  ["(leidas||incoming||[]).forEach(function(n){ if(n&&movidas","(incoming||[]).forEach(function(n){ if(n&&movidas"],
  ["return n&&!delSet[","return !delSet["],
  ["&&expenseIsTombstoned(e,delSet)&&expenseIsTombstoned(refresh","&&expenseIsTombstoned(refresh"],
  ["&&!delSet[\"expense-id|\"+e.id+\"|\"+e.extId]&&","&&"],
  ["&&expenseIsTombstoned(refreshExpenseFromCloud(e,n),delSet); };","; };"],
  ["rows.concat(incoming||[]).filter(function(x){","rows.filter(function(x){"],
  ["rows.concat(incoming||[]).filter(function(x){","(incoming||[]).filter(function(x){"],
  ["||borrada(e)||","||"],
  ["return !sigue.has(e.id)&&expenseIsTombstoned","return expenseIsTombstoned"],
  ["return !sigue.has(e.id)&&expenseIsTombstoned(e,delSet);","return !sigue.has(e.id);"],
  ["!tapada(e)&&!clavesDeIgual(e)","!clavesDeIgual(e)"],
  ["clavesDeIgual(e).concat(movidas.get(e.id)).concat","clavesDeIgual(e).concat"],
  [".concat(clavesDeAntes(e)).some",".some"],
  ["de.has(k)&&de.get(k)!==e.id","de.get(k)===null"],
  ["de.has(k)&&de.get(k)!==e.id","de.get(k)!==e.id"],
  ["concat(volvio?[]:[[e.obAcc,e.merchant]]).forEach","concat([]).forEach"],
  ["concat(volvio?[]:[[e.obAcc,e.merchant]]).forEach","concat([[e.obAcc,e.merchant]]).forEach"],
  ["merchant:a[0]===e.obAcc?e.merchant:a[1],","merchant:a[1],"],
  ["merchant:a[0]===e.obAcc?e.merchant:a[1],",""],
  ["return cambia?out.concat(alFinal):rows;","return alFinal.length?out.concat(alFinal):rows;"],
  ["date:a[2]||e.date}","date:e.date}"],
  ["date:a[2]||e.date}","date:a[2]}"],
  [" delete x.obAccAntes;",""],
  // El día que trajo el banco
  ["return d[0]===d[1]?d.slice(2):d;","return d;"],
  ["return d[0]===d[1]?d.slice(2):d;","return d.slice(0,1);"],
  ["return d[0]===d[1]?d.slice(2):d;","return e.obDia?d.slice(2):d;"],
  ["if(d.length>1||d[0]!==x.date) x.obDia","if(d[0]!==x.date) x.obDia"],
  ["if(d.length>1||d[0]!==x.date) x.obDia","if(d.length>1) x.obDia"],
  ["x.obDia=[x.date].concat(d); else delete x.obDia;","x.obDia=[x.date].concat(d);"],
  [" delete x.obAccAntes; apuntaDia(x,e);"," delete x.obAccAntes;"],
  [" delete x.obAccAntes; apuntaDia(x,e);"," delete x.obAccAntes; delete x.obDia;"],
  ["apuntaDia(y,ellas[0]);",""],
  ["apuntaDia(y,ellas[0]);","apuntaDia(y,x);"],
  ["      if(ownTransferRecent.has(e)) ownTransferRecent.set(x,ownTransferRecent.get(e));\n",""],
  ["(i<e.obAccAntes.length?out:alFinal).push(x);","out.push(x);"],
  ["(i<e.obAccAntes.length?out:alFinal).push(x);","alFinal.push(x);"],
  // cuentasDeLaNube
  ["expenseIsTombstoned(refreshExpenseFromCloud(x,n),delSet)","false"],
  ["expenseIsTombstoned(refreshExpenseFromCloud(x,n),delSet)","expenseIsTombstoned(x,delSet)"],
  ["[x.obAcc,n.obAcc,\"\"].some","[n.obAcc,\"\"].some"],
  ["[x.obAcc,n.obAcc,\"\"].some","[x.obAcc,\"\"].some"],
  ["[x.obAcc,n.obAcc,\"\"].some","[x.obAcc,n.obAcc].some"],
  ["return sitio(x,acc).concat(sitio(n,acc))","return sitio(n,acc)"],
  ["return sitio(x,acc).concat(sitio(n,acc))","return sitio(x,acc)"],
  ["return clavesDeIgual(e).concat(e.extId","return [].concat(e.extId"],
  ["concat(e.extId?[JSON.stringify([expenseBankOf(e),acc?String(acc):\"\",\"r\",e.extId])]:[])","concat([])"],
  ["JSON.stringify([expenseBankOf(e),acc?","JSON.stringify([acc?"],
  ["if(antes.some(function(b){ return b[0]===a[0]; })||","if("],
  ["||a[0]===n.obAcc&&(!de[2]||dia({date:de[2]})===dia(buena))) return;",") return;"],
  ["||a[0]===n.obAcc&&(!de[2]||dia({date:de[2]})===dia(buena))) return;","||a[0]===n.obAcc) return;"],
  ["(!de[2]||dia({date:de[2]})===dia(buena))","!de[2]"],
  ["(x.obAccAntes||[]).concat([[x.obAcc,x.merchant]])","[[x.obAcc,x.merchant]]"],
  ["a[2]||dia(x)===dia(buena)?a:[a[0],a[1],x.date]","a"],
  ["a[2]||dia(x)===dia(buena)?a:[a[0],a[1],x.date]","dia(x)===dia(buena)?a:[a[0],a[1],x.date]"],
  ["a[2]||dia(x)===dia(buena)?a:[a[0],a[1],x.date]","a[2]?a:[a[0],a[1],x.date]"],
  ["y=Object.assign({},x,{obAcc:n.obAcc,date","y=Object.assign({},n,{obAcc:n.obAcc,date"],
  ["    if(mia&&!antes.some(function(b){ return b[0]===n.obAcc; })) antes.push([n.obAcc,n.merchant,n.date]);\n",""],
  ["if(mia&&!antes.some(function(b){ return b[0]===n.obAcc; })) antes","if(mia) antes"],
  ["if(mia&&!antes.some(function(b){ return b[0]===n.obAcc; })) antes","if(!antes.some(function(b){ return b[0]===n.obAcc; })) antes"],
  ["antes.push([n.obAcc,n.merchant,n.date]);","antes.push([n.obAcc,n.merchant]);"],
  ["      if(alli){ if(alli.extId) y.extId=alli.extId; else delete y.extId; }\n",""],
  ["if(alli.extId) y.extId=alli.extId; else delete y.extId;","delete y.extId;"],
  ["if(alli.extId) y.extId=alli.extId; else delete y.extId;","if(!alli.extId) delete y.extId;"],
  ["if(alli.extId) y.extId=alli.extId; else delete y.extId;","y.extId=alli.extId;"],
  ["date:dia(x)===dia(buena)?x.date:buena.date,",""],
  ["const buena=mia||n,","const buena=n,"],
  ["clavesDeAntes(x).some(ocupa,x)||",""],
  ["if(!ellas.every(function(x){ return esElla(x,n); })) return;",""],
  ["if(fusion&&donde.length>1) x=","if(false) x="],
  ["||e.catStale.indexOf(e.category)<0) stale[k]=i;",") stale[k]=i;"],
  ["if(stale[k]==null||e.catStale.indexOf(e.category)<0) stale[k]=i;","stale[k]=i;"],
  ["out.prev=(antes||[]).slice();","out.prev=prevList.slice();"],
  ["const out={ prev:prevList, incoming:incoming, recat:[] };","const out={ prev:cuentasDeLaNube(prevList,incoming), incoming:incoming, recat:[] };"],
  ["&&obOrdinalOf(e)===obOrdinalOf(n)",""],
  ["deduped=unique!==antes;","deduped=unique!==prevList;"],
  ["===String(e.obAcc)?e:null);","===String(e.obAcc)?e:e);"],
  ["&&!isManualExpenseSource(e.source)&&expenseBankOf(e); };","&&expenseBankOf(e); };"],
  ["return deBanco(e)&&isExpenseUuid","return isExpenseUuid"],
  ["&&isExpenseUuid(e.id)&&casa","&&casa"],
  ["return e&&e.id&&e.obAcc&&","return e&&e.id&&"],
  ["&&casa(e,n)&&","&&"],
  ["return expenseBankOf(e)===expenseBankOf(n)&&e.amount","return e.amount"],
  ["&&e.amount===n.amount&&comercioDelBanco","&&comercioDelBanco"],
  ["&&comercioDelBanco(e)===comercioDelBanco(n); };","; };"],
  ["return e.obName!=null?e.obName:(e.merchant||\"\");","return e.merchant||\"\";"],
  ["return e.obName!=null?e.obName:(e.merchant||\"\");","return e.obName;"],
  ["      &&!(e.extId&&n.extId&&e.extId!==n.extId&&e.extId!==n.obPendingRef);",";"],
  ["&&e.extId!==n.extId&&e.extId!==n.obPendingRef","&&e.extId!==n.extId"],
  ["return expenseBankOf(e)+\"|\"+e.id;","return e.id;"],
  ["id!==undefined&&id!==this.id","id!==undefined"],
  ["if(!x||isManualExpenseSource(x.source)) return;","if(!x) return;"],
  ["if(!x||isManualExpenseSource(x.source)) return;","if(!deBanco(x)) return;"],
  ["id===undefined||id===x.id?x.id:null","x.id"],
  ["if(ownTransferRecent.has(ellas[j])) ","if(false) "],
];
const nucleo=source("src/modules/"+CORE), desde=nucleo.indexOf("function comercioDelBanco("), vivos=[];
for(const [de,a] of MUTANTES){
  const i=nucleo.indexOf(de,desde); if(desde<0||i<0){ vivos.push("sin ancla: "+de.slice(0,70)); continue; }
  if(!suite(cargar(s=>s.slice(0,i)+a+s.slice(i+de.length))).length) vivos.push(de.slice(0,90)+" → "+a.slice(0,50));
}
const DEL_BANCO=[["delete row.obAcc;",""],["delete row.obAccAntes;",""],["row.date=[dia?dia[2]:e.date].concat(","row.date=[].concat("],["row.date=[dia?dia[2]:e.date].concat(","row.date=[e.date].concat("],["?vio:e));delete","?vio:e).slice(0,1));delete"],["vio&&diaVisto(vio)===diaVisto(e)?vio:e","e"],["vio&&diaVisto(vio)===diaVisto(e)?vio:e","vio||e"],["delete row.obDia;",""],
  ["  s=separaConElBanco(s,txs,links);\n",""],
  ["obReconcilePending(s.expenses,txs,links).expenses.filter(cambiada)","s.expenses.filter(cambiada)"],
  ["if(!(txs||[]).length||","if("],
  ["(tx.amount<0?\"Ingreso\":\"Compra\"),source","\"Compra\",source"],
  ["(tx.amount<0?\"Ingreso\":\"Compra\"),source","\"Ingreso\",source"],
  ["if(expenseBankOf(e)!==tx.ent||e.amount","if(e.amount"],
  ["||e.amount!==tx.amount) return false;",") return false;"],
  ["if(tx.id) return tx.id===","if(tx.id&&clavesDeIgual(e).includes(k)) return tx.id==="],
  ["return clavesDeIgual(e).includes(k)&&(","return ("],
  ["separaIguales(s.expenses,otras,expenseDeletedSet(s))","separaIguales(s.expenses,otras)"],
  ["return tx.id===e.extId||tx.id===e.obPendingRef;","return tx.id===e.extId;"],
  ["return tx.id===e.extId||tx.id===e.obPendingRef;","return tx.id===e.obPendingRef;"],
  ["return tx.id===e.extId||tx.id===e.obPendingRef;","return true;"],
  ["(!tx.acc||String(tx.acc)===String(e.obAcc))&&!sola[e.id]","!sola[e.id]"],
  ["(!tx.acc||String(tx.acc)===String(e.obAcc))&&!sola[e.id]","String(tx.acc)===String(e.obAcc)&&!sola[e.id]"],
  ["(!tx.acc||String(tx.acc)===String(e.obAcc))&&!sola[e.id]","(!tx.acc||String(tx.acc)===String(e.obAcc))"],
];
for(const [de,a] of DEL_BANCO) if(!suite(cargar(s=>{ assert.ok(s.includes(de),de); return s.replace(de,()=>a); },"08-motor-bank.js")).length) vivos.push(de.slice(0,90)+" → "+a.slice(0,50));
assert.deepEqual(vivos,[],"mutantes vivos");
console.log("cuenta-corregida OK ("+(MUTANTES.length+DEL_BANCO.length)+" mutantes cazados)");
