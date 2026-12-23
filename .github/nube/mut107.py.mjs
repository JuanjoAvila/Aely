import subprocess,sys,re
R=sys.argv[1]+"/"; T=["tests/recibo-categoria-hoja.test.mjs","tests/recibo-un-cargo-un-recibo.test.mjs","tests/recibos-tabla.test.mjs"]
def run():
    n=0;mal=[];ec=0
    for t in T:
        p=subprocess.run(["node","--test","--test-reporter=tap",t],cwd=R,capture_output=True,text=True,encoding="utf8",errors="replace")
        ec|=p.returncode; o=p.stdout
        n+=len(re.findall(r"code: 'ERR_ASSERTION'",o)); mal+=re.findall(r"error: '?(?:ReferenceError|SyntaxError|TypeError)?[^\n]*(?:is not|Unexpected|Cannot)[^\n]*",o)
        if p.returncode and not n: mal.append((o+p.stderr)[-300:])
    return ec,n,mal[:1]
b=run(); print("base",b,flush=True)
if b[0]: sys.exit("BASE ROJA")
K="src/modules/08-motor-bank.js"; C="src/modules/00-core.js"
M=[
(K,"ref sin pendiente","suRef || de[3], dias","suRef, dias"),(K,"vinculo sin dato","!suRef || cobro",  "cobro"),(K,"dudaAjena","if(deOtro) dudaAjena=true; else duda=true;","duda=true;"),(K,"sin ref ni cuenta suyo","!suRef || cobro.cuenta && !unido","!suRef || cobro.cuenta"),
(K,"banco","otro(de[0],cobro.banco) || ",""),(K,"cuenta","otro(cuenta,cobro.cuenta) || ",""),(K,"suRef"," || otro(suRef,cobro.ref)) return -1",") return -1"),
(K,"suRef sin bankRef","suRef=g.bankRef || de[2]","suRef=de[2]"),(K,"suRef sin identidad","suRef=g.bankRef || de[2]","suRef=g.bankRef"),

(K,"importe","Number(d[1])!==Number(cobro.importe) || ",""),(K,"7 dias","? 7 : 0))) return 0","? 700 : 0))) return 0"),(K,"unido 0 dias","(unido || conRef ? 7 : 0)","(conRef ? 7 : 0)"),(K,"conRef 0 dias","(unido || conRef ? 7 : 0)","(unido ? 7 : 0)"),(K,"borrado otro dia","? 7 : 0))) return 0","? 7 : 7))) return 0"),
(K,"cuenta en un lado","(cuenta ? !cobro.cuenta : ","(cuenta ? false : "),(K,"borrado sin cuenta"," || cobro.cuenta && !unido)",")"),(K,"ref del pendiente"," || otro(ref,cobro.ref)) return 2",") return 2"),
(K,"contenido","conRef || k===cobro.clave ?","conRef || true ?"),(K,"ref no acredita","return conRef || k===","return k==="),
(K,"clave no es ref","clave && clave.indexOf(p.bank+\"|\"+p.date+\"|\")!==0 ?","clave ?"),(K,"cuenta del extracto","cuenta:tx.acc || clave","cuenta:clave"),
(K,"marcado sin identidad","return gemeloDe(x,r,true);","return gemeloDe(x,r);"),(K,"marcado dudoso sin identidad","reciboEsEseCobro(gemeloDe(x,r,true)","reciboEsEseCobro(gemeloDe(x,r)"),(K,"sin vinculo ajena","    return 2;\n  };","    return r.possibleDupOf && r.possibleDupOf!==x.id ? 0 : 2;\n  };"),(K,"separado","if(no || g.separado || ","if(no || "),
(K,"deOtro","if(deOtro) ajeno=true; else borrado=true;","borrado=true;"),(K,"otroBorrado","else if(es<0 && !deOtro && bankDeletionLegacyKey(g)===cobro.clave) otroBorrado=true;",""),(K,"otroBorrado de otro","es<0 && !deOtro && bank","es<0 && bank"),(K,"otroBorrado otra clave"," && bankDeletionLegacyKey(g)===cobro.clave) otro",") otro"),
(K,"suya","else{ suya=true; if","else{ if"),(K,"quiza","if(es===2 && gemeloCargoDe(g).length>2) quiza=true;",""),(K,"quiza en 0","es===2 && gemeloCargoDe(g).length>2","gemeloCargoDe(g).length>2"),(K,"quiza sin identidad","es===2 && gemeloCargoDe(g).length>2","es===2"),

(K,"copia siempre","if(copia && !(otra && corto)) return 1","if(copia) return 1"),(K,"copia y otra largo","if(copia && !(otra && corto)) return 1","if(copia && !otra) return 1"),
(K,"corto otra","corto ? otra || suya :","corto ? suya :"),(K,"corto suya","corto ? otra || suya :","corto ? otra :"),(K,"largo otra",": otra && !quiza) return -1",": false) return -1"),(K,"largo quiza","otra && !quiza)","otra)"),
(K,"ajeno","if(ajeno || !suya","if(!suya"),(K,"x de otro cargo"," || !suya && x.extId && cobro.ref && String(x.extId)!==String(cobro.ref)) return 0",") return 0"),(K,"no suya","!suya && x.extId","x.extId"),
(K,"f131 sin pista, corto","return corto || pista || suya ? 0 : 2","return pista || suya ? 0 : 2"),(K,"f131 pista","return corto || pista || suya ? 0 : 2","return corto || suya ? 0 : 2"),(K,"f131 suya","return corto || pista || suya ? 0 : 2","return corto || pista ? 0 : 2"),(K,"f131 regla","return corto || pista || suya ? 0 : 2","return 0"),
(K,"f131 copia de otro","if(!de){ if(es>0) pista=true; return; }","if(!de) return;"),(K,"f131 copia de otro, otro cargo","if(!de){ if(es>0) pista","if(!de){ if(true) pista"),(K,"f131 copia borrada","r.possibleDup && !expenseIsTombstoned(r,del))) return","r.possibleDup)) return"),
(K,"f131 distintos de otro","(no ? g.aviso===\"distinto|\"+x.id || g.aviso===\"distinto|\"+gemeloAvisoKey(x) : esSuyo(g)) && recibo","recibo"),(K,"f131 distintos de otro cargo"," && reciboEsEseCobro(g,cobro)>0) pista",") pista"),(K,"f131 distintos por id","g.aviso===\"distinto|\"+x.id || ",""),(K,"f131 distintos por clave"," || g.aviso===\"distinto|\"+gemeloAvisoKey(x)",""),
(K,"f131b sin ese cobro","if(es===2 && deOtro && cobro.ref && gemeloCargoDe(g)[2]===cobro.ref && bankDeletionLegacyKey(g)===cobro.clave) pista=true;",""),(K,"f131b cualquier ref"," && gemeloCargoDe(g)[2]===cobro.ref && bankDeletionLegacyKey(g)===cobro.clave)"," && bankDeletionLegacyKey(g)===cobro.clave)"),(K,"f131b cualquier tienda","===cobro.ref && bankDeletionLegacyKey(g)===cobro.clave) pista","===cobro.ref) pista"),(K,"f131b sin ref","deOtro && cobro.ref && gemelo","deOtro && gemelo"),(K,"f131b seguro","if(es===2 && deOtro && cobro.ref","if(deOtro && cobro.ref"),(K,"f131b duda es pista","pista || suya ? 0 : 2","pista || suya || dudaAjena ? 0 : 2"),(K,"f131 borrado, marca","!deOtro && id && bank","!deOtro && bank"),(K,"f131 borrado, otra cosa"," && bankDeletionLegacyKey(g).indexOf(cobro.clave)===0) pista",") pista"),(K,"f131 borrado, segunda fila","indexOf(cobro.clave)===0) pista","indexOf(cobro.clave+\"~\")===-1 && bankDeletionLegacyKey(g)===cobro.clave) pista"),(K,"f131 borrado, unido a otro","es<0 && !deOtro && id","es<0 && id"),

(K,"borrado","if(borrado && !(otroBorrado && corto) || duda","if(duda"),(K,"borrados contradichos","borrado && !(otroBorrado && corto)","borrado"),(K,"borrados contradichos largo","!(otroBorrado && corto)","!otroBorrado"),(K,"duda","|| duda && (suya","|| false && (suya"),(K,"dudaAjena fuera","duda && (suya || !dudaAjena)","duda"),(K,"duda corta","!dudaAjena) && !corto) return 1","!dudaAjena)) return 1"),(K,"suya no basta","(suya || !dudaAjena)","!dudaAjena"),(K,"tres letras","recNorm(f.name).length<4, lleno","recNorm(f.name).length<3, lleno"),(K,"-1 en gastos","if(copia<0 || filas","if(filas"),
(C,"dicho","if(dicho){","if(false){"),(C,"pendiente","filaBanco.obPending ? [\"\",ref||\"?\"] : [ref]","[ref]"),(C,"pendiente sin ref","ref||\"?\"","ref"),(C,"obName","filaBanco.obName||filaBanco.merchant","filaBanco.merchant"),(C,"cuenta guardada","String(filaBanco.obAcc||\"\")]","\"\"]"),
(C,"choque de borrados","if(otraRef) [old,g]","if(false) [old,g]"),(C,"choque misma ref","&&String(g.bankRef)!==String(out[i].bankRef);",";"),(C,"solo el nuevo","[old,g].forEach(function(v)","[g].forEach(function(v)"),(C,"repetido","if(ya[firma(n)]) return;",""),(C,"copia de la lista","ya[firma(n)]=1; if(out===base) out=base.slice();","ya[firma(n)]=1;"),
(C,"segundo vinculo",".concat(twin && isManualExpenseSource(twin.source) ? gemeloDe(twin, ex, true) : [])",""),(C,"solo a mano","twin && isManualExpenseSource(twin.source) ?","twin ?"),
]
M=M[int(sys.argv[2])::int(sys.argv[3])]
v=[];raro=[];perd=[]
if len(sys.argv)>4: M=[m for m in M if sys.argv[4] in m[1]]
for F,n,a,b in M:
    o=open(R+F,"rb").read(); t=o.decode().replace("\r\n","\n"); i,j=0,len(t)
    if F==K: i=t.index("function reciboEsEseCobro"); j=t.index("\n}",t.index("function reciboApuntadoAMano"))
    c=t[i:j].count(a)
    if c!=1: print("ANCLA",n,c,flush=True); perd.append(n); continue
    try:
        open(R+F,"wb").write((t[:i]+t[i:j].replace(a,b)+t[j:]).replace("\n","\r\n").encode()); r=run()
    finally: open(R+F,"wb").write(o)
    if r[0]==0: v.append(n); print("VIVO",n,flush=True)
    elif not r[1]: raro.append(n); print("SIN ASERCION",n,r[2],flush=True)
print("mutantes",len(M),"vivos",v,"sin asercion",raro,"anclas perdidas",perd)
sys.exit(1 if v or raro or perd else 0)
