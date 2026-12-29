import difflib,os,sys
os.chdir(sys.argv[1])
a=open("394/src/shell.html",encoding="utf8",newline="").read();b=open("397/src/shell.html",encoding="utf8",newline="").read()
al=a.splitlines(True);bl=b.splitlines(True)
p="sin45/public/index.html";t=open("397/public/index.html",encoding="utf8",newline="").read()
for tag,i,j,k,l in difflib.SequenceMatcher(None,al,bl,autojunk=False).get_opcodes():
    if tag=="equal":continue
    n="".join(bl[k-1:l+1]);v="".join(al[i-1:j+1]);assert t.count(n)==1,(tag,t.count(n));t=t.replace(n,v);print("ok",tag,j-i,l-k)
open(p,"w",encoding="utf8",newline="").write(t)
