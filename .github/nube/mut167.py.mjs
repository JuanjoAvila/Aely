import subprocess
import sys; R=sys.argv[1]+"/"
CORE="src/modules/00-core.js"; K="src/modules/08-motor-bank.js"; APP="src/modules/11-app-main.js"
def run():
    p=subprocess.run(["node","--test","--test-reporter=tap","tests/recibo-categoria-hoja.test.mjs"],cwd=R,capture_output=True,text=True,encoding="utf8",errors="replace"); return p.returncode,p.stdout.count("ERR_ASSERTION")
M=[
(CORE,"las respuestas gastan sitio","const resto=list.filter(function(g){ return !(g.at<0); });","const resto=list.slice();"),
(CORE,"nunca se suelta nada","  if(sobran<=0) return list;\n  const hora","  if(true) return list;\n  const hora"),
(CORE,"uno mas de la cuenta","let sobran=resto.length-GEMELOS_MAX;","let sobran=resto.length-GEMELOS_MAX+1;"),
(CORE,"uno menos","let sobran=resto.length-GEMELOS_MAX;","let sobran=resto.length-GEMELOS_MAX-1;"),
(CORE,"su decision con hora como las demas","return g.at>1 ? g.at : 0;","return 0;"),
(CORE,"lo automatico como decision","return g.at>1 ? g.at : 0;","return g.at||0;"),
(CORE,"primero lo que decidio","return hora(a)-hora(b)||","return hora(b)-hora(a)||"),
(CORE,"sin la fecha del cargo","||(dia.get(a)<dia.get(b)?-1:dia.get(a)>dia.get(b)?1:0); })","; })"),
(CORE,"fecha al reves","(dia.get(a)<dia.get(b)?-1:dia.get(a)>dia.get(b)?1:0)","(dia.get(a)<dia.get(b)?1:dia.get(a)>dia.get(b)?-1:0)"),
(CORE,"fecha del aviso","[g,bankDeletionLegacyKey(g).slice(0,10)]","[g,String(g.aviso).slice(0,10)]"),
(CORE,"suelta los nuevos",").slice(0,sobran));",").slice(-sobran));"),
(CORE,"lista nueva siempre","out.every(function(g,i){ return g===list[i]; }) ? list : out;","false ? list : out;"),
(CORE,"copia: vale cualquier hora","return i<0||!(v.at<0) ? null","return i<0 ? null"),
(CORE,"copia: vale cualquier clave","return i<0||!(v.at<0) ? null","return !(v.at<0) ? null"),
(CORE,"copia sin apunte","v.aviso ? {avisoId:de,aviso:v.aviso} : {aviso:de}","{aviso:de}"),
(CORE,"copia con hora de decision","auto:true,at:v.at});","auto:true,at:1});"),
(CORE,"copia: hueco","const v=mapa[k]||{}, i=","const v=mapa[k], i="),
(CORE,"aviso: nada contestado","  if(!no.size) return s;","  return s;"),
(CORE,"aviso: uno por cargo","(no.get(g.banco)||[]).concat(g.aviso.slice(9))","[g.aviso.slice(9)]"),
(CORE,"aviso: de otro apunte","(e.possibleDupOf ? de.indexOf(e.possibleDupOf)<0 : false)","false"),
(CORE,"aviso: aunque se contradigan","    if(list.some(function(g){ return g&&(g.avisoId||g.aviso)&&g.aviso.indexOf(\"distinto|\")!==0&&(g.at<0 ?","    if(false&&list.some(function(g){ return g&&(g.avisoId||g.aviso)&&g.aviso.indexOf(\"distinto|\")!==0&&(g.at<0 ?"),
(CORE,"aviso: su propio vinculo lo para","g.banco===k&&de.indexOf(g.avisoId)<0)","g.banco===k)"),
(CORE,"aviso: el de otro no lo para","(g.at<0 ? g.banco===gemeloDe({},e,true).banco : g.banco===k&&de.indexOf(g.avisoId)<0)","(g.at<0 ? g.banco===gemeloDe({},e,true).banco : false)"),
(CORE,"aviso: el contrario no lo para","(g.at<0 ? g.banco===gemeloDe({},e,true).banco : g.banco===k","(g.at<0 ? false : g.banco===k"),
(CORE,"aviso: solo confirmados cuenta como dicho","if(g&&g.at<0&&g.aviso.indexOf(\"distinto|\")===0) no.set","if(g&&g.at<0) no.set"),
(CORE,"aviso: se quita la marca pero no de quien","delete u.possibleDup; delete u.possibleDupOf; return u;","delete u.possibleDup; return u;"),
(CORE,"aviso: tambien lo de a mano","if(!e||!e.possibleDup||!esFilaDeBanco(e)) return e;","if(!e||!e.possibleDup) return e;"),
(CORE,"aviso: lista nueva siempre","  return cambia ? Object.assign({},s,{expenses:expenses}) : s;\n}","  return Object.assign({},s,{expenses:expenses});\n}"),
(CORE,"unir sin la copia","  if(dichos) nube=(Array.isArray","  if(false) nube=(Array.isArray"),
(CORE,"unir: nube sin lista","(Array.isArray(nube)?nube:[]).concat(gemelosDeDichos(dichos))","nube.concat(gemelosDeDichos(dichos))"),
(CORE,"es el mismo sin saber de cual","const twinId=ex.possibleDupOf||(vinculos.length===1?vinculos[0].avisoId:\"\");","const twinId=ex.possibleDupOf;"),
(CORE,"es el mismo: el primero de varios","(vinculos.length===1?vinculos[0].avisoId","(vinculos.length?vinculos[0].avisoId"),
(CORE,"es el mismo: tambien automaticos","g.avisoId && !g.auto && !(g.at<0); });","g.avisoId; });"),
(CORE,"no viaja la copia","  if(Object.keys(dichos).length) c.gemelosDicho=dichos;","  delete c.gemelosDicho;"),
(CORE,"viaja vacia","  if(Object.keys(dichos).length) c.gemelosDicho=dichos;","  c.gemelosDicho=dichos;"),
(CORE,"copia sin nombre del apunte","g.avisoId ? {at:g.at,aviso:g.aviso} : {at:g.at}; });","{at:g.at}; });"),
(CORE,"pierde lo que traia la copia","const dichos=Object.assign({},s.gemelosDicho);","const dichos={};"),
(CORE,"copia tambien lo automatico","if(g&&g.at<0) dichos[","if(g) dichos["),
(CORE,"la copia entra en la foto","\"gemelos\",\"gemelosDicho\",","\"gemelos\","),
(K,"no se aplica al sincronizar","s=sinRepetidosContestados(obPendingAbsorbedState(s,prev));","s=obPendingAbsorbedState(s,prev);"),
(K,"lleno","lleno=(s.gemelos||[]).length>=GEMELOS_MAX-1;","lleno=false;"),
(K,"desdicho no se mira","if(!g || desdicho(g)) return;","if(!g) return;"),
(K,"desdicho: con la fila borrada"," && !expenseIsTombstoned(r,del) && gemeloDe(x,r,true).banco===d.banco; });"," && gemeloDe(x,r,true).banco===d.banco; });"),
(K,"desdicho: sin fila viva"," && s.expenses.some(function(r){ return r && r.id!==x.id && esFilaDeBanco(r) && !expenseIsTombstoned(r,del) && gemeloDe(x,r,true).banco===d.banco; });",";"),
(K,"desdicho: aunque haya un si"," && !(s.gemelos||[]).some(function(o){ return o && o.avisoId===x.id && o.banco===d.banco; })",""),
(K,"desdicho: de otro apunte","&& !!g.avisoId && esSuyo(g) && (s.gemelos","&& !!g.avisoId && (s.gemelos"),
(K,"desdicho: otro cargo","&& bankDeletionLegacyKey(d)===g.banco && !(s","&& !(s"),
(K,"desdicho: tambien lo contestado","return !(g.at<0) && !g.separado && !!g.avisoId","return !g.separado && !!g.avisoId"),
(K,"desdicho: tambien lo separado","return !(g.at<0) && !g.separado && !!g.avisoId","return !(g.at<0) && !!g.avisoId"),
(K,"desdicho: sin identidad","&& !g.separado && !!g.avisoId && esSuyo","&& !g.separado && esSuyo"),
(APP,"vaiven","      if(value.gemelos&&value.gemelosDicho)value.gemelos=value.gemelos.filter(function(g){return !(g&&g.at<0);});\n",""),
(APP,"vaiven sin copia","if(value.gemelos&&value.gemelosDicho)value","if(value.gemelos)value"),
(APP,"descarga: mismo titular","fusionarGemelos(prev.gemelos,cloudState.gemelos,cloudState.gemelosDicho)","fusionarGemelos(prev.gemelos,cloudState.gemelos)"),
(APP,"descarga: otro titular","cloudState.gemelosDicho?fusionarGemelos([],cloudState.gemelos,cloudState.gemelosDicho):","false?[]:"),
(APP,"descarga: antes de las filas","fusionarGemelos([],pack.data.gemelos,pack.data.gemelosDicho)","fusionarGemelos([],pack.data.gemelos)"),
(APP,"descarga: se queda la copia","          delete baseObj.gemelosDicho;","          "),
]
vivos=[];perd=[]; solo=len(sys.argv)>2 and sys.argv[2]=="anclas"
if not solo:
    M=M[int(sys.argv[2])::int(sys.argv[3])]; b=run(); print("base",b,flush=True)
    if b[0]: sys.exit("BASE ROJA")
for F,n,a,b in M:
    o=open(R+F,"rb").read(); t=o.decode().replace("\r\n","\n"); c=t.count(a)
    if c!=1: print("ANCLA",n,c); perd.append(n); continue
    if solo: continue
    open(R+F,"wb").write(t.replace(a,b).replace("\n","\r\n").encode()); r=run(); print(n,r,flush=True); open(R+F,"wb").write(o)
    if not r[0] or not r[1]: vivos.append(n)
print("mutantes",len(M),"vivos",vivos,"anclas perdidas",perd); sys.exit(1 if vivos or perd else 0)
