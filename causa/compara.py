# compara.py a.jsonl b.jsonl : campo a campo; la hora de la pasada se cambia por <AHORA>
import sys,json,re,datetime
def lee(p):
    d={}
    for l in open(p,encoding="utf8"):
        r=json.loads(l); d[(r["caso"],r["dia"],r["seg"])]=r
    return d
def norma(x,t):
    if isinstance(x,dict): return {norma(k,t):norma(v,t) for k,v in x.items()}
    if isinstance(x,list): return [norma(v,t) for v in x]
    if isinstance(x,bool) or x is None: return x
    if isinstance(x,(int,float)): return "<AHORA>" if t-1000<=x<=t+120000 else x
    s=x
    if s[:1] in "{[":
        try: return norma(json.loads(s),t)
        except Exception: pass
    if re.fullmatch(r"\d{13}",s) and t-1000<=int(s)<=t+120000: return "<AHORA>"
    def f(m):
        q=datetime.datetime.fromisoformat(m[0].replace("Z","+00:00")).timestamp()*1000
        return "<AHORA>" if t-1000<=q<=t+120000 else m[0]
    return re.sub(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z",f,s)
def dif(a,b,p,out):
    if type(a)!=type(b): out.append((p,a,b)); return
    if isinstance(a,dict):
        for k in sorted(set(a)|set(b)):
            if k not in a: out.append((p+"/"+k,"(falta)",b[k]))
            elif k not in b: out.append((p+"/"+k,a[k],"(falta)"))
            else: dif(a[k],b[k],p+"/"+k,out)
    elif isinstance(a,list):
        if len(a)!=len(b): out.append((p+"#",len(a),len(b)))
        for i,(x,y) in enumerate(zip(a,b)): dif(x,y,p+"/%d"%i,out)
    elif a!=b: out.append((p,a,b))
def hojas(x): return sum(map(hojas,x.values())) if isinstance(x,dict) else sum(map(hojas,x)) if isinstance(x,list) else 1
A,B=lee(sys.argv[1]),lee(sys.argv[2])
if set(A)!=set(B): print("FOTOS DISTINTAS",set(A)^set(B))
tot=0
for k in sorted(set(A)&set(B)):
    a,b=[{c:norma(r[c],r["t"]) for c in("o","nube","junta")} for r in(A[k],B[k])]
    o=[];dif(a,b,"",o);tot+=len(o)
    print(*k,"campos",hojas(a),"distintos",len(o))
    for p,x,y in o[:40]: print("   ",p,"|",json.dumps(x,ensure_ascii=False)[:160],"|",json.dumps(y,ensure_ascii=False)[:160])
print("TOTAL",tot)
