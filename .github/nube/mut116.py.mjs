import subprocess
import sys; R=sys.argv[1]+"/"; F=R+"src/modules/00-core.js"
def run():
    p=subprocess.run(["node","--test","--test-reporter=tap","tests/recibo-categoria-hoja.test.mjs"],cwd=R,capture_output=True,text=True,encoding="utf8",errors="replace"); return p.returncode,p.stdout.count("ERR_ASSERTION")
b=run(); print("base",b,flush=True)
if b[0]: sys.exit("BASE ROJA")
M=[("hora negativa","/864e5-1e6 }","/864e5 }"),("sin auto",'auto:true, at:(Date',"at:(Date"),("dia del apunte","(g.aviso||clave).slice(0,10)","\"2026-01-01\""),
("orden viejo","return a.at-b.at||","return b.at-a.at||"),("empate estable","(a.k<b.k?-1:1)","0"),("reserva dos","if(v.n<2){ v.n=2; sobran++; }",""),
("grupo entero","!(g.at<0&&fuera.has(de(g)))","!(g.at<0&&fuera.has(de(g))&&sobran++<0)"),("suelta los que sobran","if(sobran>0){ fuera","if(true){ fuera"),("solo complementos","return !(g.at<0&&fuera","return !(fuera"),
("misma lista","  if(list && out.length===list.length && out.every(function(g,i){ return g===list[i]; })) return list;\n",""),("no suelta","  out=gemelosSinCargo(out);\n",""),("tope de siempre","return out.length>GEMELOS_MAX ? out.slice().sort","return false ? out.slice().sort"),
("marca al chocar","if((otraRef||g.otraRef)&&","if((g.otraRef)&&"),("marca que llega","if((otraRef||g.otraRef)&&","if((otraRef)&&"),("marca nueva","    if(g.otraRef) it.otraRef=true;\n",""),
("lee marca","if(sinRef && es>0){ borrado=otroBorrado=true; return; }",""),("marca es>0","sinRef && es>0","sinRef"),("marca quita ref","sinRef ? Object.assign({},g,{bankRef:\"\"}) : g","g"),
("lleno","g.otraRef || lleno && !suyo && !deOtro","g.otraRef"),("lee otraRef","g.otraRef || lleno && !suyo","lleno && !suyo"),("lleno 499","GEMELOS_MAX-1;","GEMELOS_MAX;"),("lleno sin reserva","g.at<0 ? 2 : 1","g.at<0 ? 1 : 1"),("lleno solo borrados","lleno && !suyo && !deOtro","lleno"),("max del grupo","v.at=Math.max(v.at,g.at)","v.at=v.at")]
M+=[("lapida","if(!r || !r.possibleDup || expenseIsTombstoned(r,del)) return 0;","if(!r || !r.possibleDup) return 0;"),("vinculo primero","if(v.length) return !v.some(function(g){ return !g.separado && esSuyo(g); }) ? 0 : v.some(function(g){ return !esSuyo(g) && (g.avisoId || g.aviso); }) ? 2 : 1;",""),("vinculo o fila","if(v.length) return !v.some(function(g){ return !g.separado && esSuyo(g); }) ? 0 : v.some(function(g){ return !esSuyo(g) && (g.avisoId || g.aviso); }) ? 2 : 1;","if(v.some(function(g){ return !g.separado && esSuyo(g); })) return v.some(function(g){ return !esSuyo(g) && (g.avisoId || g.aviso); }) ? 2 : 1;"),("no se sabe","return !r.possibleDupOf ? 2 : ","return "),("siempre suya","r.possibleDupOf===x.id ? 1 : 0;","1;"),("duda sin mirar cargo","if(es>0) duda=true; else if(es<0 && corto","if(es) duda=true; else if(es<0 && corto"),("sin duda","if(es>0) duda=true; else if","if"),("corto de otro cargo","else if(es<0 && corto && r.amount===x.amount && Math.abs(dateMs(r.date)-dateMs(x.date))<=7*864e5) otra=true;",""),("otro importe marcada"," && r.amount===x.amount",""),("otros dias marcada"," && Math.abs(dateMs(r.date)-dateMs(x.date))<=7*864e5",""),("solo corto","es<0 && corto && r.amount","es<0 && r.amount"),("separado del otro","&& (!g.separado || esSuyo(g)); });","; });"),("separado mio","return !g.separado && esSuyo(g); }) ? 0","return esSuyo(g); }) ? 0"),("nombre del banco",",keyOfExpense(Object.assign({},r,{merchant:r.obName||r.merchant}))]","]")]
M+=[("dos con la misma clave","(g.avisoId || g.aviso); }) ? 2 : 1;","(g.avisoId || g.aviso); }) ? 1 : 1;"),("distinto deshace todos","&& !(deOtro && deOtro.indexOf(g.avisoId)>=0)",""),("de quien es","return de ? e.id!==de : ","return de ? false : "),
("de quien es por la ref",": e.extId && e.extId!==ex.extId; }",": false; }"),("sin ref no es de otro",": e.extId && e.extId!==ex.extId; }",": e.extId!==ex.extId; }"),("dos posibles","if(!de && aMano.length-deOtro.length>1) deOtro=aMano;",""),("uno posible","aMano.length-deOtro.length>1","aMano.length-deOtro.length>0"),("solo lo apuntado","unidos[e.id] && isManualExpenseSource(e.source)","unidos[e.id]")]
M+=[("distinto no se guarda","suyos.length ? pushGemelos","false ? pushGemelos"),("distinto: el del vinculo","(e.id===de || unidos[e.id] && deOtro.indexOf(e)<0)","(e.id===de)"),("distinto: el que consta","(e.id===de || unidos[e.id] && deOtro.indexOf(e)<0)","(unidos[e.id] && deOtro.indexOf(e)<0)"),("distinto: no el de otro","unidos[e.id] && deOtro.indexOf(e)<0)","unidos[e.id])"),("distinto solo a mano","isManualExpenseSource(e.source) && (e.id===de","(e.id===de"),
("distinto reclama","aviso:\"distinto|\"+(g.avisoId||g.aviso), banco","avisoId:g.avisoId, aviso:g.aviso, separado:true, banco"),("distinto en su grupo",'g.aviso.replace(/^distinto\\|/,"")','g.aviso'),("negado otro cargo"," && o.banco===n.banco; }); }","; }); }"),("negado otro apunte","o && o.aviso===n.aviso && o.banco","o && o.aviso.indexOf(\"distinto|\")===0 && o.banco"),("negado sin lista","(list||[]).some(function(o)","list.some(function(o)"),
("distinto como de otro"," || String(g.aviso).indexOf(\"distinto|\")===0",""),("negado en la copia"," || gemeloNegado(s.gemelos,g)) return;",") return;"),("nuevo sin cobro","  if(x && recNorm(f.name).length<4 && (s.gemelos","  if(false && (s.gemelos"),("nuevo largo","if(x && recNorm(f.name).length<4 && (s.gemelos","if(x && (s.gemelos"),("nuevo otro apunte","g && g.avisoId===x.id && gemeloNegado","g && gemeloNegado")]
if len(sys.argv)>4: M=[m for m in M if m[0] in sys.argv[4].split(",")]
M=M[int(sys.argv[2])::int(sys.argv[3])]
vivos=[]
for n,a,b in M:
    F=R+"src/modules/00-core.js"; o=open(F,"rb").read(); t=o.decode().replace("\r\n","\n")
    if t.count(a)!=1: F=R+"src/modules/08-motor-bank.js"; o=open(F,"rb").read(); t=o.decode().replace("\r\n","\n")
    if t.count(a)!=1: print("ANCLA",n,t.count(a)); continue
    open(F,"wb").write(t.replace(a,b).encode()); r=run(); print(n,r,flush=True)
    open(F,"wb").write(o)
    if not r[0] or not r[1]: vivos.append(n)
print("mutantes",len(M),"vivos",vivos)
sys.exit(1 if vivos else 0)
