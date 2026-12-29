# El vaciado toca la cartera real: 1 la vacia entera, 2 lo mismo un instante despues, 3 solo la mitad de los gastos, 4 un solo campo (el presupuesto).
import sys
p,m=sys.argv[1],int(sys.argv[2]);s=open(p,encoding="utf8",newline="").read()
a='function mcSeedSandboxVacio(){';assert s.count(a)==1
vac='mcSaveRaw(STATE_KEY_REAL,{_dataVer:6,budget:0,accounts:[],expenses:[]});'
x={1:vac,2:'setTimeout(function(){'+vac+'},0);',3:'localStorage.setItem("micartera_v3_exp","[]");',4:'var q=JSON.parse(localStorage.getItem("micartera_v3"));q.budget=1;localStorage.setItem("micartera_v3",JSON.stringify(q));'}[m]
open(p,"w",encoding="utf8",newline="").write(s.replace(a,a+x));print("mutacion",m,x)
