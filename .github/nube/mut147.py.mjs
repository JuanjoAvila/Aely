# Mutantes (f147) de las líneas nuevas de reciboEsLaCopia, sobre una COPIA (argv[1]); muerto = AssertionError en la prueba.
import subprocess,sys,pathlib
R=pathlib.Path(sys.argv[1]); f=R/"src/modules/08-motor-bank.js"; o=f.read_text(encoding="utf-8")
C="if(corto && (contra || pista || borrado || dudaAjena || duda && id)) return 0;"
M=[("vinculo suyo de otra cosa","if(!es || id) contra=true;","if(id) contra=true;"),
("vinculo suyo sin mirar si hay cargo","if(!es || id) contra=true;","contra=true;"),
("vinculo suyo con cargo","if(!es || id) contra=true;","if(!es) contra=true;"),
("borrado de otro banco",'.indexOf(cobro.dia+"|"+cobro.importe+"|")===0) contra=true;','.indexOf(cobro.dia+"|"+cobro.importe+"|")===0) contra=contra;'),
("borrado de otro banco cualquier dia",'if(es<0 && !deOtro && bankDeletionLegacyKey(g).indexOf(cobro.dia+"|"+cobro.importe+"|")===0) contra=true;','if(!deOtro) contra=true;'),
("suya sin contra","corto ? otra || suya && contra :","corto ? otra || suya :"),
("nunca suya","corto ? otra || suya && contra :","corto ? otra :"),
("sin contra en la duda",C,C.replace("contra || ","")),("sin pista",C,C.replace("pista || ","")),("sin borrado",C,C.replace("borrado || ","")),
("sin dudaAjena",C,C.replace("dudaAjena || ","")),("sin duda",C,C.replace(" || duda && id","")),("duda sin id",C,C.replace("duda && id","duda")),("sin la linea",C,""),
("corto cuenta siempre","return pista || suya ? 0 : 2;","return corto || pista || suya ? 0 : 2;"),
("fila repetida no es duda","if(es>0) duda=true; else if(","if(es>0) duda=duda || !corto; else if("),
("la duda, tambien largo","if(corto && (contra ||","if((contra ||"),("contra tambien largo","if(corto ? otra || suya && contra : otra && !quiza) return -1;","if(otra || suya && contra) return -1;")]
k,m=int(sys.argv[2]),int(sys.argv[3]); M=M[k::m]
vivos=[]
b=subprocess.run(["node","--test","tests/recibo-categoria-hoja.test.mjs"],cwd=R,capture_output=True); print("BASE EXIT",b.returncode,flush=True)
if b.returncode: sys.exit("BASE ROJA")
try:
  for n,a,b in M:
    if o.count(a)!=1: print("NO APLICA",n,o.count(a)); vivos.append(n); continue
    f.write_text(o.replace(a,b),encoding="utf-8",newline="")
    r=subprocess.run(["node","--test","tests/recibo-categoria-hoja.test.mjs"],cwd=R,capture_output=True,text=True,encoding="utf-8",errors="replace")
    ok=r.returncode!=0 and "AssertionError" in r.stdout; print("MUERTO" if ok else "VIVO",n,flush=True)
    if not ok: vivos.append(n)
finally: f.write_text(o,encoding="utf-8",newline="")
print("MUTANTES",len(M),"VIVOS",len(vivos),vivos)
sys.exit(1 if vivos else 0)
