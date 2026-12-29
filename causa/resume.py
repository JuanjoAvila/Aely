import sys,json,collections
R=[json.loads(l) for l in open(sys.argv[1],encoding="utf8")]
def q(v):
    v=sorted(v);n=len(v);return "-" if not n else "min %d p10 %d mediana %d p90 %d max %d"%(v[0],v[n//10],v[n//2],v[n*9//10],v[-1])
g=collections.defaultdict(list)
for r in R: g[(r["sonda"],r["v"])].append(r)
for k in sorted(g):
    rs=g[k];print("##",*k,"vueltas",len(rs),"ROJAS",sum(r["roja"] for r in rs))
    for c,n in collections.Counter("+".join(r["camb"]) for r in rs if r["roja"]).most_common(6): print("   roja por",n,c)
    print("   entre las dos fotos:",q([r["despues"]-r["antes"] for r in rs]));print("   segunda foto (ms de pagina):",q([r["despues"] for r in rs]))
    if k[0]=="no":continue
    d=collections.defaultdict(list)
    for r in rs:
        S=r["S"];w=[x for i,x in enumerate(S["w"]) if i!=S["prueba"]]
        d["carga t0"].append(w[0]);d["segunda foto - t0"].append(r["despues"]-w[0])
        if len(w)>1: d["primer guardado - t0"].append(w[1]-w[0]);d["primer guardado - primera foto"].append(w[1]-r["antes"]);d["primer guardado - segunda foto"].append(w[1]-r["despues"])
        if len(w)>2: d["segundo guardado - segunda foto"].append(w[2]-r["despues"])
        v=[t for t,n in S["m"] if n=="v1"]
        if v: d["vuelo=1 - segunda foto"].append(v[0]-r["despues"]);d["del primer al ultimo vuelo=1"].append(v[-1]-v[0])
    for n,x in d.items(): print("   %s: %s"%(n,q(x)))
    d1=[x for x in d["primer guardado - segunda foto"]];print("   guardado ANTES de la primera foto:",sum(x<0 for x in d["primer guardado - primera foto"]),"| despues de la segunda, por menos de 50 ms:",sum(0<=x<50 for x in d1))
