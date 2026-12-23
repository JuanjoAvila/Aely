// f138: en A la persona elige a mano; B está en una versión publicada. uso: lista-vieja.mjs <335> <337> <rama> [<330>]
// La misma historia con A en la 337 (cuando el id existe allí) y con A en la rama. EXIT 1 si algo queda distinto en un id conocido, o si se pierde al recibir.
import {arbol,movil,nubeDe,tx,empieza,R} from "./lib.mjs"; const [,,p5,p7,pr,p0]=process.argv, V={"335":await arbol(p5),"337":await arbol(p7)}, N=await arbol(pr), A7=await arbol(p7), Z=[await arbol(p7),await arbol(pr)]; if(p0)V["330"]=await arbol(p0);
const HACE={"solo recibe":()=>{},"reinicia y toca otro gasto":m=>{m.reinicia();m.sub("Farmacia Sol","optica");m.edita("Farmacia Sol",{amount:11});},"corrige el importe":m=>m.edita("Podologo Ruiz",{amount:32}),"corrige la fecha":m=>m.edita("Podologo Ruiz",{date:"2026-12-18T12:00:00.000Z"}),"corrige el nombre":m=>m.edita("Podologo Ruiz",{merchant:"Consulta Pies"})};
let n=0,mal=0; const cta={};
function corre(cA,cB,id,h,ord,rein){ empieza(); const nu=nubeDe(),a=movil(cA,nu),b=movil(cB,nu),v=o=>{a.sinc(o);b.sinc(o);}; v();
  a.banco([tx("t1","2026-12-20",31,"Podologo Ruiz"),tx("t2","2026-12-19",10,"Farmacia Sol")]); a.sub("Podologo Ruiz",id); v(ord);v(ord); if(rein)a.reinicia(); HACE[h](b); b.sinc(ord); for(let i=0;i<3;i++)v(ord);
  const z=movil(cA===A7?Z[0]:Z[1],nu); z.sinc();z.sinc(); const f=m=>[m.dentro("Podologo Ruiz")==="(no está)"?m.dentro("Consulta Pies"):m.dentro("Podologo Ruiz"),m.ve().map(x=>{const w=x.split(" ");return w[0]+w[1];}).join("/"),m.state.expenses.map(e=>""+e.amount+e.category).sort().join()];
  return [f(a),f(z),f(b)]; }
for(const vv in V)for(const id of ["farmacia","medico","dentista","podologia","parafarmacia"])for(const h in HACE)for(const ord of ["ef","fe"])for(const rein of [0,1]){
  const r=corre(N,V[vv],id,h,ord,rein), nuevo=N.resolveSub("salud",id)&&!A7.resolveSub("salud",id), p=corre(A7,V[vv],nuevo?"medico":id,h,ord,rein), k=vv+" · "+(nuevo?"id nuevo":"id de siempre")+" · "+h, c=cta[k]=cta[k]||{casos:0,seConserva:0,perdida:0,comoLa337:0,dinero:0};
  n++; c.casos++; const s=r[0][0]===id&&r[1][0]===id; s?c.seConserva++:c.perdida++; if(p[0][0]===(nuevo?"medico":id)&&p[1][0]===p[0][0]===s)c.comoLa337++; const d=[0,1,2].every(i=>r[i][2]===p[i][2]); if(!d)c.dinero++;
  if(!d||(!nuevo&&JSON.stringify(r.map(x=>x[0]))!==JSON.stringify(p.map(x=>x[0])))||(nuevo&&!h.startsWith("corrige")&&!s)){mal++; if(mal<5)console.log("MAL",k,JSON.stringify([r,p]));} }
for(const k in cta){const c=cta[k];console.log(k,"| casos",c.casos,"conserva",c.seConserva,"pierde",c.perdida,"| importes, filas o principales distintos de la 337:",c.dinero);} console.log("casos",n,"mal",mal); process.exit(mal?1:0);
